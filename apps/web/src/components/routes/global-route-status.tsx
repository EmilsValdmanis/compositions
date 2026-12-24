import React from "react";
import * as Sentry from "@sentry/tanstackstart-react";
import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader } from "#/components/ui/card";
import { GameCard } from "#/components/game/game-card";
import { Caption, H2 } from "#/components/typography";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

function RouteStatusFrame({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <title>{pageTitle(title)}</title>
      <div className="flex min-h-0 flex-1 items-center-safe justify-center overflow-auto p-5 sm:p-8">
        <div className="grid w-full max-w-lg justify-items-center gap-6">
          <div aria-hidden="true" className="-rotate-6">
            <GameCard card={{ isJoker: true }} size="hand" />
          </div>
          <Card className="w-full">
            <CardHeader>
              <Caption className="font-medium tracking-display uppercase">{eyebrow}</Caption>
              <div className="space-y-2">
                <H2>{title}</H2>
                <CardDescription>{description}</CardDescription>
              </div>
            </CardHeader>
            {children ? (
              <CardFooter>
                <div className="flex flex-wrap gap-3">{children}</div>
              </CardFooter>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}

// Keep a last-resort reload action even when telemetry is disabled.
class ErrorView extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    if (import.meta.env.VITE_SENTRY_DSN) Sentry.captureException(error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <RouteStatusFrame
        eyebrow={m.application_error()}
        title={m.something_went_wrong()}
        description={m.error_view_failed()}
      >
        <Button type="button" onClick={() => window.location.assign("/")}>
          {m.reload_app()}
        </Button>
      </RouteStatusFrame>
    );
  }
}

export function GlobalErrorComponent(props: ErrorComponentProps) {
  React.useEffect(() => {
    if (import.meta.env.VITE_SENTRY_DSN) Sentry.captureException(props.error);
  }, [props.error]);

  return (
    <ErrorView>
      <RouteStatusFrame
        eyebrow={m.application_error()}
        title={m.something_went_wrong()}
        description={m.unexpected_page_error()}
      >
        <Button type="button" onClick={props.reset}>
          {m.try_again()}
        </Button>
        <Button render={<Link to="/" />} variant="outline">
          {m.go_home()}
        </Button>
      </RouteStatusFrame>
    </ErrorView>
  );
}

export function GlobalNotFoundComponent() {
  return (
    <RouteStatusFrame
      eyebrow="404"
      title={m.page_not_found()}
      description={m.page_not_found_description()}
    >
      <Button render={<Link to="/" />}>{m.back_home()}</Button>
    </RouteStatusFrame>
  );
}
