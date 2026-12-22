import { backendURL } from "./backend-url";
import { startupFetch } from "./startup-fetch";

async function authURL(path: string) {
  const url = new URL(backendURL(path, import.meta.env.VITE_GAME_SERVER_URL));
  // A tab can outlive the API. Wake it with a read before a one-shot OAuth redirect or POST.
  if (Date.now() - performance.timeOrigin >= 5 * 60_000) {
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

export const authClient = {
  completeOnboarding: () => postAuth("/auth/onboarding/complete", "complete onboarding"),
  signOut: () => postAuth("/auth/logout", "sign out"),
  signInWithGoogle,
};
