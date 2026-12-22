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
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      outputStructure: "message-modules",
      emitTsDeclarations: true,
      cookieName: "PARAGLIDE_LOCALE",
      strategy: ["url", "cookie", "preferredLanguage", "baseLocale"],
      urlPatterns: [
        {
          pattern: "/",
          localized: [
            ["en", "/en"],
            ["lv", "/lv"],
          ],
        },
        {
          pattern: "/:path(.*)?",
          localized: [
            ["en", "/en/:path(.*)?"],
            ["lv", "/lv/:path(.*)?"],
          ],
        },
      ],
    }),
    devtools(),
    nitro(),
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
