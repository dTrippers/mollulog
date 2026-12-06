import { ArrowPathIcon, ArrowRightIcon, ArrowsPointingOutIcon, ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigation, useOutletContext } from "react-router";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { ScannerCompletionSummary } from "~/components/v2/features/scanner/ScannerCompletionSummary";
import { ScannerEndBlock } from "~/components/v2/features/scanner/ScannerEndBlock";
import { ScannerFailureNotice } from "~/components/v2/features/scanner/ScannerFailureNotice";
import {
  type ScannerFileStatusItem,
  ScannerFileStatusList,
} from "~/components/v2/features/scanner/ScannerFileStatusList";
import { ScannerJobStatusNotice } from "~/components/v2/features/scanner/ScannerJobStatusNotice";
import { formatScannerQuotaAvailability } from "~/components/v2/features/scanner/ScannerQuota";
import {
  ScannerStepHeader,
  type ScannerStepStates,
  ScannerStepTitle,
} from "~/components/v2/features/scanner/ScannerStepHeader";
import { PageActionBar } from "~/components/v2/layout/PageActionBar";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { Popover } from "~/components/v2/primitives/Popover";
import { ProgressBar } from "~/components/v2/primitives/ProgressBar";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { OCR_ALLOWED_CONTENT_TYPES } from "~/domain/ocr";
import { OCR_INVENTORY_REVIEW_RULE_VERSION, OCR_REVIEW_RULE_VERSION_STALE_CODE } from "~/domain/ocr-inventory-review";
import type { ResourceTypeEnum } from "~/graphql/graphql";
import { mapWithConcurrencyLimit } from "~/lib/concurrency";
import { cn } from "~/lib/utils";
import type { ScannerOutletContext } from "../scanner";
import ScannerFileList from "../scanner._components/ScannerFileList";
import ScannerImageDialog from "../scanner._components/ScannerImageDialog";
import ScannerJobSkeleton from "../scanner._components/ScannerJobSkeleton";
import { notifyScannerJobsChanged } from "../scanner._components/ScannerJobsPanel";
import ScannerUploadSection from "../scanner._components/ScannerUploadSection";
import ScannerUploadTargetGuide from "../scanner._components/ScannerUploadTargetGuide";
import {
  formatScannerBytes,
  reportScannerExpiredSubmitIfNeeded,
  reportScannerUploadFailure,
  requestScannerJson,
  ScannerApiRequestError,
  ScannerInputError,
  type ScannerPhase,
  type ScannerUploadStage,
  toScannerErrorMessage,
  uploadScannerFile,
} from "../scanner._components/scanner-client";
import {
  formatScannerRelativeTime,
  getScannerCompletionState,
  getScannerImageCountLabel,
  getScannerJobStatusView,
  getScannerTerminalJobDescription,
  getScannerTerminalJobTitle,
  getScannerUnavailableResultMessage,
  SCANNER_REVIEW_RULE_STALE_MESSAGE,
  scannerMessages,
} from "../scanner._components/scanner-messages";
import { getScannerStepBody } from "../scanner._components/scanner-step-body";
import {
  getScannerImageContentType,
  ITEM_SCANNER_ACCEPT_SPEC,
  mergeScannerFiles,
  scannerFileKey,
  validateScannerFiles,
} from "../scanner._components/scanner-upload";
import { sha256FileInWorker } from "../scanner._components/sha256-client";
import type { ScannerUploadQuota } from "../scanner._components/UploadQuotaMeter";
import { useScannerJob } from "../scanner._components/useScannerJob";
import {
  buildCellApplyPayload,
  buildCellReviewAttentionCounts,
  buildCellReviewPreviewSummary,
  type CandidateDetails,
  type CellEdit,
  CellReviewPanel,
  cellAddressKey,
  mergeCellCandidateQuantities,
  evaluateCellReview,
  type ReviewCell,
  type UidPicks,
} from "./resource-cell-review";
import {
  evaluateLiveScanResult,
  formatLiveScanProgress,
  LiveScanEntry,
  LiveScanProgressList,
  LiveScanResultList,
  LiveScanStopButton,
  liveResultResources,
  type UidQuantityEdits,
  UnresolvedUidPicker,
} from "./LiveScan";
import { LiveGuidePortal, LiveGuideWindowButton, useLiveGuideWindow } from "./LiveGuideWindow";
import type { LiveCaptureGuideState, LiveGuideState } from "./live-guide";
import { LiveScanSession, type LiveScanSnapshot, startLiveCapture } from "./live-scan-session";

type ScannerImageStatus = {
  uid: string;
  filename: string;
  status: string;
};

type ScannerImageRecognitionReviewCell = Pick<ReviewCell, "imageUid" | "status">;

type ScannerImageRecognitionReviewInput = {
  images: ScannerImageStatus[];
  cells?: ScannerImageRecognitionReviewCell[];
};

type JobStatus = {
  uid: string;
  generation: number;
  status: string;
  /** How the images came in: chosen screenshots, or frames taken from a shared screen. */
  inputSource?: "upload" | "screen_share";
  progress: { completed: number; failed: number; total: number };
  images: ScannerImageStatus[];
  reviewMode?: "cells";
  reviewRuleVersion?: string;
  reviewError?: boolean;
  cells?: ReviewCell[];
  currentQuantities: Record<string, number>;
  application: JobApplication;
  completionSummary?: ItemCompletionSummary | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

// The first step of a screen share, which is not an upload.
const LIVE_STEP_LABEL = "화면 공유";

/** The image count in a job's step title: a screen-share job counts captures, an upload job screenshots. */
export function jobImageCountLabel(job: Pick<JobStatus, "inputSource" | "images">): string {
  return getScannerImageCountLabel(job.inputSource, job.images.length);
}

const LIVE_SCAN_START_ERROR = "화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.";

type JobApplication = { status: "pending" | "applied" | "discarded" | "expired"; appliedAt: string | null } | null;

function completionCountLabel(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}M`;
  if (count >= 10_000) return `${(count / 1_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}K`;
  return count.toLocaleString();
}

// The saved apply record, read from the job detail, so the completion view matches before and after a reload.
export type ItemCompletionSummary = {
  appliedCount: number;
  unappliedCellCount: number;
  // assetUid and resourceType are the catalog's image key and type, null when the catalog no longer has the resource.
  items: Array<{
    uid: string;
    assetUid: string | null;
    resourceType: ResourceTypeEnum | null;
    name: string | null;
    quantity: number;
  }>;
};

function CompletionResourceCard({ item }: { item: ItemCompletionSummary["items"][number] }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const name = item.name ?? "아이템 정보 없음";
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${name}, 반영 후 수량 ${item.quantity.toLocaleString()}`}
        onClick={() => setOpen((current) => !current)}
        className="relative block size-10 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        {item.assetUid && item.resourceType ? (
          <ResourceThumb itemUid={item.assetUid} resourceType={item.resourceType} name={name} size="md" />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-md bg-v2-inset px-1 text-center text-[8px] text-v2-fg-tertiary">
            이미지 없음
          </span>
        )}
        <span className="absolute -right-1 -bottom-1 rounded border-2 border-v2-surface bg-v2-fg px-1 text-xs font-medium text-v2-canvas tabular-nums">
          {completionCountLabel(item.quantity)}
        </span>
      </button>
      <Popover
        open={open}
        label={`${name} 반영 결과`}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        className="w-max max-w-72 p-3"
      >
        <p className="text-sm font-medium break-words text-v2-fg">{name}</p>
        <p className="mt-1 text-xs text-v2-fg-secondary tabular-nums">반영 후 수량 {item.quantity.toLocaleString()}</p>
      </Popover>
    </>
  );
}

type OcrUploadQuota = ScannerUploadQuota;

type ImageBoundingBox = { x: number; y: number; width: number; height: number };

const REVIEW_IMAGE_BUFFER_RATIO = 0.06;
const REVIEW_IMAGE_MIN_BUFFER_RATIO = 0.02;
const REVIEW_IMAGE_HOVER_CONTEXT_RATIO = 2.25;
const REVIEW_IMAGE_HOVER_MAX_SCALE = 3;
const REVIEW_IMAGE_HOVER_MAX_ITEM_SIZE = 176;
// A shared empty list. A new default array per render would re-run the review image effect on every render.
const NO_CONTENT_BOXES: ImageBoundingBox[] = [];

