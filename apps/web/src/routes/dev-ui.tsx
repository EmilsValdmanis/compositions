import { DevAnalyticsUi } from "#/dev/dev-analytics-ui";
import { AuthLayout } from "#/components/routes/auth-layout";
import SignInButton from "#/components/auth/sign-in-button";
import { GameRulesDialog } from "#/game/rules/game-rules-dialog";
import { z } from "zod";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { DevEloUi } from "#/dev/dev-elo-ui";
import { DevGameUi } from "#/dev/dev-game-ui";
import { ProtectedLayout } from "#/components/routes/protected-layout";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/dev-ui")({
  validateSearch: z.object({
    view: z
      .enum([
        "signin",
        "lobby",
        "member",
        "recycle",
        "analytics",
        "elo",
        "profile",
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
    theme: z.enum(["regatta", "solstice", "coral", "ghostlight"]).optional().catch(undefined),
  }),
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw redirect({ to: "/" });
    }
  },
  head: ({ match }) => ({
    meta: [{ title: pageTitle(m.dev_ui()) }],
    links: match.search.theme
      ? [{ rel: "stylesheet", href: `/themes/${match.search.theme}/theme.css` }]
      : [],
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
