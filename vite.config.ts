import { sites } from "@openai/sites-vite-plugin";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import vinext from "vinext";
import { defineConfig, type Plugin } from "vite";
import hostingConfig from "./.openai/hosting.json";
import {
  buildHealthDashboard,
  isHealthExport,
  type HealthExport,
} from "./app/lib/health";

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

function localHealthSource(): Plugin {
  return {
    name: "atrio-local-health-source",
    configureServer(server) {
      server.middlewares.use("/api/health", async (_request, response, next) => {
        try {
          const config = JSON.parse(
            await readFile(path.join(process.cwd(), ".health-source.json"), "utf8"),
          ) as { directory?: unknown };
          if (typeof config.directory !== "string") return next();
          const files = (await readdir(config.directory))
            .filter((file) => file.toLowerCase().endsWith(".json"))
            .sort()
            .slice(-400);
          const records: HealthExport[] = [];
          for (const file of files) {
            try {
              const payload: unknown = JSON.parse(
                await readFile(path.join(config.directory, file), "utf8"),
              );
              if (isHealthExport(payload)) records.push(payload);
            } catch {
              // Keep scanning: one malformed day should not block the dashboard.
            }
          }
          const body = JSON.stringify(
            buildHealthDashboard(records, { mode: "local", label: "Carpeta local" }),
          );
          response.statusCode = 200;
          response.setHeader("content-type", "application/json; charset=utf-8");
          response.setHeader("cache-control", "no-store");
          response.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "site-creator-d1",
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      localHealthSource(),
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
