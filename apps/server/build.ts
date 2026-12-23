import { sentryBunPlugin } from "@sentry/bun/plugin";

// Both runtimes need the same instrumented bundle. The native compiler
// cannot apply the instrumentation plugin's banner itself.
await Bun.build({
  entrypoints: ["./src/index.ts"],
  target: "bun",
  outdir: "dist",
  sourcemap: "linked",
  // Disable the release uploader, keep build-time instrumentation.
  plugins: [sentryBunPlugin({ disable: true, buildTimeInstrumentation: true, telemetry: false })],
});