const TERMINAL_JOB_STATUSES = new Set(["failed", "cancelled", "expired"]);
export const RESOURCE_FILE_CONCURRENCY = 4;

export function groupScannerImagesByStatus<T extends { uid: string; status: string }>(
  images: T[],
  partialRecognitionReviewImageUids: ReadonlySet<string> = new Set(),
) {
  const needsReview = (image: T) => image.status !== "succeeded" || partialRecognitionReviewImageUids.has(image.uid);
  return {
    succeeded: images.filter((image) => !needsReview(image)),
    reviewRequired: images.filter(needsReview),
  };
}

export function getPartialRecognitionReviewImageUids(job: ScannerImageRecognitionReviewInput): Set<string> {
  const reviewRequiredImageUids = new Set<string>();
  const succeededImages = job.images.filter((image) => image.status === "succeeded");
  const cellsByImageUid = new Map<string, ScannerImageRecognitionReviewCell[]>();
  for (const cell of job.cells ?? []) {
    const imageCells = cellsByImageUid.get(cell.imageUid);
    if (imageCells) {
      imageCells.push(cell);
    } else {
      cellsByImageUid.set(cell.imageUid, [cell]);
    }
  }
  for (const image of succeededImages) {
    const imageCells = cellsByImageUid.get(image.uid) ?? [];
    if (imageCells.length === 0 || imageCells.some((cell) => cell.status !== "recognized")) {
      reviewRequiredImageUids.add(image.uid);
    }
  }
  return reviewRequiredImageUids;
}

export function shouldShowScannerResultActions(
  jobStatus: string | undefined,
  reviewMode: JobStatus["reviewMode"] | undefined,
  reviewError = false,
): boolean {
  return jobStatus === "review_ready" && reviewMode === "cells" && !reviewError;
}

/**
 * Whether a job's review was computed with another review rule than this page's. A job from a server without the
 * field predates the rule check and applies with its own rule, so it counts as another rule too.
 */
export function isScannerReviewRuleStale(job: Pick<JobStatus, "reviewRuleVersion">): boolean {
  return job.reviewRuleVersion !== OCR_INVENTORY_REVIEW_RULE_VERSION;
}

/** Whether an apply was refused because this page was built with another review rule than the server's. */
export function isScannerReviewRuleStaleError(error: unknown): boolean {
  return (
    error instanceof ScannerApiRequestError && error.status === 409 && error.code === OCR_REVIEW_RULE_VERSION_STALE_CODE
  );
}

export function shouldShowScannerCancelAction(jobStatus: string | undefined): boolean {
  return jobStatus === "review_ready";
}

export function getResourceJobTransition(job: JobStatus): { phase: ScannerPhase; error?: string | null } {
  if (job.reviewError) return { phase: "review" };
  if (job.status === "review_ready") {
    return { phase: job.application?.status === "applied" ? "applied" : "review" };
  }
  // A scan still taking frames (opened from its address) waits like a submitted job until it is stopped or expires.
  if (["capturing", "queued", "processing", "finalizing"].includes(job.status)) return { phase: "waiting" };
  if (job.status === "failed" && job.images.some((image) => image.status === "failed")) return { phase: "review" };
  if (TERMINAL_JOB_STATUSES.has(job.status)) return { phase: "idle" };
  return { phase: "idle", error: getScannerUnavailableResultMessage(job.inputSource) };
}

export function getResourceStepStates(phase: ScannerPhase, job: JobStatus | null): ScannerStepStates {
  if (!job) return ["active", "pending", "pending", "pending"];
  if (job.status === "expired") return ["failed", "pending", "pending", "pending"];
  if (job.status === "cancelled") return ["pending", "pending", "pending", "pending"];
  if (job.status === "failed") return ["done", "failed", "pending", "pending"];
  if (["capturing", "queued", "processing", "finalizing"].includes(job.status)) {
    return ["done", "active", "pending", "pending"];
  }
  if (job.reviewError) return ["done", "done", "failed", "pending"];
  if (job.application?.status === "applied") return ["done", "done", "done", "done"];
  if (phase === "applying") return ["done", "done", "done", "active"];
  return ["done", "done", "active", "pending"];
}

export type ResourceUploadSubmissionOptions = {
  hashFile?: typeof sha256FileInWorker;
  requestJson?: typeof requestScannerJson;
  uploadFile?: typeof uploadScannerFile;
  reportUploadFailure?: typeof reportScannerUploadFailure;
  onHashProgress?: (progress: number) => void;
  onUploadProgress?: (progress: number) => void;
  onQuota?: (quota: OcrUploadQuota) => void;
};

// Hashes, creates, uploads, and submits one item scanner job, and reports a failure with the stage it stopped at.
export async function submitResourceUploadSelection(
  files: File[],
  allowsTrainingDataUse: boolean,
  options: ResourceUploadSubmissionOptions = {},
): Promise<JobStatus & { quota: OcrUploadQuota }> {
  const hashFile = options.hashFile ?? sha256FileInWorker;
  const requestJson = options.requestJson ?? requestScannerJson;
  const uploadFile = options.uploadFile ?? uploadScannerFile;
  const reportUploadFailure = options.reportUploadFailure ?? reportScannerUploadFailure;
  let stage: ScannerUploadStage = "hashing";
  let jobUid: string | null = null;
  let uploadedFileCount = 0;
  // The size of the first file whose upload failed; the failure that rejects the upload step is that one.
  let failedFileBytes: number | undefined;
  let submitted: JobStatus & { quota: OcrUploadQuota };
  const failureContext = () => ({
    jobKind: "item_inventory_images_v1" as const,
    jobUid,
    files,
    contentTypes: files.map((file) => getScannerImageContentType(file) ?? (file.type || "unknown")),
    uploadedFileCount,
  });
  try {
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    const hashedBytesByFile = new Map<string, number>();
    const descriptors = await mapWithConcurrencyLimit(files, RESOURCE_FILE_CONCURRENCY, async (file) => {
      const contentType = getScannerImageContentType(file);
      if (!contentType) throw new ScannerInputError("PNG, JPEG, WebP 이미지만 첨부할 수 있어요.");
      const key = scannerFileKey(file);
      const sha256 = await hashFile(file, (processedBytes) => {
        const previous = hashedBytesByFile.get(key) ?? 0;
        hashedBytesByFile.set(key, Math.min(file.size, Math.max(previous, processedBytes)));
        const hashedBytes = Array.from(hashedBytesByFile.values()).reduce((sum, value) => sum + value, 0);
        options.onHashProgress?.(totalBytes === 0 ? 1 : Math.min(1, hashedBytes / totalBytes));
      });
      hashedBytesByFile.set(key, file.size);
      const hashedBytes = Array.from(hashedBytesByFile.values()).reduce((sum, value) => sum + value, 0);
      options.onHashProgress?.(totalBytes === 0 ? 1 : Math.min(1, hashedBytes / totalBytes));
      return { filename: file.name, contentType, byteSize: file.size, sha256 };
    });
    stage = "job_creation";
    const created = await requestJson<{
      jobUid: string;
      quota: OcrUploadQuota;
      images: Array<{ imageUid: string; filename: string; uploadUrl: string }>;
    }>("/api/ocr/jobs", {
      method: "POST",
      body: JSON.stringify({ images: descriptors, trainingConsent: allowsTrainingDataUse }),
    });
    jobUid = created.jobUid;
    options.onQuota?.(created.quota);
    stage = "file_upload";
    let uploadedBytes = 0;
    await mapWithConcurrencyLimit(created.images, RESOURCE_FILE_CONCURRENCY, async (upload, index) => {
      let previousUploadedBytes = 0;
      try {
        await uploadFile({
          url: upload.uploadUrl,
          file: files[index],
          contentType: descriptors[index].contentType,
          onProgress: (uploaded) => {
            const delta = Math.max(0, uploaded - previousUploadedBytes);
            previousUploadedBytes = Math.max(previousUploadedBytes, uploaded);
            uploadedBytes += delta;
            options.onUploadProgress?.(totalBytes === 0 ? 1 : Math.min(1, uploadedBytes / totalBytes));
          },
        });
      } catch (error) {
        failedFileBytes ??= files[index].size;
        throw error;
      }
      uploadedFileCount += 1;
    });
    stage = "submit";
    submitted = await requestJson<JobStatus & { quota: OcrUploadQuota }>(`/api/ocr/jobs/${created.jobUid}/submit`, {
      method: "POST",
    });
  } catch (error) {
    reportUploadFailure({ ...failureContext(), stage, error, failedFileBytes });
    throw error;
  }
  // The screen handles an expired job like any other submitted job; it is only reported here.
  reportScannerExpiredSubmitIfNeeded(submitted, failureContext(), reportUploadFailure);
  return submitted;
}

