import { InvalidWorkerBodyError } from "./worker-request.server";

// The frame is shown in an <img>, so only a small JPEG or WebP data URL is stored.
export const WORKER_FRAME_MAX_LENGTH = 200 * 1024;
const WORKER_FRAME = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function parseWorkerFrame(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > WORKER_FRAME_MAX_LENGTH || !WORKER_FRAME.test(value)) {
    throw new InvalidWorkerBodyError("Invalid frame.");
  }
  return value;
}

const isText = (value: unknown): value is string | null => value === null || typeof value === "string";

export function parseWorkerVideo(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new InvalidWorkerBodyError("Invalid video.");
  }
  const { youtubeId, title, channelTitle } = value as Record<string, unknown>;
  if (!isText(title) || !isText(channelTitle) || (youtubeId !== undefined && typeof youtubeId !== "string")) {
    throw new InvalidWorkerBodyError("Invalid video.");
  }
  return { title, channelTitle, ...(youtubeId === undefined ? {} : { youtubeId }) };
}
