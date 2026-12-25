import { beforeEach, expect, it, vi } from "bun:test";

await vi.mock("@tanstack/react-start/server", () => ({ getCookie: vi.fn() }));
await vi.mock("./backend-request", () => ({ requestBackend: vi.fn() }));

const { getCookie } = await import("@tanstack/react-start/server");
const { requestBackend } = await import("./backend-request");
const { readRequestSession } = await import("./auth");

beforeEach(() => {
  vi.resetAllMocks();
});

it.each([undefined, "sidebar_state", "compositions.session_data"])(
  "skips session requests without a token (other cookie: %s)",
  async (cookie) => {
    vi.mocked(getCookie).mockImplementation((name) => (name === cookie ? "true" : undefined));
    expect(await readRequestSession()).toBeNull();
    expect(requestBackend).not.toHaveBeenCalled();
  },
);

it.each(["__Secure-compositions.session_token", "compositions.session_token"])(
  "uses the API result for %s and checks again after expiry",
  async (cookie) => {
    const session = {
      user: {
        id: "player",
        name: "Player",
        email: "",
        image: "",
        isAdmin: false,
        isGuest: true,
        onboardingVersion: 0,
        requiredOnboardingVersion: 1,
      },
    };
    vi.mocked(getCookie).mockImplementation((name) => (name === cookie ? "token" : undefined));
    vi.mocked(requestBackend)
      .mockResolvedValueOnce(Response.json(session))
      .mockResolvedValueOnce(Response.json(null));
    expect(await readRequestSession()).toEqual(session);
    expect(await readRequestSession()).toBeNull();
    expect(requestBackend).toHaveBeenCalledTimes(2);
    expect(requestBackend).toHaveBeenCalledWith("/auth/session", { forwardSession: true });
  },
);
