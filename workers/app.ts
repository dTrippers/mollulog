import * as Sentry from "@sentry/cloudflare";
import { env as workerEnv } from "cloudflare:workers";
import { createRequestHandler } from "react-router";
import * as serverBuild from "virtual:react-router/server-build";
import {
  applySessionValidationResponse,
  validateSessionRequest,
} from "~/auth/session-validation.server";
import { watchIo } from "~/lib/io-watchdog";
import { createServerSentryOptions } from "~/lib/observability.server";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { configureBaqlApiKey } from "~/lib/baql";
import { createCrawlerRateLimitResponse } from "~/lib/crawler-rate-limit.server";
import { createRequestDiagnostics, type RequestDiagnostics } from "~/lib/request-diagnostics";
import { RUNTIME_TIMEOUTS } from "~/lib/runtime-timeouts";
import { createApiHostNotice } from "~/lib/api-host-notice.server";
import { parseSiteAddress, siteBasename } from "~/lib/site-language";
import { createTrailingSlashResponse } from "~/lib/site-language-routing.server";
import { markOcrTaskDeadLetter } from "~/models/ocr-job";

export { CacheRefreshService } from "./cache-refresh-service";
export { CacheRefreshWorkflow } from "./cache-refresh-workflow";
export { CrawlerRateLimiter } from "./crawler-rate-limiter";

type ObservabilityEnv = Env & {
  SERVER_SENTRY_DSN?: string;
};

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: {
      env: ObservabilityEnv;
      ctx: ExecutionContext;
      colo?: string;
      requestDiagnostics?: RequestDiagnostics;
    };
  }
}

configureBaqlApiKey((workerEnv as unknown as Partial<Pick<Env, "BAQL_API_KEY">>).BAQL_API_KEY);

// Each language is the same app under its own basename, so route modules and links never name the language.
const requestHandlers = {
  ko: createRequestHandler(serverBuild, import.meta.env.MODE),
  en: createRequestHandler({ ...serverBuild, basename: siteBasename("en") }, import.meta.env.MODE),
  ja: createRequestHandler({ ...serverBuild, basename: siteBasename("ja") }, import.meta.env.MODE),
};

const handler: ExportedHandler<ObservabilityEnv> = {
  async fetch(request, env, ctx) {
    const apiHostNotice = createApiHostNotice(request, env);
    if (apiHostNotice) return apiHostNotice;

    const trailingSlashResponse = createTrailingSlashResponse(request);
    if (trailingSlashResponse) return trailingSlashResponse;

    // Before the session check and the router, so that a refused request reads no data.
    const crawlerRateLimitResponse = await createCrawlerRateLimitResponse(request, env, ctx);
    if (crawlerRateLimitResponse) return crawlerRateLimitResponse;

    const { pathname } = new URL(request.url);
    const requestDiagnostics = createRequestDiagnostics(request, serverBuild.assets.version);
    const sessionValidation = await validateSessionRequest(env, request, ctx);
    if (sessionValidation.kind === "response") {
      return sessionValidation.response;
    }

    const response = await watchIo(
      "request",
      requestHandlers[parseSiteAddress(pathname).language](request, {
        cloudflare: { env, ctx, colo: request.cf?.colo, requestDiagnostics },
      }),
      { method: request.method, path: pathname },
      RUNTIME_TIMEOUTS.watchdogWarnMs.request,
    );
    return applySessionValidationResponse(response, sessionValidation);
  },
  async queue(batch, env, ctx) {
    for (const message of batch.messages) {
      try {
        await markOcrTaskDeadLetter(env, message.body, { ctx });
        message.ack();
      } catch (error) {
        console.error("Failed to persist OCR dead letter", sanitizeErrorForLogging(error));
        message.retry({ delaySeconds: 60 });
      }
    }
  },
};

export default Sentry.withSentry<ObservabilityEnv>(createServerSentryOptions, handler);
