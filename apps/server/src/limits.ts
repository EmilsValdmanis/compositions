export class Bucket {
  private tokens: number;
  constructor(
    private readonly rate: number,
    private readonly burst: number,
    public lastSeen = performance.now(),
  ) {
    this.tokens = burst;
  }
  allow(now = performance.now()) {
    this.tokens = Math.min(
      this.burst,
      this.tokens + (Math.max(0, now - this.lastSeen) * this.rate) / 1000,
    );
    this.lastSeen = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

const limits = {
  http: [20, 120],
  guest: [1 / 60, 8],
  connection: [0.5, 12],
  create_room: [0.1, 3],
  join_room: [0.5, 10],
} as const;
const ttl = 10 * 60 * 1000;
export class Limits {
  private buckets = new Map<string, Bucket>();
  private pending = new Map<string, number>();
  private lastCleanup = performance.now();

  allow(kind: keyof typeof limits, key: string) {
    const now = performance.now();
    if (now - this.lastCleanup > ttl) {
      this.lastCleanup = now;
      for (const [id, bucket] of this.buckets)
        if (now - bucket.lastSeen > ttl) this.buckets.delete(id);
    }
    const id = kind + ":" + key;
    let bucket = this.buckets.get(id);
    if (!bucket) {
      const [rate, burst] = limits[kind];
      bucket = new Bucket(rate, burst, now);
      this.buckets.set(id, bucket);
    }
    return bucket.allow(now);
  }

  begin(ip: string) {
    const count = this.pending.get(ip) ?? 0;
    if (count >= 32 || !this.allow("connection", ip)) return false;
    this.pending.set(ip, count + 1);
    return true;
  }

  release(ip: string) {
    const remaining = (this.pending.get(ip) ?? 0) - 1;
    if (remaining > 0) this.pending.set(ip, remaining);
    else this.pending.delete(ip);
  }
}
