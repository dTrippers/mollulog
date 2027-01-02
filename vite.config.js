import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import {
  assertNoRepositoryEnvironmentFiles,
  workerBindingsFromEnvironment,
} from "./scripts/local-dev-env.mjs";

const AYUMU_CONFIG_ENV = "MOLLULOG_AYUMU_CONFIG_PATH";

// Each browser asset is a billed CDN request, and every deploy renames the chunks it touches.
// Keep the framework in its own chunk so deploys that use the same framework APIs leave it
// cached, and serve icons as one file instead of one file per icon. Put the small modules that
// many routes use in one file too: without that group each becomes its own file, most under 1KB,
// and a first visit asks for about a hundred. Its size limit keeps out large modules that are
// only needed on some of those routes, such as the generated GraphQL documents.
const CLIENT_CODE_SPLITTING_GROUPS = [
  {
    name: "vendor-react",
    test: /[\\/]node_modules[\\/](?:react|react-dom|react-router|scheduler)[\\/]/,
    priority: 20,
  },
  {
    name: "icons",
    test: /[\\/]node_modules[\\/]@heroicons[\\/]/,
    priority: 10,
  },
  {
    name: "shared",
    minShareCount: 15,
    maxModuleSize: 4000,
    priority: 1,
  },
];

export function workerConfigForCommand(command, env = process.env) {
  return command === "serve"
    ? { secrets: { required: Object.keys(workerBindingsFromEnvironment(env)) } }
    : undefined;
}

export default defineConfig(({ mode, command }) => {
  assertNoRepositoryEnvironmentFiles(process.cwd(), { includeDevVars: command === "serve" });
  const ayumuConfigPath = process.env[AYUMU_CONFIG_ENV]?.trim();
  const useAyumu = command === "serve" && mode === "development" && Boolean(ayumuConfigPath);
  if (useAyumu && !existsSync(resolve(process.cwd(), ayumuConfigPath))) {
    throw new Error(`${AYUMU_CONFIG_ENV} does not point to an existing Wrangler config.`);
  }
  const allowedHosts = process.env.ALLOWED_HOSTS
    ?.split(",")
    .map((host) => host.trim())
    .filter(Boolean);
  const developmentWorkerConfig = workerConfigForCommand(command);
  const workerConfigOption = developmentWorkerConfig ? { config: developmentWorkerConfig } : {};
  if (command === "serve") process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "true";

  return {
    envDir: false,
    server: {
      port: 8787,
      allowedHosts: allowedHosts?.length ? allowedHosts : undefined,
    },
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      cloudflare({
        ...workerConfigOption,
        viteEnvironment: { name: "ssr" },
        persistState: {
          path: process.env.WRANGLER_PERSIST_TO ?? ".wrangler/state",
        },
        auxiliaryWorkers: [
          {
            configPath: "./wrangler.cron.jsonc",
            ...workerConfigOption,
            viteEnvironment: { name: "cron" },
          },
          ...(useAyumu
            ? [
                {
                  configPath: ayumuConfigPath,
                  config: (_config, { entryWorkerConfig }) => ({
                    compatibility_date: entryWorkerConfig.compatibility_date,
                    hyperdrive: entryWorkerConfig.hyperdrive,
                  }),
                  devOnly: true,
                  viteEnvironment: { name: "ayumu" },
                },
              ]
            : []),
        ],
      }),
      tailwindcss(),
      reactRouter(),
    ],
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: { groups: CLIENT_CODE_SPLITTING_GROUPS },
            },
          },
        },
      },
    },
    worker: {
      format: "es",
    },
  };
});
