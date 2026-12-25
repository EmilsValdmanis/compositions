import { authSessionSchema, type AuthSession } from "@compositions/protocol/http";
import { getCookie } from "@tanstack/react-start/server";
import { requestBackend } from "./backend-request";

export async function readRequestSession(): Promise<AuthSession> {
  // Better Auth uses the secure prefix on HTTPS. Only the API validates the token.
  if (
    !getCookie("__Secure-compositions.session_token") &&
    !getCookie("compositions.session_token")
  ) {
    return null;
  }

  const response = await requestBackend("/auth/session", { forwardSession: true });
  if (!response.ok) {
    throw new Error(`failed to load session: ${response.status}`);
  }
  return authSessionSchema.parse(await response.json());
}
