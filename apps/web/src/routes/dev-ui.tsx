import { DevAnalyticsUi } from "#/components/routes/dev-analytics-ui";
import { AuthLayout } from "#/components/routes/auth-layout";
import SignInButton from "#/components/auth/sign-in-button";
import TutorialGame from "#/components/game/game-onboarding";
import { GameRulesDialog } from "#/components/game/game-rules-dialog";
import { z } from "zod";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { DevEloUi } from "#/components/routes/dev-elo-ui";
import { DevGameUi } from "#/components/routes/dev-game-ui";
import { ProtectedLayout } from "#/components/routes/protected-layout";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/dev-ui")({
  validateSearch: z.object({
    view: z
      .enum([
        "signin",
        "lobby",
        "analytics",
        "elo",
        "profile",
        "practice",
        "rules",
        "start",
        "board",
        "opening",
        "draw",
        "busy",
        "watch",
        "spectate",
        "deal",
        "results",
        "winner",
        "cards",
      ])
      .optional()
      .catch(undefined),
    room: z
      .string()
      .regex(/^[A-HJ-NP-Z2-9]{6}$/)
      .optional()
      .catch(undefined),
    state: z.enum(["empty", "placement"]).optional().catch(undefined),
  }),
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw redirect({ to: "/" });
    }
  },
  head: () => ({
    meta: [{ title: pageTitle(m.dev_ui()) }],
  }),
  component: DevUiRoute,
});

function DevUiRoute() {
  const { view, state, room } = Route.useSearch();
  const navigate = Route.useNavigate();
  const backToStart = () => navigate({ search: { view: "start" } });
  if (!import.meta.env.DEV) return null;
  if (view === "signin")
    return (
      <AuthLayout>
        <SignInButton returnTo={room ? "/?room=" + room : undefined} />
      </AuthLayout>
    );
  if (view === "practice") return <TutorialGame isCompleting={false} onComplete={backToStart} />;
  return (
    <ProtectedLayout>
      {view === "analytics" ? (
        <DevAnalyticsUi />
      ) : view === "elo" || view === "profile" ? (
        <DevEloUi view={view} key={state} state={state} />
      ) : (
        <DevGameUi key={view} preview={view === "rules" ? "start" : view} />
      )}
      {view === "rules" && (
        <GameRulesDialog
          open
          onOpenChange={(open) => {
            if (!open) void backToStart();
          }}
        />
      )}
    </ProtectedLayout>
  );
}
