import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { toPublicOcrError } from "~/domain/ocr";
import { getLogger } from "~/lib/observability.server";
import { confirmOcrLiveFrame, publishPendingOcrOutbox } from "~/models/ocr-job";

// Confirms an uploaded screen-share frame and wakes the live-task publisher, so recognition starts without the cron.
export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  if (request.method !== "POST") return data({ error: "Method not allowed" }, { status: 405 });
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "api.ocr.jobs.frames.confirm", jobUid: params.jobUid });
  const sensei = await getActiveSensei(env, request);
  if (!sensei) return data({ error: "로그인이 필요해요" }, { status: 401 });
  if (!params.jobUid || !params.imageUid) return data({ error: "OCR 작업 UID가 필요해요" }, { status: 400 });
  try {
    const frame = await confirmOcrLiveFrame(env, sensei.id, params.jobUid, params.imageUid, { ctx });
    ctx.waitUntil(publishPendingOcrOutbox(env, 25, { ctx, liveOnly: true }));
    return data(frame);
  } catch (error) {
    const publicError = toPublicOcrError(error, "캡처한 화면을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
    if (!publicError.expected) logger.error("OCR screen-share frame confirmation failed", error);
    return data({ error: publicError.message }, { status: publicError.status });
  }
};