export default function ResourceScanner({ liveScanEnabled = false }: { liveScanEnabled?: boolean }) {
  const {
    imageUploadQuota: uploadQuota,
    setImageUploadQuota: setUploadQuota,
    openJobsPanel,
    setMobileActionBarHidden,
    stacked,
  } = useOutletContext<ScannerOutletContext>();
  const [files, setFiles] = useState<File[]>([]);
  const [hashProgress, setHashProgress] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [allowsTrainingDataUse, setAllowsTrainingDataUse] = useState(false);
  const [selectedImageUid, setSelectedImageUid] = useState<string | null>(null);
  const [highlightedSources, setHighlightedSources] = useState<string[]>([]);
  const [highlightedReviewPosition, setHighlightedReviewPosition] = useState<number | null>(null);
  const [cellEdits, setCellEdits] = useState<Record<string, CellEdit>>({});
  const [cellCandidateDetails, setCellCandidateDetails] = useState<Record<string, CandidateDetails>>({});
  const [isImageExpanded, setIsImageExpanded] = useState(false);
  const [uidPicks, setUidPicks] = useState<UidPicks>({});
  const [liveQuantityEdits, setLiveQuantityEdits] = useState<UidQuantityEdits>({});
  const [liveSnapshot, setLiveSnapshot] = useState<LiveScanSnapshot | null>(null);
  // The server refused an apply of this job because this page has another review rule.
  const [applyRuleStale, setApplyRuleStale] = useState(false);
  const liveSessionRef = useRef<LiveScanSession | null>(null);
  // Scans the page let go of (another job was opened) until their stop is answered, so leaving the page still stops
  // them.
  const stoppingSessionsRef = useRef(new Set<LiveScanSession>());
  // The guide window: what the capture reports while sharing, and whether the page shows the scan's result.
  const guideWindow = useLiveGuideWindow();
  const [captureGuide, setCaptureGuide] = useState<LiveCaptureGuideState | null>(null);
  const [liveResultShown, setLiveResultShown] = useState(false);
  const lastLiveProgressRef = useRef("");
  if (liveSnapshot) lastLiveProgressRef.current = formatLiveScanProgress(liveSnapshot);

  const handleJob = useCallback((next: JobStatus) => {
    const partialRecognitionReviewImageUids = getPartialRecognitionReviewImageUids(next);
    const firstReviewImage =
      next.images.find((image) => image.status === "succeeded" && !partialRecognitionReviewImageUids.has(image.uid)) ??
      next.images.find((image) => image.status === "succeeded") ??
      next.images[0];
    setSelectedImageUid(firstReviewImage?.uid ?? null);
    setHighlightedSources([]);
    setHighlightedReviewPosition(null);
    setIsImageExpanded(false);
    setCellEdits({});
    setCellCandidateDetails({});
    setUidPicks({});
    setLiveQuantityEdits({});
    setApplyRuleStale(false);
  }, []);

  const handleReset = useCallback(() => {
    setFiles([]);
    setSelectedImageUid(null);
    setHighlightedSources([]);
    setHighlightedReviewPosition(null);
    setCellEdits({});
    setCellCandidateDetails({});
    setIsImageExpanded(false);
    setAllowsTrainingDataUse(false);
    setUidPicks({});
    setLiveQuantityEdits({});
  }, []);

  const lifecycle = useScannerJob<JobStatus>({
    getTransition: getResourceJobTransition,
    onJob: handleJob,
    onReset: handleReset,
  });
  const {
    job,
    phase,
    setPhase,
    error,
    setError,
    isCancelling,
    selectedJobUid,
    setSearchParams,
    acceptJob,
    updateJob,
    resetForNewUpload,
    refreshJob,
    beginNewUpload,
    statusError,
    cancelResult,
  } = lifecycle;

  const selectedJobUidRef = useRef(selectedJobUid);
  selectedJobUidRef.current = selectedJobUid;
  // A navigation still loading (another job opened from the recent jobs) is the user's choice as much as an opened job.
  const navigation = useNavigation();
  const navigationPendingRef = useRef(false);
  navigationPendingRef.current = navigation.location !== undefined;

  const unknownCount = useMemo(() => (job?.cells ?? []).filter((cell) => cell.status !== "recognized").length, [job]);

  const selectedImage = useMemo(
    () => job?.images.find((image) => image.uid === selectedImageUid) ?? job?.images[0] ?? null,
    [job, selectedImageUid],
  );

  const selectedImageHasNoResult = selectedImage !== null && selectedImage.status !== "succeeded";

  const partialRecognitionReviewImageUids = useMemo(
    () => (job ? getPartialRecognitionReviewImageUids(job) : new Set<string>()),
    [job],
  );
  const imageGroups = useMemo(
    () => groupScannerImagesByStatus(job?.images ?? [], partialRecognitionReviewImageUids),
    [job?.images, partialRecognitionReviewImageUids],
  );

  const selectedResultImage = useMemo(() => getSelectedResultImage(job, selectedImageUid), [job, selectedImageUid]);

  const highlightedObservation =
    highlightedReviewPosition === null
      ? null
      : (job?.cells?.find(
          (cell) => cell.imageUid === selectedImageUid && cell.position === highlightedReviewPosition,
        ) ?? null);

  const selectionRequiredCountByImageUid = useMemo(
    () => buildCellReviewAttentionCounts(job?.cells, cellEdits),
    [cellEdits, job],
  );

  const isLiveJob = job?.inputSource === "screen_share";

  const cellReviewPreview = useMemo(
    () => (job ? buildCellReviewPreviewSummary(job.cells ?? [], cellEdits, job.currentQuantities, uidPicks) : null),
    [cellEdits, job, uidPicks],
  );
  // UIDs read with different quantities in the screenshots; listed (with any pick) until a cell edit settles them.
  const unresolvedScreenshotUids = useMemo(
    () =>
      job && !isLiveJob
        ? evaluateCellReview(job.cells ?? [], cellEdits, uidPicks, job.currentQuantities).undecided.unresolvedUids
        : [],
    [cellEdits, isLiveJob, job, uidPicks],
  );
  const reviewResources = useMemo(() => liveResultResources(job?.cells ?? []), [job]);
  const liveResult = useMemo(
    () =>
      job && isLiveJob
        ? evaluateLiveScanResult(job.cells ?? [], liveQuantityEdits, uidPicks, job.currentQuantities)
        : null,
    [isLiveJob, job, liveQuantityEdits, uidPicks],
  );

  const applicableChanged = liveResult
    ? liveResult.evaluation.changedEntries.length
    : (cellReviewPreview?.applicableChanged ?? 0);
  const hasChanges = applicableChanged > 0;
  // A result to review whose preview this page computes with another rule than the server's applies nothing: the page
  // asks for a reload instead.
  const reviewRuleStale =
    job !== null &&
    shouldShowScannerResultActions(job.status, job.reviewMode, job.reviewError) &&
    (applyRuleStale || isScannerReviewRuleStale(job));

  function pickUidQuantity(itemUid: string, quantity: number | null) {
    setUidPicks((current) => {
      const next = { ...current };
      if (quantity === null) delete next[itemUid];
      else next[itemUid] = quantity;
      return next;
    });
  }

  const isUploadLocked = phase === "uploading" || phase === "applying";
  const isFileSelectionDisabled = isUploadLocked || uploadQuota?.remaining === 0;

  function setReviewPositionHighlight(position: number, highlighted: boolean) {
    setHighlightedReviewPosition((current) => (highlighted ? position : current === position ? null : current));
  }

  function addFiles(candidates: File[]) {
    if (isFileSelectionDisabled || candidates.length === 0) return;
    const nextFiles = mergeScannerFiles(files, candidates);
    const validation = validateScannerFiles(nextFiles, ITEM_SCANNER_ACCEPT_SPEC);
    if (validation.error) {
      setError(validation.error);
      return;
    }
    if (uploadQuota && nextFiles.length > uploadQuota.remaining) {
      setError(`현재 업로드할 수 있는 스크린샷은 ${uploadQuota.remaining}장이에요.`);
      return;
    }
    setFiles(nextFiles);
    setError(null);
  }

  async function startRecognition() {
    if (files.length === 0) return;
    beginNewUpload();
    setError(null);
    setPhase("uploading");
    setHashProgress(0);
    setUploadProgress(0);
    try {
      const submitted = await submitResourceUploadSelection(files, allowsTrainingDataUse, {
        onHashProgress: setHashProgress,
        onUploadProgress: setUploadProgress,
        onQuota: setUploadQuota,
      });
      setUploadQuota(submitted.quota);
      setSearchParams({ job: submitted.uid }, { replace: true });
      acceptJob({
        ...submitted,
        currentQuantities: {},
        application: null,
      });
      setFiles([]);
      setAllowsTrainingDataUse(false);
      notifyScannerJobsChanged();
    } catch (startError) {
      if (startError instanceof ScannerApiRequestError && startError.quota) setUploadQuota(startError.quota);
      setError(toScannerErrorMessage(startError));
      setPhase("idle");
    }
  }

  async function applyResult() {
    if (!job || reviewRuleStale) return;
    if (job.reviewError || job.reviewMode !== "cells") {
      setError(getScannerUnavailableResultMessage(job.inputSource));
      setPhase("review");
      return;
    }
    setError(null);
    setPhase("applying");
    try {
      const cells = liveResult ? liveResult.patches : buildCellApplyPayload(job.cells ?? [], cellEdits, uidPicks);
      const response = await requestScannerJson<{
        application: NonNullable<JobApplication>;
      }>(`/api/ocr/jobs/${job.uid}/apply`, {
        method: "POST",
        // The rule this page's preview was computed with; the server rejects a different one.
        body: JSON.stringify({
          resultGeneration: job.generation,
          reviewRuleVersion: OCR_INVENTORY_REVIEW_RULE_VERSION,
          cells,
        }),
      });
      // The summary is read again with the job detail below; until then the completion view shows it is loading.
      updateJob((currentJob) =>
        currentJob ? { ...currentJob, application: response.application, completionSummary: undefined } : null,
      );
      setCellEdits({});
      setCellCandidateDetails({});
      setUidPicks({});
      setLiveQuantityEdits({});
      setSelectedImageUid(null);
      setHighlightedSources([]);
      setHighlightedReviewPosition(null);
      setIsImageExpanded(false);
      setPhase("applied");
      notifyScannerJobsChanged();
      // A failed re-read leaves no summary to wait for: the completion view then shows its error with a new upload.
      if ((await refreshJob()) === "failed") {
        updateJob((currentJob) => (currentJob ? { ...currentJob, completionSummary: null } : null));
      }
    } catch (applyError) {
      if (isScannerReviewRuleStaleError(applyError)) {
        setApplyRuleStale(true);
      } else {
        setError(toScannerErrorMessage(applyError));
      }
      setPhase("review");
    }
  }

  // The screen picker has to open from the click itself, so the capture starts before the scan is created; frames
  // picked meanwhile wait in the session until the scan exists. The session ends the capture whenever the scan stops
  // taking frames, and any end of the capture stops the scan.
  async function startLiveScan() {
    if (liveSessionRef.current) return;
    beginNewUpload();
    setError(null);
    setCaptureGuide(null);
    setLiveResultShown(false);
    // A scan the page let go of (another job was opened) still stops; its later states are not shown.
    const session: LiveScanSession = new LiveScanSession((snapshot) => {
      if (liveSessionRef.current === session) setLiveSnapshot(snapshot);
    }, setUploadQuota);
    let capture: { stop: () => void };
    try {
      capture = await startLiveCapture({
        onFrame: (frame) => session.offer(frame),
        onFrameError: () => session.frameFailed(),
        onGuide: setCaptureGuide,
        onEnded: () => void session.stop(),
      });
    } catch (captureError) {
      // Closing the browser's screen picker is not an error.
      if (!(captureError instanceof DOMException && captureError.name === "NotAllowedError")) {
        setError(LIVE_SCAN_START_ERROR);
      }
      return;
    }
    session.attachCapture(capture);
    liveSessionRef.current = session;
    setLiveSnapshot(session.current);
    // The guide window opens with the scan while the start click still counts as the user's activation (opening it
    // before the screen picker would take the focus the picker needs). Without it, "안내 창 보기" opens the window.
    void guideWindow.open().catch(() => undefined);
    await session.begin();
  }

  function stopLiveScan() {
    void liveSessionRef.current?.stop();
  }

  const liveState = liveSnapshot?.state;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scan's end is handled once, when its state settles.
  useEffect(() => {
    const session = liveSessionRef.current;
    if (!session || !liveSnapshot) return;
    if (liveState === "failed") {
      liveSessionRef.current = null;
      setLiveSnapshot(null);
      setError(liveSnapshot.error ?? LIVE_SCAN_START_ERROR);
      // The guide window has nothing to show for a scan that ended without a result.
      guideWindow.close();
      return;
    }
    if (liveState !== "done" || !liveSnapshot.jobUid) return;
    const jobUid = liveSnapshot.jobUid;
    const openedJobUid = selectedJobUid;
    liveSessionRef.current = null;
    // A scan stopped before any frame was sent has nothing to review; the upload step comes back, with the reason when
    // the capture itself failed.
    if (liveSnapshot.jobStatus === "cancelled") {
      setLiveSnapshot(null);
      if (liveSnapshot.error) setError(liveSnapshot.error);
      guideWindow.close();
      return;
    }
    void requestScannerJson<JobStatus>(`/api/ocr/jobs/${encodeURIComponent(jobUid)}`)
      .then((next) => {
        notifyScannerJobsChanged();
        // A job the user opened while the scan ended stays; the scan's result waits in the recent jobs.
        if (selectedJobUidRef.current !== openedJobUid || navigationPendingRef.current) {
          guideWindow.close();
          return;
        }
        setSearchParams({ job: jobUid }, { replace: true });
        acceptJob(next);
        // The guide window says the scan is done only for a result to review; a failed scan's window closes, as a
        // cancelled one's does.
        if (next.status === "failed") {
          guideWindow.close();
        } else {
          setLiveResultShown(true);
        }
      })
      .catch((loadError) => {
        setError(toScannerErrorMessage(loadError));
        guideWindow.close();
      })
      .finally(() => setLiveSnapshot(null));
  }, [liveState]);

  // Leaving the page stops a scan that is still taking frames, so the frames already sent are still recognized and
  // the result waits in the recent jobs.
  useEffect(() => {
    const onPageHide = () => {
      // A stop still on its way may not finish before the page is gone; the server's stop is idempotent.
      for (const session of [liveSessionRef.current, ...stoppingSessionsRef.current]) {
        const jobUid = session?.current.jobUid;
        const state = session?.current.state;
        if ((state === "capturing" || state === "stopping") && jobUid) {
          navigator.sendBeacon(`/api/ocr/jobs/${encodeURIComponent(jobUid)}/stop`);
        }
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      const session = liveSessionRef.current;
      if (session) void session.stop().finally(() => session.dispose());
    };
  }, []);

  // Opening another job (from the recent jobs) leaves the scan as leaving the page does: it is stopped, and its result
  // waits in the recent jobs.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the opened job lets the scan go.
  useEffect(() => {
    const session = liveSessionRef.current;
    if (!session || !selectedJobUid || selectedJobUid === session.current.jobUid) return;
    liveSessionRef.current = null;
    stoppingSessionsRef.current.add(session);
    setLiveSnapshot(null);
    setCaptureGuide(null);
    guideWindow.close();
    void session
      .stop()
      .finally(() => {
        stoppingSessionsRef.current.delete(session);
        session.dispose();
      })
      .then(() => notifyScannerJobsChanged());
  }, [selectedJobUid]);

  function selectFirstFailedImage(current: JobStatus) {
    const failedImage = current.images.find((image) => image.status !== "succeeded");
    if (failedImage) setSelectedImageUid(failedImage.uid);
  }

  const hidesMobileActionBar = (!job && files.length > 0) || phase === "review" || phase === "applying";
  useEffect(() => {
    setMobileActionBarHidden(hidesMobileActionBar);
    return () => setMobileActionBarHidden(false);
  }, [hidesMobileActionBar, setMobileActionBarHidden]);

  const stepStates = getResourceStepStates(phase, job);
  // A screen-share job was not uploaded: its first step and its new-scan button say so.
  const isScreenShareJob = job?.inputSource === "screen_share";
  const firstStepLabel = isScreenShareJob ? LIVE_STEP_LABEL : undefined;
  const newScanLabel = isScreenShareJob ? scannerMessages.item.newScanAction : scannerMessages.item.uploadAction;
  const failedImageCount = job?.images.filter((image) => image.status !== "succeeded").length ?? 0;
  const isTerminal = job ? TERMINAL_JOB_STATUSES.has(job.status) : false;
  const isApplied = job?.application?.status === "applied";
  const uploadPercent = Math.round((hashProgress < 1 ? hashProgress : uploadProgress) * 100);
  const selectedBytes = formatScannerBytes(files.reduce((sum, file) => sum + file.size, 0));
  const isUploadQuotaExhausted = uploadQuota?.remaining === 0;
  const uploadActionDisabled =
    files.length === 0 || isUploadLocked || !uploadQuota || files.length > uploadQuota.remaining;
  const isReviewActionVisible =
    job !== null && (phase === "review" || phase === "applying") && shouldShowScannerCancelAction(job.status);
  // Only the upload bar is fixed on stacked layouts; review actions stay sticky at the end of the step.
  const hasFixedBar = stacked && !job && files.length > 0;

  // The stacked "최근 작업" button shows only while the mobile action bar is hidden (files selected, review, applying).
  const recentJobsButton =
    stacked && hidesMobileActionBar ? (
      <Button variant="secondary" onClick={openJobsPanel}>
        최근 작업
      </Button>
    ) : null;
  const headerAction =
    job && !isTerminal && !isApplied && phase !== "applying" ? (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => resetForNewUpload()}>
          <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
          {newScanLabel}
        </Button>
        {recentJobsButton}
      </div>
    ) : (
      recentJobsButton
    );

  const liveReviewBody =
    job && !job.reviewError && isLiveJob ? (
      <section className="flex min-w-0 flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
        <LiveScanResultList
          cells={job.cells ?? []}
          currentQuantities={job.currentQuantities}
          quantityEdits={liveQuantityEdits}
          picks={uidPicks}
          disabled={phase === "applying"}
          onEditQuantity={(itemUid, value) => setLiveQuantityEdits((current) => ({ ...current, [itemUid]: value }))}
          onPick={pickUidQuantity}
        />
      </section>
    ) : null;

  const reviewBody = isLiveJob ? liveReviewBody : job && !job.reviewError ? (
      <div className="flex flex-col gap-v2-block-gap lg:grid lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
        {selectedImage ? (
          <section className="flex min-w-0 flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p lg:sticky lg:top-[calc(var(--v2-toolbar-sticky-height,0px)+1rem)]">
            <div className="flex min-w-0 items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-semibold text-v2-fg">
                {job.images.findIndex((image) => image.uid === selectedImage.uid) + 1} / {job.images.length} ·{" "}
                {selectedImage.filename}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                {selectionRequiredCountByImageUid[selectedImage.uid] ? (
                  <p className="text-xs text-v2-warning tabular-nums">
                    확인 필요 {selectionRequiredCountByImageUid[selectedImage.uid]}칸
                  </p>
                ) : null}
                <IconButton
                  icon={ArrowsPointingOutIcon}
                  label={`${selectedImage.filename} 크게 보기`}
                  onClick={() => setIsImageExpanded(true)}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsImageExpanded(true)}
              aria-label={`${selectedImage.filename} 크게 보기`}
              className={cn("relative block w-full cursor-pointer overflow-hidden rounded-md bg-v2-inset", v2FocusRing)}
            >
              <ReviewSourceImage
                key={selectedImage.uid}
                src={`/api/ocr/jobs/${encodeURIComponent(job.uid)}/images/${encodeURIComponent(selectedImage.uid)}`}
                alt={`${selectedImage.filename} 원본`}
                imageWidth={selectedResultImage?.width}
                imageHeight={selectedResultImage?.height}
                contentBoxes={selectedResultImage?.boxes}
                highlightedBox={highlightedObservation?.bbox ?? undefined}
              />
            </button>
            <div className="flex flex-col gap-v2-block-gap">
              {imageGroups.reviewRequired.length > 0 ? (
                <ScannerImageGroup
                  jobUid={job.uid}
                  images={imageGroups.reviewRequired}
                  label={`검토 필요 ${imageGroups.reviewRequired.length}장`}
                  selectedImageUid={selectedImage.uid}
                  highlightedSources={highlightedSources}
                  selectionRequiredCountByImageUid={selectionRequiredCountByImageUid}
                  allImages={job.images}
                  onSelect={(image) => {
                    setHighlightedSources([]);
                    setHighlightedReviewPosition(null);
                    setSelectedImageUid(image.uid);
                  }}
                />
              ) : null}
              {imageGroups.succeeded.length > 0 ? (
                <ScannerImageGroup
                  jobUid={job.uid}
                  images={imageGroups.succeeded}
                  label={`인식 성공 ${imageGroups.succeeded.length}장`}
                  selectedImageUid={selectedImage.uid}
                  highlightedSources={highlightedSources}
                  selectionRequiredCountByImageUid={selectionRequiredCountByImageUid}
                  allImages={job.images}
                  onSelect={(image) => {
                    setHighlightedSources([]);
                    setHighlightedReviewPosition(null);
                    setSelectedImageUid(image.uid);
                  }}
                />
              ) : null}
            </div>
          </section>
        ) : null}
        <section className="flex min-w-0 flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p">
          {/* The undecided UIDs belong to the whole job, so they are listed whichever screenshot is selected. */}
          <UnresolvedUidPicker
            unresolved={unresolvedScreenshotUids}
            resources={reviewResources}
            picks={uidPicks}
            disabled={phase === "applying"}
            onPick={pickUidQuantity}
          />
          {/* A screenshot that was not recognized keeps the source and the screenshot strip, so another one can be
              chosen; only the cell area says that it has no result. */}
          {selectedImageHasNoResult ? (
            <StatusNotice tone="danger">
              이 스크린샷은 인식하지 못했어요. 이 스크린샷의 아이템은 반영되지 않아요.
            </StatusNotice>
          ) : (
            <CellReviewPanel
              jobUid={job.uid}
              stacked={stacked}
              selectedImageUid={selectedImage?.uid ?? null}
              cells={job.cells ?? []}
              edits={cellEdits}
              candidateDetails={cellCandidateDetails}
              disabled={phase === "applying"}
              onHighlightChange={setReviewPositionHighlight}
              onLoadCandidates={(cell, details) => {
                setCellCandidateDetails((current) => ({ ...current, [cellAddressKey(cell)]: details }));
                updateJob((currentJob) =>
                  currentJob
                    ? {
                        ...currentJob,
                        currentQuantities: mergeCellCandidateQuantities(currentJob.currentQuantities, details),
                      }
                    : null,
                );
              }}
              onEdit={(cell, edit) =>
                setCellEdits((current) => ({
                  ...current,
                  [cellAddressKey(cell)]: { ...current[cellAddressKey(cell)], ...edit },
                }))
              }
            />
          )}
        </section>
      </div>
    ) : null;

  const reviewStep = job ? (
    <>
      <ScannerStepHeader states={stepStates} firstStepLabel={firstStepLabel} action={headerAction}>
        <ScannerStepTitle title="인식 결과" />
        {reviewRuleStale ? (
          <StatusNotice
            tone="warning"
            action={
              <Button variant="text" onClick={() => window.location.reload()}>
                <ArrowPathIcon className="size-4" aria-hidden="true" />
                새로고침
              </Button>
            }
          >
            {SCANNER_REVIEW_RULE_STALE_MESSAGE}
          </StatusNotice>
        ) : error ? (
          <StatusNotice tone="danger">{error}</StatusNotice>
        ) : job.reviewError ? (
          <StatusNotice tone="danger">{getScannerUnavailableResultMessage(job?.inputSource)}</StatusNotice>
        ) : isLiveJob ? null : failedImageCount > 0 ? (
          <StatusNotice
            tone="danger"
            action={
              <Button variant="text" onClick={() => selectFirstFailedImage(job)}>
                보기
              </Button>
            }
          >
            스크린샷 {failedImageCount}장 인식 실패
          </StatusNotice>
        ) : unknownCount > 0 ? (
          <StatusNotice tone="warning">확인이 필요한 칸을 선택해 주세요.</StatusNotice>
        ) : null}
      </ScannerStepHeader>
      {reviewBody}
    </>
  ) : null;

  const reviewActionBar =
    isReviewActionVisible && job ? (
      <PageActionBar
        placement="sticky"
        expandActions
        summary={phase === "applying" ? "반영 중이에요" : isCancelling ? "삭제 중이에요" : null}
      >
        <Button variant="danger-subtle" disabled={phase === "applying" || isCancelling} onClick={cancelResult}>
          결과 삭제
        </Button>
        {shouldShowScannerResultActions(job.status, job.reviewMode, job.reviewError) ? (
          <Button
            variant="primary"
            aria-label={`${applicableChanged}개 반영`}
            disabled={phase === "applying" || isCancelling || !hasChanges || reviewRuleStale}
            onClick={applyResult}
          >
            반영
          </Button>
        ) : null}
      </PageActionBar>
    ) : null;

  const completionState = getScannerCompletionState(job?.completionSummary);
  const completionStep =
    job && isApplied ? (
      <>
        <ScannerStepHeader states={stepStates} firstStepLabel={firstStepLabel} action={headerAction}>
          <ScannerStepTitle title="반영했어요" meta={formatScannerQuotaAvailability(job.updatedAt)} />
        </ScannerStepHeader>
        {completionState.kind === "summary" ? (
          <ScannerCompletionSummary
            title="반영 결과"
            meta=""
            summary={`반영 ${completionState.summary.appliedCount}개${completionState.summary.unappliedCellCount > 0 ? ` · 반영하지 않은 칸 ${completionState.summary.unappliedCellCount}개` : ""}`}
            actions={
              <>
                <Button variant="primary" className="w-full sm:w-auto" onClick={() => resetForNewUpload()}>
                  <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
                  {newScanLabel}
                </Button>
                <Link
                  to="/utils/resources/inventory"
                  className={v2ButtonClassName({ variant: "secondary", className: "w-full sm:w-auto" })}
                >
                  보유 아이템 보기
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </Link>
              </>
            }
          >
            <div className="flex flex-col gap-v2-group-gap">
              <p className="text-sm font-semibold text-v2-fg">반영한 아이템</p>
              <ul className="flex flex-wrap gap-2">
                {completionState.summary.items.map((item) => (
                  <li key={item.uid} className="w-12 shrink-0">
                    <CompletionResourceCard item={item} />
                  </li>
                ))}
              </ul>
            </div>
          </ScannerCompletionSummary>
        ) : completionState.kind === "loading" ? (
          <ScannerEndBlock
            action={
              <Button variant="primary" onClick={() => resetForNewUpload()}>
                <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
                {newScanLabel}
              </Button>
            }
          >
            <p role="status" className="text-sm text-v2-fg-tertiary">
              반영 기록을 불러오고 있어요
            </p>
          </ScannerEndBlock>
        ) : (
          // Without a summary there are no counts to show, but a new upload stays one step away.
          <ScannerEndBlock
            action={
              <Button variant="primary" onClick={() => resetForNewUpload()}>
                <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
                {newScanLabel}
              </Button>
            }
          >
            <StatusNotice tone="danger">{completionState.message}</StatusNotice>
          </ScannerEndBlock>
        )}
      </>
    ) : null;

  // A screen share shows no per-frame failures: no failure notice (owner's decision, 2026-12-05); progress only while it
  // is recognized, and a failed one says the job failed without the per-frame list (Coordinator decisions L10, L11).
  const showsFailures = job?.inputSource !== "screen_share";
  const endStep =
    job && isTerminal ? (
      <>
        <ScannerStepHeader states={stepStates} firstStepLabel={firstStepLabel}>
          <ScannerStepTitle
            title={getScannerTerminalJobTitle(job.status, "item_inventory_images_v1", job.inputSource)}
            meta={`${jobImageCountLabel(job)} · ${formatScannerRelativeTime(job.createdAt)}`}
          />
        </ScannerStepHeader>
        {showsFailures && job.images.length > 0 && job.status === "failed" ? (
          <ScannerFileStatusList items={toFileStatusItems(job)} />
        ) : null}
        <ScannerEndBlock
          action={
            <Button variant="primary" onClick={() => resetForNewUpload()}>
              <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
              {newScanLabel}
            </Button>
          }
        >
          {getScannerTerminalJobDescription(job.status, "item_inventory_images_v1", job.images, job.inputSource)}
        </ScannerEndBlock>
      </>
    ) : null;

  const waitingStep =
    job && phase === "waiting" ? (
      <>
        <ScannerStepHeader states={stepStates} firstStepLabel={firstStepLabel} action={headerAction}>
          {job.status === "queued" ? (
            <ScannerStepTitle title="인식 대기 중" meta={jobImageCountLabel(job)} />
          ) : (
            <>
              <ScannerStepTitle
                title="아이템 인식 중"
                meta={`처리 ${processedCountOf(job)}/${job.progress.total}${showsFailures && job.progress.failed > 0 ? ` · 실패 ${job.progress.failed}` : ""}`}
              />
              <ProgressBar value={processedCountOf(job)} max={job.progress.total} label="인식 진행률" />
            </>
          )}
          <p className="text-sm text-v2-fg-secondary">
            {job.status === "queued"
              ? "페이지를 닫아도 차례가 오면 인식을 시작해요."
              : "페이지를 닫아도 인식은 계속돼요."}
          </p>
          {showsFailures && job.progress.failed > 0 ? (
            <ScannerFailureNotice>
              스크린샷 {job.progress.failed}장을 인식하지 못했어요. 나머지 스크린샷은 계속 인식해요.
            </ScannerFailureNotice>
          ) : null}
        </ScannerStepHeader>
        {showsFailures ? <ScannerFileStatusList items={toFileStatusItems(job)} /> : null}
      </>
    ) : null;

  const uploadBody = (
    <ScannerUploadSection
      inputId="resource-scanner-files"
      inputLabel="스크린샷 파일 선택"
      accept={OCR_ALLOWED_CONTENT_TYPES.join(",")}
      multiple
      selectionDisabled={isFileSelectionDisabled}
      onFiles={addFiles}
      targetGuide={<ScannerUploadTargetGuide target="item" />}
      targetPath="[메뉴] > [아이템]"
      helpText="붙여넣기(Ctrl+V)도 지원해요"
      descriptionLines={["1회 최대 이미지 30장 · PNG, JPG, WEBP"]}
      consentChecked={allowsTrainingDataUse}
      consentDisabled={isUploadLocked}
      onConsentChange={setAllowsTrainingDataUse}
      actionDisabled={uploadActionDisabled}
      actionLabel="인식 시작"
      onAction={startRecognition}
      stacked={stacked}
      hasFiles={files.length > 0}
    >
      <ScannerFileList
        files={files}
        disabled={isUploadLocked}
        onRemove={(index) => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
        onClear={() => setFiles([])}
      />
    </ScannerUploadSection>
  );

  const liveStep = liveSnapshot ? (
    <>
      <ScannerStepHeader
        states={["done", "active", "pending", "pending"]}
        firstStepLabel={LIVE_STEP_LABEL}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <LiveGuideWindowButton onOpen={() => void guideWindow.open().catch(() => undefined)} />
            <LiveScanStopButton
              disabled={liveSnapshot.state !== "capturing" && liveSnapshot.state !== "starting"}
              onStop={stopLiveScan}
            />
          </div>
        }
      >
        <ScannerStepTitle
          title={liveSnapshot.state === "capturing" || liveSnapshot.state === "starting" ? "화면 공유 중" : "아이템 인식 중"}
          meta={formatLiveScanProgress(liveSnapshot)}
        />
        {liveSnapshot.limitMessage ? <StatusNotice tone="warning">{liveSnapshot.limitMessage}</StatusNotice> : null}
      </ScannerStepHeader>
      <LiveScanProgressList snapshot={liveSnapshot} />
    </>
  ) : null;

  // One body per job state. Each step below renders only when it is the body.
  const stepBody = getScannerStepBody({
    hasSelectedJob: selectedJobUid !== null,
    hasJob: job !== null,
    phase,
    isApplied,
    isTerminal,
    reviewBody: job ? "review" : null,
  });
  const showsUploadBar = stacked && !job && files.length > 0 && !selectedJobUid;
  const uploadStep = !selectedJobUid ? (
    <>
      <ScannerStepHeader states={stepStates} firstStepLabel={firstStepLabel} action={headerAction}>
        {phase === "uploading" ? (
          <>
            <ScannerStepTitle title="파일 업로드 중" />
            <ProgressBar
              value={hashProgress < 1 ? hashProgress : uploadProgress}
              max={1}
              label={hashProgress < 1 ? "파일 확인 진행률" : "업로드 진행률"}
            />
            <p className="text-sm text-v2-fg-secondary tabular-nums">
              {hashProgress < 1 ? `파일 확인 ${uploadPercent}%` : `업로드 ${uploadPercent}%`}
            </p>
          </>
        ) : isUploadQuotaExhausted && uploadQuota ? (
          <ScannerStepTitle
            title="최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요"
            meta={
              uploadQuota.nextAvailableAt
                ? `${formatScannerQuotaAvailability(uploadQuota.nextAvailableAt)}부터 이미지를 다시 사용할 수 있어요`
                : undefined
            }
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ScannerStepTitle title="스크린샷을 선택해 주세요" />
            {liveScanEnabled ? (
              <LiveScanEntry
                disabled={isFileSelectionDisabled || files.length > 0}
                onStart={() => void startLiveScan()}
              />
            ) : null}
          </div>
        )}
      </ScannerStepHeader>
      {uploadBody}
      {showsUploadBar ? (
        <PageActionBar placement="fixed" summary={`스크린샷 ${files.length}장 · ${selectedBytes}`}>
          <Button variant="primary" disabled={uploadActionDisabled} onClick={startRecognition}>
            인식 시작
          </Button>
        </PageActionBar>
      ) : null}
    </>
  ) : null;

  return (
    <div
      className={cn(
        "flex flex-col gap-v2-block-gap",
        hasFixedBar ? "pb-[calc(var(--mobile-nav-height)+6.25rem)]" : "pb-v2-block-p",
      )}
    >
      {error && phase !== "review" && phase !== "applying" ? <StatusNotice tone="danger">{error}</StatusNotice> : null}
      {statusError ? (
        <ScannerJobStatusNotice
          title={getScannerJobStatusView(statusError.kind).title}
          action={getScannerJobStatusView(statusError.kind).action}
          onRetry={() => void refreshJob()}
          onStartNew={() => resetForNewUpload(false)}
          startNewLabel={scannerMessages.item.newScanAction}
        />
      ) : null}
      {selectedJobUid && !job && !statusError ? <ScannerJobSkeleton /> : null}
      {stepBody === "upload" ? (liveStep ?? uploadStep) : null}
      {stepBody === "waiting" ? waitingStep : null}
      {stepBody === "review" ? reviewStep : null}
      {stepBody === "completion" ? completionStep : null}
      {stepBody === "terminal" ? endStep : null}
      {stepBody === "review" ? reviewActionBar : null}
      <LiveGuidePortal
        pipWindow={guideWindow.pipWindow}
        state={liveGuideState(liveSnapshot, captureGuide, liveResultShown)}
        progress={lastLiveProgressRef.current}
      />
      {job && selectedImage ? (
        <ScannerImageDialog
          open={isImageExpanded}
          src={`/api/ocr/jobs/${encodeURIComponent(job.uid)}/images/${encodeURIComponent(selectedImage.uid)}`}
          title={selectedImage.filename}
          alt={`${selectedImage.filename} 원본`}
          onClose={() => setIsImageExpanded(false)}
        />
      ) : null}
    </div>
  );
}

