import type { QuestionRequest } from "~/models/al1s-question-contract";
import type { RecruitRecommendationRequest } from "~/models/recruit-recommendation-contract";

type Al1sRecommendationBinding = { getRecruitRecommendations(request: RecruitRecommendationRequest): Promise<unknown> };
type Al1sBinding = { runQuestion(request: QuestionRequest, onEvent?: (event: unknown) => void): Promise<unknown> };

declare global {
  interface Env {
    /** Set to any truthy string to bypass KV cache. For local development only. */
    DISABLE_CACHE?: string;
    /** Cloudflare Queue REST endpoint used only by local E2E development. */
    OCR_QUEUE_API_URL?: string;
    /** Cloudflare Queue REST endpoint of the student video queue, used only by local E2E development. */
    OCR_VIDEO_QUEUE_API_URL?: string;
    /** Cloudflare Queue REST endpoint of the live (screen-share) queue, used only by local E2E development. */
    OCR_LIVE_QUEUE_API_URL?: string;
    /** Cloudflare API token with Queues Write permission, used only by local E2E development. */
    OCR_QUEUE_API_TOKEN?: string;
    /** Federated credential binding for api.anthropic.com, declared only in the production environments. */
    ANTHROPIC?: AnthropicCredentialBinding;
    /** For local development only; deployed Workers use the ANTHROPIC binding. */
    ANTHROPIC_API_KEY?: string;
    /** YouTube Data API v3 key for the raid video collection (mollulog-cron). */
    YOUTUBE_API_KEY?: string;
    QUESTION_RATE_LIMITER: RateLimit;
    AL1S: Al1sBinding;
    AL1S_RECOMMENDATIONS: Al1sRecommendationBinding;
  }
}
