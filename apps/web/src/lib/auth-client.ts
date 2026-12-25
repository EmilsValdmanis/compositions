import { backendURL } from "./backend-url";
import { startupFetch } from "./startup-fetch";

async function authURL(path: string) {
  const url = new URL(backendURL(path, import.meta.env.VITE_GAME_SERVER_URL));
  // Signed-out pages skip the session lookup, so even a fresh tab can hit a sleeping API.
  const signingIn = path === "/auth/google" || path === "/auth/guest";
  if (signingIn || Date.now() - performance.timeOrigin >= 5 * 60_000) {
    const health = await startupFetch(new URL("/health", url), { cache: "no-store" });
    if (!health.ok) throw new Error(`API unavailable: ${health.status}`);
  }
  return url;
}

async function postAuth(path: string, action: string) {
  const response = await fetch(await authURL(path), {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`failed to ${action}: ${response.status}`);
  }
}

async function signInWithGoogle(returnTo?: string) {
  const url = await authURL("/auth/google");
  if (returnTo) {
    url.searchParams.set("returnTo", returnTo);
  }
  window.location.assign(url);
}

async function signInAsGuest(name: string, returnTo: string) {
  const response = await fetch(await authURL("/auth/guest"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 429) return "limited";
  if (response.status !== 204) throw new Error("Guest login failed");
  const { origin } = window.location;
  const destination = new URL(returnTo, origin);
  window.location.assign(
    destination.origin === origin &&
      (destination.protocol === "http:" || destination.protocol === "https:")
      ? destination
      : new URL("/", origin),
  );
  return "success";
}

export const authClient = {
  signInAsGuest,
  completeOnboarding: () => postAuth("/auth/onboarding/complete", "complete onboarding"),
  signOut: () => postAuth("/auth/logout", "sign out"),
  signInWithGoogle,
};
