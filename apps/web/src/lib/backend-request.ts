import { getRequest } from "@tanstack/react-start/server";
import { backendURL } from "./backend-url";
import { startupFetch } from "./startup-fetch";

export function requestBackend(
  path: string,
  {
    forwardSession = false,
    method = "GET",
  }: { forwardSession?: boolean; method?: "GET" | "POST" } = {},
) {
  const request = getRequest();
  const headers = new Headers({ accept: "application/json" });
  if (forwardSession) {
    const cookie = request.headers.get("cookie");
    if (cookie) headers.set("cookie", cookie);
  }

  return startupFetch(backendURL(path, process.env.VITE_GAME_SERVER_URL), {
    headers,
    method,
    signal: request.signal,
  });
}
