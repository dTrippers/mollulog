import * as Sentry from "@sentry/cloudflare";
import { env as workerEnv } from "cloudflare:workers";
import { configureBaqlApiKey } from "~/lib/baql";
import { getIoWatchdogContext, watchIo } from "~/lib/io-watchdog";
import { createServerSentryOptions } from "~/lib/observability.server";
import { serializeErrorForLogging } from "~/lib/privacy-scrub";
import { RUNTIME_TIMEOUTS } from "~/lib/runtime-timeouts";
import { isTimeoutError, withTimeout } from "~/lib/with-timeout";
import { runScheduledJobs } from "~/jobs/scheduled";

type ObservabilityEnv = Env & {
  SERVER_SENTRY_DSN?: string;
};

configureBaqlApiKey((workerEnv as unknown as Partial<Pick<Env, "BAQL_API_KEY">>).BAQL_API_KEY);

const handler: ExportedHandler<ObservabilityEnv> = {
  scheduled(controller, env, ctx) {
    const scheduledContext = {
      eventType: "scheduled",
      cron: controller.cron,
      scheduledTime: controller.scheduledTime,
    };

    ctx.waitUntil(
      watchIo(
        "scheduled.run",
        withTimeout(
          runScheduledJobs(env, ctx, {
            cron: controller.cron,
            scheduledTime: controller.scheduledTime,
          }),
          RUNTIME_TIMEOUTS.scheduled.run,
          "scheduled.run",
        ),
        scheduledContext,
        RUNTIME_TIMEOUTS.watchdogWarnMs.scheduled,
      ).catch((error) => {
        if (isTimeoutError(error)) {
          console.error(
            "[io-watchdog] timeout",
            getIoWatchdogContext({
              label: "scheduled.run",
              timeoutMs: RUNTIME_TIMEOUTS.scheduled.run,
              ...scheduledContext,
            }),
          );
          return;
        }

        console.error(
          "[io-watchdog] failed",
          getIoWatchdogContext({
            label: "scheduled.run",
            error: serializeErrorForLogging(error),
            ...scheduledContext,
          }),
        );
      }),
    );
  },
};

export default Sentry.withSentry<ObservabilityEnv>(createServerSentryOptions, handler);
