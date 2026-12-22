import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { isOcrLiveScanEnabled, parseOcrUploadRequest, toPublicOcrError } from "~/domain/ocr";
import { getLogger } from "~/lib/observability.server";
import {
  createOcrJob,
  createOcrLiveScan,
  getOcrUploadQuota,
  listRecentOcrJobs,
  OcrQuotaExceededError,
} from "~/models/ocr-job";
import { listSyncDraftsBySourceRefs } from "~/models/sync-draft";

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request);
  if (!sensei) return data({ error: "로그인이 필요해요" }, { status: 401 });
  const requestedJobKind = new URL(request.url).searchParams.get("jobKind");
  const jobKind =
    requestedJobKind === "all"
      ? undefined
      : requestedJobKind === "student_detail_video_v1"
        ? "student_detail_video_v1"
        : requestedJobKind === "student_detail_images_v1"
          ? "student_detail_images_v1"
          : "item_inventory_images_v1";
  const [jobs, quota] = await Promise.all([
    listRecentOcrJobs(env, sensei.id, { ctx, jobKind }),
    getOcrUploadQuota(env, sensei.id, { ctx, jobKind }),
  ]);
  const applications = await listSyncDraftsBySourceRefs(
    env,
    sensei.id,
    "first_party_ocr",
    jobs.map((job) => job.uid),
  );
  return data({
    quota,
    jobs: jobs.map((job) => ({
      ...job,
      application: toApplication(applications[job.uid]),
    })),
  });
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  if (request.method !== "POST") return data({ error: "Method not allowed" }, { status: 405 });
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "api.ocr.jobs.create" });
  const sensei = await getActiveSensei(env, request);
  if (!sensei) return data({ error: "로그인이 필요해요" }, { status: 401 });
  try {
    const body: unknown = await request.json();
    // A screen share starts with no frame: its frames are reserved one by one while it captures.
    if (body && typeof body === "object" && (body as { inputSource?: unknown }).inputSource === "screen_share") {
      // While screen-share scans are off, a page that still shows the entry gets the screen-share start error.
      if (!isOcrLiveScanEnabled(env)) {
        return data({ error: "화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 403 });
      }
      return data(await createOcrLiveScan(env, sensei.id, { ctx }), { status: 201 });
    }
    const input = parseOcrUploadRequest(body);
    return data(await createOcrJob(env, sensei.id, input, { ctx }), { status: 201 });
  } catch (error) {
    if (error instanceof OcrQuotaExceededError) {
      return data({ error: error.message, quota: error.quota }, { status: 429 });
    }
    const publicError = toPublicOcrError(error, "인식 작업을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
    if (!publicError.expected) logger.error("OCR job creation failed", error);
    return data({ error: publicError.message }, { status: publicError.status });
  }
};

function toApplication(draft: { status: string; appliedAt: string | null } | undefined) {
  return draft ? { status: draft.status, appliedAt: draft.appliedAt } : null;
}
