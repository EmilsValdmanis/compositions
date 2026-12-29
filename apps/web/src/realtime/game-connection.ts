import { isDraftError } from "./game-error-messages";
import { createStore } from "@tanstack/store";
import {
  isSocialAction,
  parseGameEvent,
  type AcknowledgedAction,
  type CommandName,
  type CommandData,
  type ActionResult,
  type CardSnapshot,
  type DealingChoiceRequest,
  type GameMode,
  type RoomSnapshot,
  type TablePlayRequest,
  type TurnDraftUpdateRequest,
} from "@compositions/protocol";
import {
  clearError,
  initialLobbyState,
  isBoardSync,
  reduceIncomingMessage,
  withError,
} from "./game-lobby-state";

type GameCommands = {
  connect: () => void;
  stop: () => void;
  disconnect: () => void;
  dismissError: () => void;
  dismissCompletedGame: () => void;
  createRoom: () => void;
  joinRoom: (roomCode: string) => void;
  sendFriendRequest: (userId: string) => Promise<ActionResult>;
  respondFriendRequest: (requestId: string, accept: boolean) => Promise<ActionResult>;
  removeFriend: (userId: string) => Promise<ActionResult>;
  sendGameInvite: (userId: string) => Promise<ActionResult>;
  respondGameInvite: (inviteId: string, accept: boolean) => Promise<ActionResult>;
  spectateGame: (userId: string) => Promise<ActionResult>;
  stopSpectating: () => Promise<ActionResult>;
  startGame: (gameMode: GameMode) => void;
  setGameMode: (gameMode: GameMode) => void;
  setNextRoundReady: (gameId: string, round: number, ready: boolean) => Promise<ActionResult>;
  setHandOrder: (round: number, order: string[]) => void;
  chooseDealing: (choice: DealingChoiceRequest) => void;
  leaveRoom: () => void;
  forfeitGame: () => Promise<ActionResult>;
  requestEndGame: () => Promise<ActionResult>;
  setRematch: (gameId: string, ready: boolean) => Promise<ActionResult>;
  voteEndGame: (proposalId: string, approve: boolean) => Promise<ActionResult>;
  reportIssue: (description: string, requestAbort: boolean) => Promise<ActionResult>;
  sendEmote: (emoji: string) => void;
  drawFromDeck: () => void;
  drawFromDiscard: () => void;
  updateTurnDrafts: (draft: TurnDraftUpdateRequest) => string | void;
  playTable: (play: TablePlayRequest) => Promise<ActionResult>;
  playTableAndDiscard: (
    play: TablePlayRequest,
    cardIndex: number,
    card: CardSnapshot,
  ) => Promise<ActionResult>;
  discardCard: (cardIndex: number, card: CardSnapshot) => Promise<ActionResult>;
};

function getDealerIndex(room: RoomSnapshot | null) {
  if (!room || room.players.length === 0) {
    return 0;
  }

  const hostIndex = room.players.findIndex((player) => player.isHost);
  return hostIndex >= 0 ? hostIndex : 0;
}

type PendingAction = {
  action: AcknowledgedAction;
  playerId?: string;
  timer: number;
  resolve: (result: ActionResult) => void;
  reject: (error: Error) => void;
};

const reconnectBaseDelayMs = 500;
const reconnectMaxDelayMs = 5_000;
const replyTimeoutMs = 20_000;