// What the guide window shows: the capture's guide while frames are taken (waiting until its first frame), finishing
// from the stop until the result is ready, and done once the page shows the result.
function liveGuideState(
  snapshot: LiveScanSnapshot | null,
  captureGuide: LiveCaptureGuideState | null,
  resultShown: boolean,
): LiveGuideState {
  if (resultShown) return "done";
  if (snapshot && (snapshot.state === "starting" || snapshot.state === "capturing")) return captureGuide ?? "waiting";
  return "finishing";
}

function processedCountOf(job: JobStatus): number {
  return job.progress.completed + job.progress.failed;
}

function toFileStatusItems(job: JobStatus): ScannerFileStatusItem[] {
  return job.images.map((image) => ({
    key: image.uid,
    name: image.filename,
    status:
      image.status === "succeeded"
        ? "done"
        : image.status === "failed"
          ? "failed"
          : image.status === "queued"
            ? "queued"
            : "processing",
  }));
}

function getSelectedResultImage(
  job: JobStatus | null,
  selectedImageUid: string | null,
): { width?: number; height?: number; boxes: ImageBoundingBox[] } | null {
  const selectedCells = (job?.cells ?? []).filter((cell) => !selectedImageUid || cell.imageUid === selectedImageUid);
  const firstCell = selectedCells[0];
  return firstCell
    ? {
        width: firstCell.width ?? undefined,
        height: firstCell.height ?? undefined,
        boxes: selectedCells.flatMap((cell) =>
          cell.bbox && cell.bbox.width > 0 && cell.bbox.height > 0 ? [cell.bbox] : [],
        ),
      }
    : null;
}

