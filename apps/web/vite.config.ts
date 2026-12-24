import { defineConfig } from "vite-plus";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;
const config = defineConfig({
  resolve: { tsconfigPaths: true },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            // These runtimes change far less often than game screens. Cache
            // them independently so an app update reuses the downloaded code.
            codeSplitting: {
              groups: [
                {
                  name: "react-runtime",
                  priority: 1,
                  test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                },
                { name: "zod", priority: 1, test: /[\\/]node_modules[\\/]zod[\\/]/ },
                // Without a DSN only tiny middleware stubs remain. Inline those.
                {
                  name: "sentry",
                  priority: 1,
                  minSize: 4096,
                  test: /[\\/]node_modules[\\/]@sentry[\\/]/,
                },
                // Keep the router’s small shared dependencies together. Routes stay split.
                { name: "shell", test: /[\\/]src[\\/]router\.tsx$/ },
              ],
            },
          },
        },
      },
    },
  },
  plugins: [
    paraglideVitePlugin({ project: "./project.inlang" }),
    devtools(),
    nitro({ plugins: ["./server/www.ts"] }),
    tailwindcss(),
    tanstackStart(),
    viteReact({ compiler: true }),
    Boolean(sentryAuthToken || process.env.VITE_SENTRY_DSN) &&
      sentryTanstackStart({
        org: "emils-valdmanis",
        project: "frontend",
        sourcemaps: { upload: Boolean(sentryAuthToken) },
        telemetry: false,
        authToken: sentryAuthToken,
      }),
  ],
});

export default config;
