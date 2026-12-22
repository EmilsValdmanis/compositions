import { authSessionSchema, type AuthSession } from "@compositions/protocol/http";
import { requestBackend } from "./backend-request";

export async function readRequestSession(): Promise<AuthSession> {
  const response = await requestBackend("/auth/session", { forwardSession: true });
  if (!response.ok) {
    throw new Error(`failed to load session: ${response.status}`);
  }
  return authSessionSchema.parse(await response.json());
}