function ReviewSourceImage({
  src,
  alt,
  imageWidth,
  imageHeight,
  contentBoxes = NO_CONTENT_BOXES,
  highlightedBox,
}: {
  src: string;
  alt: string;
  imageWidth?: number;
  imageHeight?: number;
  contentBoxes?: ImageBoundingBox[];
  highlightedBox?: ImageBoundingBox;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [imageError, setImageError] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [renderedImage, setRenderedImage] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const sourceWidth = imageWidth ?? naturalSize?.width;
  const sourceHeight = imageHeight ?? naturalSize?.height;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !sourceWidth || !sourceHeight) {
      setRenderedImage(null);
      return;
    }

    const updateRenderedImage = () => {
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const contentBounds = getReviewImageContentBounds(contentBoxes, sourceWidth, sourceHeight);
      const baseScale = Math.min(containerWidth / contentBounds.width, containerHeight / contentBounds.height);
      const scale = highlightedBox
        ? getReviewImageHoverScale({
            baseScale,
            box: highlightedBox,
            containerWidth,
            containerHeight,
          })
        : baseScale;
      const focusBox = highlightedBox ?? contentBounds;
      const width = sourceWidth * scale;
      const height = sourceHeight * scale;
      setRenderedImage({
        left: clampReviewImageOffset(
          containerWidth / 2 - (focusBox.x + focusBox.width / 2) * scale,
          width,
          containerWidth,
        ),
        top: clampReviewImageOffset(
          containerHeight / 2 - (focusBox.y + focusBox.height / 2) * scale,
          height,
          containerHeight,
        ),
        width,
        height,
      });
    };

    updateRenderedImage();
    const observer = new ResizeObserver(updateRenderedImage);
    observer.observe(container);
    return () => observer.disconnect();
  }, [contentBoxes, highlightedBox, sourceHeight, sourceWidth]);

  const highlightStyle =
    renderedImage && highlightedBox && sourceWidth && sourceHeight
      ? {
          left: renderedImage.left + (highlightedBox.x / sourceWidth) * renderedImage.width,
          top: renderedImage.top + (highlightedBox.y / sourceHeight) * renderedImage.height,
          width: (highlightedBox.width / sourceWidth) * renderedImage.width,
          height: (highlightedBox.height / sourceHeight) * renderedImage.height,
        }
      : null;

  return (
    <span
      ref={containerRef}
      className="relative flex aspect-video max-h-[calc(100vh-10rem)] items-center justify-center overflow-hidden"
    >
      {imageError ? (
        <span className="px-4 text-center text-sm text-v2-fg-secondary">스크린샷을 표시할 수 없어요.</span>
      ) : (
        <img
          src={src}
          alt={alt}
          className={cn(renderedImage ? "pointer-events-none absolute max-w-none" : "size-full object-contain")}
          style={renderedImage ?? undefined}
          onLoad={(event) => {
            const image = event.currentTarget;
            setNaturalSize({ width: image.naturalWidth, height: image.naturalHeight });
          }}
          onError={() => setImageError(true)}
        />
      )}
      {highlightStyle ? (
        <span
          aria-hidden="true"
          data-review-highlight=""
          className="pointer-events-none absolute rounded-md border-2 border-v2-focus bg-v2-highlight shadow-v2-marker"
          style={highlightStyle}
        />
      ) : null}
    </span>
  );
}

