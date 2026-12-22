interface Env {
  KV_CACHE: KVNamespace;
  KV_SESSION: KVNamespace;
  HYPERDRIVE: Hyperdrive;
  CACHE_REFRESH_WORKFLOW: Workflow<{ requestedBy: number }>;
  OCR_TASKS?: Queue<OcrTaskMessage>;
  /** Student detail video tasks: read by the AOI pod's video runner, so videos never wait behind images or block them. */
  OCR_VIDEO_TASKS?: Queue<OcrTaskMessage>;
  /** Screen-share frames and finalizers: the AOI runner serves this queue before OCR_TASKS. */
  OCR_LIVE_TASKS?: Queue<OcrTaskMessage>;
  DISCORD_NOTIFICATIONS_QUEUE?: Queue<DiscordConnectionRequestQueueMessage>;
  OCR_UPLOADS: R2Bucket;
  HOST: string;
  API_HOST?: string;
  OCR_R2_ACCOUNT_ID?: string;
  OCR_R2_ACCESS_KEY_ID?: string;
  OCR_R2_SECRET_ACCESS_KEY?: string;
  OCR_R2_BUCKET_NAME?: string;
  OCR_WORKER_TOKEN?: string;
  /**
   * "true" turns on screen-share scans (the entry on the item scanner and the create API). Off by default, so the web
   * deploys before the live queue, its consumer and the runner are in place.
   */
  OCR_LIVE_SCAN_ENABLED?: string;
  STAGE?: "staging" | "prod";
  DISABLE_CACHE?: string;
  /** Prepended to every `lib/cache` KV key, so a staging branch build keeps its cache apart from the other builds. */
  CACHE_KEY_PREFIX?: string;
  SESSION_SECRET: string;
  GOOGLE_CLIENT_SECRET: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  DISCORD_OAUTH_CLIENT_ID: string;
  DISCORD_OAUTH_CLIENT_SECRET: string;
  FRONT_SENTRY_DSN?: string;
  SERVER_SENTRY_DSN?: string;
  /** BAQL API key sent to BAQL's public GraphQL endpoint; requests go unauthenticated without it. */
  BAQL_API_KEY?: string;
}

type OcrTaskMessage = import("~/domain/ocr").OcrTaskMessage;
type DiscordConnectionRequestQueueMessage = {
  type: "connection-request";
  connectionUid: string;
  connectionVersion: number;
};
