import { HeadContent, Scripts } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { ReactQueryDevtoolsPanel } from "@tanstack/react-query-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { AppPreferences } from "#/components/app-preferences";
import { Toaster } from "#/components/ui/toast";
import { getLocale } from "#/paraglide/runtime.js";

export function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang={getLocale()} suppressHydrationWarning>
      <head>
        <HeadContent />
        {import.meta.env.DEV && (
          <script
            crossOrigin="anonymous"
            defer
            src="https://unpkg.com/react-scan@0.5.7/dist/auto.global.js"
          />
        )}
      </head>
      <body>
        <div className="flex h-dvh w-full flex-col">
          <AppPreferences>
            {children}
            <Toaster />
          </AppPreferences>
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
        </div>
        <Scripts />
      </body>
    </html>
  );
}