function getReviewImageContentBounds(
  boxes: ImageBoundingBox[],
  imageWidth: number,
  imageHeight: number,
): ImageBoundingBox {
  const validBoxes = boxes.flatMap((box) => {
    const left = Math.max(0, Math.min(imageWidth, box.x));
    const top = Math.max(0, Math.min(imageHeight, box.y));
    const right = Math.max(left, Math.min(imageWidth, box.x + box.width));
    const bottom = Math.max(top, Math.min(imageHeight, box.y + box.height));
    return right > left && bottom > top ? [{ x: left, y: top, width: right - left, height: bottom - top }] : [];
  });
  if (validBoxes.length === 0) return { x: 0, y: 0, width: imageWidth, height: imageHeight };

  const left = Math.min(...validBoxes.map((box) => box.x));
  const top = Math.min(...validBoxes.map((box) => box.y));
  const right = Math.max(...validBoxes.map((box) => box.x + box.width));
  const bottom = Math.max(...validBoxes.map((box) => box.y + box.height));
  const width = right - left;
  const height = bottom - top;
  const horizontalBuffer = Math.max(width * REVIEW_IMAGE_BUFFER_RATIO, imageWidth * REVIEW_IMAGE_MIN_BUFFER_RATIO);
  const verticalBuffer = Math.max(height * REVIEW_IMAGE_BUFFER_RATIO, imageHeight * REVIEW_IMAGE_MIN_BUFFER_RATIO);
  const bufferedLeft = Math.max(0, left - horizontalBuffer);
  const bufferedTop = Math.max(0, top - verticalBuffer);
  const bufferedRight = Math.min(imageWidth, right + horizontalBuffer);
  const bufferedBottom = Math.min(imageHeight, bottom + verticalBuffer);

  return {
    x: bufferedLeft,
    y: bufferedTop,
    width: bufferedRight - bufferedLeft,
    height: bufferedBottom - bufferedTop,
  };
}

