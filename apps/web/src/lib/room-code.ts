import { localizeHref } from "#/paraglide/runtime.js";

export const ROOM_CODE_LENGTH = 6;

export function isCompleteRoomCode(roomCode: string) {
  return roomCode.trim().length === ROOM_CODE_LENGTH;
}

// Always share the localized home route. Never forward another query string or a hash.
export function roomShareUrl(code: string) {
  const url = new URL(localizeHref("/"), window.location.origin);
  url.searchParams.set("room", code);
  return url.href;
}
