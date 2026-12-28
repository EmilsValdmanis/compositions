import { useEffect, useRef } from "react";
import { useIsMobile } from "#/hooks/use-mobile";
import { usePreference } from "@ui-sdk/react/preferences";
import { boardTheme, colorScheme } from "#/lib/preferences";
import { Coast } from "#/components/coast";
import { HeadContent, Scripts, useLocation } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { ReactQueryDevtoolsPanel } from "@tanstack/react-query-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { AppPreferences } from "#/components/app-preferences";
import { Toaster } from "#/components/ui/toast";
import { getLocale } from "#/paraglide/runtime.js";

function BrowserTheme() {
  const { value: theme } = usePreference(boardTheme);
  const { resolved } = usePreference(colorScheme);
  const meta = useRef<HTMLMetaElement>(null);
  useEffect(() => {
    // Read the resolved color, since the palette token can contain light-dark().
    if (meta.current)
      meta.current.content = getComputedStyle(document.documentElement).backgroundColor;
  }, [theme, resolved]);
  return <meta ref={meta} name="theme-color" content="#116ceb" />;
}

export function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang={getLocale()} suppressHydrationWarning>
      <head>
        <HeadContent />
        <BrowserTheme />
      </head>
      <body>
        <div className="app-shell fixed inset-0 isolate flex h-dvh w-full flex-col overflow-clip">
          <AppPreferences>
            <Coast />
            {children}
            <Toaster />
          </AppPreferences>
          {import.meta.env.DEV && <DevelopmentTools />}
        </div>
        <Scripts />
      </body>
    </html>
  );
}

// Developer widgets cover the last cards on narrow screens. Keep the route
// and viewport subscriptions out of the production document as well.
function DevelopmentTools() {
  const focusedPreview = useLocation({
    select: (location) => location.pathname.endsWith("/dev-ui") && Boolean(location.search.view),
  });
  const mobile = useIsMobile();
  if (focusedPreview || mobile) return null;
  return (
    <>
      {import.meta.env.VITE_REACT_SCAN === "true" && (
        <script
          crossOrigin="anonymous"
          async
          src="https://unpkg.com/react-scan@0.5.7/dist/auto.global.js"
        />
      )}
      <TanStackDevtools
        config={{
          position: "bottom-right",
        }}
        plugins={[
          {
            name: "Tanstack Router",
            render: <TanStackRouterDevtoolsPanel />,
          },
          {
            name: "Tanstack Query",
            render: <ReactQueryDevtoolsPanel />,
          },
        ]}
      />
    </>
  );
}