function getReviewImageHoverScale({
  baseScale,
  box,
  containerWidth,
  containerHeight,
}: {
  baseScale: number;
  box: ImageBoundingBox;
  containerWidth: number;
  containerHeight: number;
}): number {
  if (box.width <= 0 || box.height <= 0) return baseScale;
  const contextScale = Math.min(
    containerWidth / (box.width * REVIEW_IMAGE_HOVER_CONTEXT_RATIO),
    containerHeight / (box.height * REVIEW_IMAGE_HOVER_CONTEXT_RATIO),
  );
  const itemSizeScale = REVIEW_IMAGE_HOVER_MAX_ITEM_SIZE / Math.max(box.width, box.height);
  return Math.max(baseScale, Math.min(contextScale, itemSizeScale, baseScale * REVIEW_IMAGE_HOVER_MAX_SCALE));
}

function clampReviewImageOffset(offset: number, renderedSize: number, containerSize: number): number {
  if (renderedSize <= containerSize) return (containerSize - renderedSize) / 2;
  return Math.min(0, Math.max(containerSize - renderedSize, offset));
}

function ScannerImageGroup({
  jobUid,
  images,
  label,
  selectedImageUid,
  highlightedSources,
  selectionRequiredCountByImageUid,
  allImages,
  onSelect,
}: {
  jobUid: string;
  images: JobStatus["images"];
  label: string;
  selectedImageUid: string | null;
  highlightedSources: string[];
  selectionRequiredCountByImageUid: Record<string, number>;
  allImages: JobStatus["images"];
  onSelect: (image: JobStatus["images"][number]) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-v2-fg-tertiary">{label}</p>
      <div className="relative flex gap-2 overflow-x-auto pb-1">
        {images.map((image) => (
          <SourceImagePreview
            key={image.uid}
            jobUid={jobUid}
            image={image}
            number={allImages.findIndex((candidate) => candidate.uid === image.uid) + 1}
            selected={selectedImageUid === image.uid}
            highlighted={highlightedSources.includes(image.filename)}
            selectionRequiredCount={selectionRequiredCountByImageUid[image.uid] ?? 0}
            onSelect={() => onSelect(image)}
          />
        ))}
      </div>
    </div>
  );
}

