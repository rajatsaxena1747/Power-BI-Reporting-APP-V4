// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { readFileSync } from "node:fs";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

const mode = process.env["NODE_ENV"] === "production" ? "production" : "development";
const env = loadEnv(mode, process.cwd(), "");
const neonAuthUrl = env["VITE_NEON_AUTH_URL"] || env["NEON_AUTH_BASE_URL"] || "";
const localHttpsCertPath = env["LOCAL_HTTPS_CERT_PATH"];
const localHttpsCertPassword = env["LOCAL_HTTPS_CERT_PASSWORD"];

export default defineConfig({
  nitro: {
    preset: "node-server",
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: {
      "import.meta.env.VITE_NEON_AUTH_URL": JSON.stringify(neonAuthUrl),
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      ...(localHttpsCertPath
        ? {
            https: {
              pfx: readFileSync(localHttpsCertPath),
              ...(localHttpsCertPassword ? { passphrase: localHttpsCertPassword } : {}),
            },
          }
        : {}),
    },
  },
});
