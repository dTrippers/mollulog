import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { parseOcrLiveFrameReservation, toPublicOcrError } from "~/domain/ocr";
import { buildOcrInventoryImageCells, normalizeOcrInventoryReviewResourceUids } from "~/domain/ocr-inventory-review";
import { getLogger } from "~/lib/observability.server";
import { getItemCatalogResourceMap } from "~/models/item-catalog";
import { getOcrLiveScanProgress, OcrQuotaExceededError, reserveOcrLiveFrame } from "~/models/ocr-job";

// The screen-share progress a page polls while it captures: the scan state and the frame results stored after `after`.
export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "api.ocr.jobs.frames.progress", jobUid: params.jobUid });
  const sensei = await getActiveSensei(env, request);
  if (!sensei) return data({ error: "로그인이 필요해요" }, { status: 401 });
  if (!params.jobUid) return data({ error: "OCR 작업 UID가 필요해요" }, { status: 400 });
  const afterValue = new URL(request.url).searchParams.get("after") ?? "0";
  const after = Number(afterValue);
  if (!Number.isSafeInteger(after) || after < 0) return data({ error: "요청을 확인해주세요" }, { status: 400 });

  try {
    const progress = await getOcrLiveScanProgress(env, sensei.id, params.jobUid, after, { ctx });
    if (!progress) return data({ error: "인식 작업을 찾을 수 없어요" }, { status: 404 });
    const { job } = progress;
    const catalogResourceMap = await getItemCatalogResourceMap(env);
    const imagesByUid = new Map(job.images.map((image) => [image.uid, image]));
    const resources: Record<string, { assetUid: string; resourceType: string; name: string; rarity: number }> = {};
    const frames = progress.results.flatMap((stored) => {
      const image = imagesByUid.get(stored.imageUid);
      if (!image) return [];
      const cells = buildOcrInventoryImageCells(stored.result, image);
      if (!cells) {
        // An unreadable result adds nothing to the list; the frame still counts as recognized in the progress.
        logger.warn("Stored screen-share frame result is unreadable", { imageUid: stored.imageUid });
        return [];
      }
      const review = normalizeOcrInventoryReviewResourceUids(
        { reviewMode: "cells", cells, reason: null },
        Object.values(catalogResourceMap),
      );
      return [
        {
          cursor: stored.cursor,
          imageUid: stored.imageUid,
          cells: review.cells.map((cell) => {
            const resource = cell.itemUid ? catalogResourceMap[cell.itemUid] : undefined;
            if (cell.itemUid && resource) {
              resources[cell.itemUid] = {
                assetUid: resource.uid,
                resourceType: resource.type,
                name: resource.name,
                rarity: resource.rarity,
              };
            }
            return {
              position: cell.position,
              imageContentKey: cell.imageContentKey,
              status: cell.status,
              itemUid: cell.itemUid,
              quantity: cell.quantity,
              quantityExact: cell.quantityExact,
              quantityKnown: cell.quantityKnown,
            };
          }),
        },
      ];
    });
    return data({
      uid: job.uid,
      status: job.status,
      generation: job.generation,
      progress: job.progress,
      images: job.images.map(({ uid, filename, status }) => ({ uid, filename, status })),
      frames,
      resources,
      cursor: progress.cursor,
    });
  } catch (error) {
    const publicError = toPublicOcrError(error, "인식 작업 상태를 확인하지 못했어요.");
    if (!publicError.expected) logger.error("OCR screen-share progress failed", error);
    return data({ error: publicError.message }, { status: publicError.status });
  }
};

// Reserves one picked frame and returns where to upload it; a frame the scan already has is returned as it is.
export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  if (request.method !== "POST") return data({ error: "Method not allowed" }, { status: 405 });
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "api.ocr.jobs.frames.reserve", jobUid: params.jobUid });
  const sensei = await getActiveSensei(env, request);
  if (!sensei) return data({ error: "로그인이 필요해요" }, { status: 401 });
  if (!params.jobUid) return data({ error: "OCR 작업 UID가 필요해요" }, { status: 400 });
  try {
    const input = parseOcrLiveFrameReservation(await request.json().catch(() => null));
    const reserved = await reserveOcrLiveFrame(env, sensei.id, params.jobUid, input, { ctx });
    return data(reserved, { status: reserved.frame.existing ? 200 : 201 });
  } catch (error) {
    if (error instanceof OcrQuotaExceededError) {
      return data({ error: error.message, quota: error.quota }, { status: 429 });
    }
    const publicError = toPublicOcrError(error, "캡처한 화면을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
    if (!publicError.expected) logger.error("OCR screen-share frame reservation failed", error);
    return data({ error: publicError.message }, { status: publicError.status });
  }
};
