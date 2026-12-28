import type { ComponentProps } from "react";
import { vi } from "bun:test";

await vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(async () => undefined),
  Link: ({
    to,
    params,
    ...props
  }: ComponentProps<"a"> & { to: string; params: { playerId: string } }) => (
    <a {...props} href={to.replace("$playerId", params.playerId)} />
  ),
}));
