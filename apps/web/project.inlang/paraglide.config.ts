import { defineConfig } from "@inlang/paraglide-js";

// Invite links and sign-in redirects must use the same language prefixes
// during install, in tests and in Vite's browser and server bundles.
export default defineConfig({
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
});
