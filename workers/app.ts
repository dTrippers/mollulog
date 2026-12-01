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
import { createRequestDiagnostics, type RequestDiagnostics } from "~/lib/request-diagnostics";
import { RUNTIME_TIMEOUTS } from "~/lib/runtime-timeouts";
import { handleMolluLogApiRequest } from "~/api/mollulog-api.server";
import { markOcrTaskDeadLetter } from "~/models/ocr-job";

export { CacheRefreshService } from "./cache-refresh-service";
export { CacheRefreshWorkflow } from "./cache-refresh-workflow";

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

const requestHandler = createRequestHandler(serverBuild, import.meta.env.MODE);

const handler: ExportedHandler<ObservabilityEnv> = {
  async fetch(request, env, ctx) {
    const apiResponse = await handleMolluLogApiRequest(request, env, ctx);
    if (apiResponse) return apiResponse;

    const requestDiagnostics = createRequestDiagnostics(request, serverBuild.assets.version);
    const sessionValidation = await validateSessionRequest(env, request, ctx);
    if (sessionValidation.kind === "response") {
      return sessionValidation.response;
    }

    const response = await watchIo(
      "request",
      requestHandler(request, {
        cloudflare: { env, ctx, colo: request.cf?.colo, requestDiagnostics },
      }),
      { method: request.method, path: new URL(request.url).pathname },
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