export function createGameConnection() {
  const store = createStore(initialLobbyState());
  const pendingActions = new Map<string, PendingAction>();
  let socket: WebSocket | null = null;
  let drawPending = false;
  let reconnectTimer: number | undefined;
  let reconnectAttempt = 0;

  function takePendingAction(requestId: string) {
    const pending = pendingActions.get(requestId);
    if (pending) {
      pendingActions.delete(requestId);
      window.clearTimeout(pending.timer);
    }
    return pending;
  }

  function rejectPendingAction(requestId: string, message: string) {
    takePendingAction(requestId)?.reject(new Error(message));
  }

  function rejectPendingActions(message: string) {
    for (const requestId of pendingActions.keys()) {
      rejectPendingAction(requestId, message);
    }
  }

  function resolveReply(result: ActionResult | undefined) {
    if (!result?.requestId) return;
    const pending = pendingActions.get(result.requestId);
    if (!pending || result.action !== pending.action) return;
    if (pending.playerId && result.playerId !== pending.playerId) return;

    takePendingAction(result.requestId);
    if (result.ok === true) {
      pending.resolve(result);
    } else {
      pending.reject(new Error("send_failed"));
    }
  }

  function send<K extends CommandName>(type: K, data: CommandData<K>, requestId?: string) {
    const silent = isBoardSync(type);
    if (socket?.readyState !== WebSocket.OPEN) {
      if (!silent) store.setState((state) => withError(state, "connection_unavailable"));
      return "connection_unavailable";
    }

    try {
      socket.send(JSON.stringify({ type, data, requestId }));
      if (!silent) store.setState((state) => clearError(state));
    } catch (error) {
      if (!silent && !requestId) store.setState((state) => withError(state, "send_failed"));
      return error instanceof Error && error.message ? error.message : "send_failed";
    }
  }

  function sendForResult<K extends AcknowledgedAction>(action: K, data: CommandData<K>) {
    return new Promise<ActionResult>((resolve, reject) => {
      const requestId = crypto.randomUUID();
      pendingActions.set(requestId, {
        action,
        playerId: isSocialAction(action) ? undefined : store.get().playerId,
        timer: window.setTimeout(
          () => rejectPendingAction(requestId, "command_timeout"),
          replyTimeoutMs,
        ),
        resolve,
        reject,
      });
      const error = send(action, data, requestId);
      if (error) rejectPendingAction(requestId, error);
    });
  }

  // Taps and drags share one draw per turn, even when the network is slow.
  function draw(source: CommandData<"draw">["source"]) {
    if (drawPending) return;
    drawPending = !send("draw", { source });
  }

  function clearReconnectTimer() {
    if (reconnectTimer === undefined) return;
    window.clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }

  function scheduleReconnect() {
    if (reconnectTimer !== undefined) return;
    const delay = Math.min(reconnectBaseDelayMs * 2 ** reconnectAttempt, reconnectMaxDelayMs);
    reconnectAttempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = undefined;
      connect();
    }, delay);
  }

  function setConnectionError(code: string) {
    store.setState((state) => withError(state, code, { connectionStatus: "disconnected" }));
  }

  function markDisconnected() {
    store.setState((state) => ({ ...state, connectionStatus: "disconnected" }));
  }

  function connect() {
    clearReconnectTimer();
    if (socket) return;

    const serverURL = import.meta.env.VITE_GAME_SERVER_URL;
    if (!serverURL) {
      setConnectionError("internal_error");
      return;
    }

    store.setState((state) =>
      clearError(state, {
        connectionStatus: state.connectionStatus === "disconnected" ? "disconnected" : "connecting",
      }),
    );

    // The WebSocket handshake verifies the signed session. Repeating the
    // same check through the web server would delay every reconnect.
    let current: WebSocket;
    try {
      current = new WebSocket(new URL("/ws", serverURL).toString());
    } catch {
      setConnectionError("internal_error");
      return;
    }
    socket = current;
    drawPending = false;

    function handleConnectionLoss(error: string) {
      if (socket !== current) return;
      socket = null;
      current.close();
      rejectPendingActions(error);
      markDisconnected();
      scheduleReconnect();
    }

    function endSession(code: "auth_required" | "session_not_found" | "session_user_mismatch") {
      if (socket !== current) return;
      stop();
      // Retrying a revoked session cannot succeed. Retrying a replaced
      // session would take control back from the other tab without consent.
      store.setState(() => ({
        ...initialLobbyState(),
        connectionStatus: code === "session_not_found" ? "replaced" : "expired",
        lastErrorCode: code,
      }));
    }

    current.onopen = () => {
      if (socket !== current) return;
      if (send("connect", { sessionId: store.get().sessionId })) {
        handleConnectionLoss("connection_failed");
      }
    };

    current.onmessage = ({ data }) => {
      if (socket !== current) return;
      const event = parseGameEvent(data);
      if (!event) {
        setConnectionError("invalid_server_message");
        return;
      }

      switch (event.type) {
        case "connected":
          reconnectAttempt = 0;
          break;
        case "action_result":
          if (event.data.action === "draw" && event.data.playerId === store.get().playerId)
            drawPending = false;
          resolveReply(event.data);
          break;
        case "error": {
          const { requestId, action, message, code } = event.data;
          if (action === "draw") drawPending = false;
          if (
            code === "auth_required" ||
            code === "session_not_found" ||
            code === "session_user_mismatch"
          )
            return endSession(code);
          if (action === "connect" && code === "internal_error")
            return handleConnectionLoss("connection_failed");
          // Only the board knows whether the submitted draft is still on screen.
          const draftError = action === "play_and_discard" && isDraftError(code);
          if (requestId && pendingActions.get(requestId)?.action === action) {
            rejectPendingAction(
              requestId,
              draftError ? code : (message ?? code ?? "internal_error"),
            );
          }
          if (draftError) return;
          break;
        }
      }
      store.setState((state) => reduceIncomingMessage(state, event));
    };

    current.onerror = () => handleConnectionLoss("connection_failed");
    current.onclose = ({ code, reason }) => {
      if (code === 1008 && reason === "auth_required") return endSession(reason);
      handleConnectionLoss("connection_lost");
    };
  }

  function stop() {
    clearReconnectTimer();
    reconnectAttempt = 0;
    const previous = socket;
    socket = null;
    previous?.close();
    rejectPendingActions("connection_lost");
  }

  function disconnect() {
    stop();
    store.setState(({ sessionId }) => ({
      ...initialLobbyState(),
      sessionId,
      connectionStatus: "disconnected",
    }));
  }

  const commands: GameCommands = {
    connect,
    stop,
    disconnect,
    dismissError: () => store.setState((state) => clearError(state)),
    dismissCompletedGame: () => store.setState((state) => ({ ...state, completedGame: null })),
    createRoom: () => send("create_room", {}),
    joinRoom: (roomCode) => send("join_room", { roomCode }),
    sendFriendRequest: (userId) => sendForResult("send_friend_request", { userId }),
    respondFriendRequest: (requestId, accept) =>
      sendForResult("respond_friend_request", { requestId, accept }),
    removeFriend: (userId) => sendForResult("remove_friend", { userId }),
    sendGameInvite: (userId) => sendForResult("send_game_invite", { userId }),
    respondGameInvite: (inviteId, accept) =>
      sendForResult("respond_game_invite", { inviteId, accept }),
    spectateGame: (userId) => sendForResult("spectate_game", { userId }),
    stopSpectating: () => sendForResult("stop_spectating", {}),
    startGame: (gameMode) =>
      send("start_game", { dealerIndex: getDealerIndex(store.get().room), gameMode }),
    setGameMode: (gameMode) => send("set_game_mode", { gameMode }),
    setNextRoundReady: (gameId, round, ready) =>
      sendForResult("set_next_round_ready", { gameId, round, ready }),
    setHandOrder: (round, order) => send("set_hand_order", { round, order }),
    chooseDealing: (choice) => send("choose_dealing", choice),
    leaveRoom: () => send("leave_room", {}),
    forfeitGame: () => sendForResult("forfeit_game", {}),
    requestEndGame: () => sendForResult("request_end_game", { kind: "mutual_end" }),
    setRematch: (gameId, ready) => sendForResult("set_rematch", { gameId, ready }),
    voteEndGame: (proposalId, approve) => sendForResult("vote_end_game", { proposalId, approve }),
    reportIssue: (description, requestAbort) =>
      sendForResult("report_issue", { description, requestAbort }),
    sendEmote: (emoji) => send("send_emote", { emoji }),
    drawFromDeck: () => draw("deck"),
    drawFromDiscard: () => draw("discard"),
    updateTurnDrafts: (draft) => send("draft_update", draft),
    playTable: (play) => sendForResult("play", play),
    playTableAndDiscard: (play, cardIndex, card) =>
      sendForResult("play_and_discard", { ...play, cardIndex, card }),
    discardCard: (cardIndex, card) => sendForResult("discard", { cardIndex, card }),
  };

  return { store, commands };
}