function SourceImagePreview({
  jobUid,
  image,
  number,
  selected,
  highlighted,
  selectionRequiredCount,
  onSelect,
}: {
  jobUid: string;
  image: JobStatus["images"][number];
  number: number;
  selected: boolean;
  highlighted: boolean;
  selectionRequiredCount: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${number}번 스크린샷 ${image.filename} ${selected ? "선택됨" : "결과 보기"}${selectionRequiredCount > 0 ? `, ${selectionRequiredCount}개 확인 필요` : ""}`}
      className={cn(
        "relative w-24 shrink-0 cursor-pointer overflow-hidden rounded-md border bg-v2-inset text-left",
        selected || highlighted ? "border-v2-fg" : "border-v2-divider hover:border-v2-control-border-strong v2-interaction-transition",
        v2FocusRing,
      )}
    >
      <span className="absolute left-1.5 top-1.5 z-10 flex size-5 items-center justify-center rounded-full bg-v2-scrim text-xs font-semibold text-v2-on-media">
        {number}
      </span>
      <span className="block aspect-video bg-v2-inset">
        <img
          src={`/api/ocr/jobs/${encodeURIComponent(jobUid)}/images/${encodeURIComponent(image.uid)}`}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      </span>
      <span className="block truncate px-2 py-1.5 text-xs text-v2-fg-tertiary" title={image.filename}>
        {image.filename}
      </span>
      {selectionRequiredCount > 0 ? (
        <span className="flex min-h-5 items-center gap-1 px-2 pb-1.5 text-[10px] font-medium text-v2-warning">
          <span className="size-1.5 shrink-0 rounded-full bg-v2-warning" aria-hidden="true" />
          <span className="tabular-nums">{selectionRequiredCount}개</span> 확인 필요
        </span>
      ) : (
        <span className="block min-h-5 pb-1.5" aria-hidden="true" />
      )}
    </button>
  );
}
