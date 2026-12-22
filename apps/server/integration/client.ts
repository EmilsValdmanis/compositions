import { parseGameEvent, type Command, type GameEvent } from "@compositions/protocol";

type Payload<K extends GameEvent["type"]> = Extract<GameEvent, { type: K }>["data"];

// Buffer real frames because one command can synchronously publish a result,
// a room, a private game snapshot, and a reset before the test resumes.
export class Client {
  readonly socket: WebSocket;
  readonly closed: Promise<CloseEvent>;
  private frames: GameEvent[] = [];
  private wake?: () => void;
  private constructor(url: string, headers: Record<string, string>) {
    this.socket = new WebSocket(url, { headers });
    this.socket.onmessage = ({ data }) => {
      const frame = parseGameEvent(data);
      if (!frame) throw new Error("Malformed game event: " + String(data).slice(0, 100));
      this.frames.push(frame);
      this.wake?.();
    };
    this.closed = new Promise((resolve) => {
      this.socket.onclose = (event) => {
        resolve(event);
        this.wake?.();
      };
    });
  }

  static async open(url: string, cookie: string, origin: string) {
    const client = new Client(url, { cookie, origin });
    await new Promise<void>((resolve, reject) => {
      client.socket.onopen = () => resolve();
      client.socket.onerror = () => reject(new Error("Upgrade failed"));
    });
    return client;
  }

  send(cmd: Command) {
    this.socket.send(JSON.stringify(cmd));
  }
  clear() {
    this.frames = [];
  }
  pending() {
    return this.frames.map((frame) => frame.type);
  }

  async next<K extends GameEvent["type"]>(
    type: K,
    accept: (data: Payload<K>) => boolean = () => true,
  ): Promise<Payload<K>> {
    const deadline = Date.now() + 2000;
    for (;;) {
      const index = this.frames.findIndex(
        (frame) => frame.type === type && accept(frame.data as Payload<K>),
      );
      if (index !== -1) return this.frames.splice(index, 1)[0]!.data as Payload<K>;
      const error = this.frames.find((frame) => frame.type === "error");
      if (error) throw new Error("Unexpected error: " + JSON.stringify(error.data));
      if (this.socket.readyState === WebSocket.CLOSED || Date.now() >= deadline)
        throw new Error("Missing " + type + " in " + this.frames.map((f) => f.type).join(", "));
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, deadline - Date.now());
        this.wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  async connect(sessionId?: string) {
    this.send({ type: "connect", data: { sessionId } });
    return this.next("connected");
  }
}
