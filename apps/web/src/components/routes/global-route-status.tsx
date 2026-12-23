import React from "react";
import * as Sentry from "@sentry/tanstackstart-react";
import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader } from "#/components/ui/card";
import { Caption, H2 } from "#/components/typography";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";

function errorMessage(error: unknown) {
  void error;
  return m.unexpected_page_error();
}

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
      <div className="flex min-h-full flex-1 items-center justify-center p-6 sm:p-8">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <Caption className="font-medium tracking-display uppercase">{eyebrow}</Caption>
            <div className="space-y-1">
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
    </>
  );
}

class GlobalRouteErrorBoundary extends React.Component<ErrorComponentProps> {
  override render() {
    return (
      <RouteStatusFrame
        eyebrow={m.application_error()}
        title={m.something_went_wrong()}
        description={errorMessage(this.props.error)}
      >
        <Button type="button" onClick={this.props.reset}>
          {m.try_again()}
        </Button>
        <Button render={<Link to="/" />} variant="outline">
          {m.go_home()}
        </Button>
      </RouteStatusFrame>
    );
  }
}

const SentryWrappedGlobalRouteErrorBoundary = Sentry.withErrorBoundary(GlobalRouteErrorBoundary, {
  fallback: (
    <RouteStatusFrame
      eyebrow={m.application_error()}
      title={m.something_went_wrong()}
      description={m.error_view_failed()}
    >
      <Button type="button" onClick={() => window.location.assign("/")}>
        {m.reload_app()}
      </Button>
    </RouteStatusFrame>
  ),
});

export function GlobalErrorComponent(props: ErrorComponentProps) {
  React.useEffect(() => {
    Sentry.captureException(props.error);
  }, [props.error]);

  return <SentryWrappedGlobalRouteErrorBoundary {...props} />;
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
