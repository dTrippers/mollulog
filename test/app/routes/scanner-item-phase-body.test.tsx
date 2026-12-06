/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { OCR_INVENTORY_REVIEW_RULE_VERSION } from "~/domain/ocr-inventory-review";
import { forgetLiveScanStops } from "~/routes/scanner.resource._components/live-scan-stops";
import ResourceScanner, {
  isScannerReviewRuleStale,
  isScannerReviewRuleStaleError,
} from "~/routes/scanner.resource._components/ResourceScanner";
import { ScannerApiRequestError } from "~/routes/scanner._components/scanner-client";
import {
  getScannerTerminalJobDescription,
  getScannerTerminalJobTitle,
} from "~/routes/scanner._components/scanner-messages";

const mockRequestScannerJson = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSetSearchParams = jest.fn();
let mockSearch = "job=job-1";
// React Router's navigation: `location` is set while a navigation is loading.
let mockNavigation: { state: string; location?: { pathname: string; search: string } } = { state: "idle" };
const mockOutletContext = {
  imageUploadQuota: { limit: 200, remaining: 150, nextAvailableAt: null as string | null },
  setImageUploadQuota: jest.fn(),
  videoUploadQuota: null,
  setVideoUploadQuota: jest.fn(),
  openJobsPanel: jest.fn(),
  setMobileActionBarHidden: jest.fn(),
  stacked: false,
};

jest.mock("react-router", () => ({
  Link: "a",
  useOutletContext: () => mockOutletContext,
  useSearchParams: () => [new URLSearchParams(mockSearch), mockSetSearchParams],
  useNavigation: () => mockNavigation,
  useLocation: () => ({ pathname: "/scanner/resource", search: mockSearch ? `?${mockSearch}` : "" }),
}));

jest.mock("~/routes/scanner._components/scanner-client", () => {
  const actual = jest.requireActual<Record<string, unknown>>("~/routes/scanner._components/scanner-client");
  return { ...actual, requestScannerJson: (...args: unknown[]) => mockRequestScannerJson(...args) };
});

const mockStartLiveCapture = jest.fn<(...args: unknown[]) => Promise<{ stop: () => void }>>();

jest.mock("~/routes/scanner.resource._components/live-scan-session", () => {
  const actual = jest.requireActual<Record<string, unknown>>("~/routes/scanner.resource._components/live-scan-session");
  return { ...actual, startLiveCapture: (...args: unknown[]) => mockStartLiveCapture(...args) };
});

const STEPPER_SELECTOR = 'ol[aria-label="진행 단계"]';
const SKELETON_TEXT = "인식 작업을 불러오는 중";

const baseJob = {
  uid: "job-1",
  generation: 1,
  status: "review_ready",
  progress: { completed: 1, failed: 0, total: 1 },
  images: [{ uid: "image-1", filename: "shot.png", status: "succeeded" }],
  reviewMode: "cells",
  reviewRuleVersion: OCR_INVENTORY_REVIEW_RULE_VERSION,
  cells: [],
  currentQuantities: {},
  application: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2026-01-08T00:00:00.000Z",
};

const UPLOAD_TITLE = "스크린샷을 선택해 주세요";
const REVIEW_TITLE = "인식 결과";
const COMPLETION_TITLE = "반영했어요";

// One body per job state: the expected body title is shown, and no other body is rendered with it.
const phaseCases = [
  {
    name: "queued",
    job: {
      ...baseJob,
      status: "queued",
      progress: { completed: 0, failed: 0, total: 1 },
      images: [{ uid: "image-1", filename: "shot.png", status: "queued" }],
      reviewMode: undefined,
      cells: undefined,
    },
    body: "인식 대기 중",
    progressBars: 0,
    absent: [UPLOAD_TITLE, REVIEW_TITLE, COMPLETION_TITLE],
  },
  {
    name: "processing",
    job: {
      ...baseJob,
      status: "processing",
      progress: { completed: 0, failed: 0, total: 1 },
      images: [{ uid: "image-1", filename: "shot.png", status: "processing" }],
      reviewMode: undefined,
      cells: undefined,
    },
    body: "아이템 인식 중",
    progressBars: 1,
    absent: [UPLOAD_TITLE, REVIEW_TITLE, COMPLETION_TITLE],
  },
  {
    name: "review",
    job: baseJob,
    body: REVIEW_TITLE,
    progressBars: 0,
    absent: [UPLOAD_TITLE, COMPLETION_TITLE],
  },
  {
    name: "applied",
    job: {
      ...baseJob,
      application: { status: "applied", appliedAt: "2026-01-02T00:00:00.000Z" },
      completionSummary: {
        appliedCount: 1,
        unappliedCellCount: 0,
        items: [{ uid: "item-1", name: "아이템", quantity: 3 }],
      },
    },
    body: COMPLETION_TITLE,
    progressBars: 0,
    absent: [UPLOAD_TITLE, REVIEW_TITLE],
  },
  {
    name: "failed",
    job: {
      ...baseJob,
      status: "failed",
      progress: { completed: 0, failed: 1, total: 1 },
      images: [{ uid: "image-1", filename: "shot.png", status: "failed" }],
    },
    body: getScannerTerminalJobTitle("failed", "item_inventory_images_v1"),
    progressBars: 0,
    absent: [UPLOAD_TITLE, REVIEW_TITLE, COMPLETION_TITLE],
  },
  {
    name: "expired",
    job: { ...baseJob, status: "expired", images: [{ uid: "image-1", filename: "shot.png", status: "failed" }] },
    body: getScannerTerminalJobTitle("expired", "item_inventory_images_v1"),
    progressBars: 0,
    absent: [UPLOAD_TITLE, REVIEW_TITLE, COMPLETION_TITLE],
  },
  {
    name: "cancelled",
    job: { ...baseJob, status: "cancelled", images: [{ uid: "image-1", filename: "shot.png", status: "failed" }] },
    body: getScannerTerminalJobTitle("cancelled", "item_inventory_images_v1"),
    progressBars: 0,
    absent: [UPLOAD_TITLE, REVIEW_TITLE, COMPLETION_TITLE],
  },
];

describe("item scanner step body", () => {
  beforeEach(() => {
    mockRequestScannerJson.mockReset();
    mockSetSearchParams.mockReset();
    mockSearch = "job=job-1";
  });

  describe("failures while recognizing", () => {
    const NOTICE = "스크린샷 1장을 인식하지 못했어요. 나머지 스크린샷은 계속 인식해요.";
    const partlyFailed = {
      ...baseJob,
      status: "processing",
      progress: { completed: 1, failed: 1, total: 3 },
      images: [
        { uid: "image-1", filename: "shot-1.png", status: "succeeded" },
        { uid: "image-2", filename: "shot-2.png", status: "failed" },
        { uid: "image-3", filename: "shot-3.png", status: "processing" },
      ],
      reviewMode: undefined,
      cells: undefined,
    };

    it("tells a screenshot job how many screenshots failed, and which", async () => {
      mockRequestScannerJson.mockResolvedValue(partlyFailed);
      const { container } = render(<ResourceScanner />);

      await waitFor(() => expect(screen.queryByText(NOTICE)).not.toBeNull());
      expect(screen.queryByText("처리 2/3 · 실패 1")).not.toBeNull();
      expect(screen.queryByText("shot-2.png")).not.toBeNull();
      expect(container.querySelectorAll("progress")).toHaveLength(1);
    });

    it("shows a screen-share job its progress only: no failure count, notice, or frame list", async () => {
      mockRequestScannerJson.mockResolvedValue({ ...partlyFailed, inputSource: "screen_share" });
      const { container } = render(<ResourceScanner />);

      await waitFor(() => expect(screen.queryByText("아이템 인식 중")).not.toBeNull());
      expect(screen.queryByText("처리 2/3")).not.toBeNull();
      expect(screen.queryByText(/실패/)).toBeNull();
      expect(screen.queryByText(NOTICE)).toBeNull();
      for (const image of partlyFailed.images) expect(screen.queryByText(image.filename)).toBeNull();
      expect(container.querySelectorAll("progress")).toHaveLength(1);
      expect(screen.queryByText("페이지를 닫아도 인식은 계속돼요.")).not.toBeNull();
    });
  });

  describe("a failed job's end screen", () => {
    const allFailed = {
      ...baseJob,
      status: "failed",
      progress: { completed: 0, failed: 2, total: 2 },
      images: [
        { uid: "image-1", filename: "frame-0001.webp", status: "failed" },
        { uid: "image-2", filename: "frame-0002.webp", status: "failed" },
      ],
      reviewMode: undefined,
      cells: undefined,
    };

    it("lists a screenshot job's images with their state", async () => {
      mockRequestScannerJson.mockResolvedValue(allFailed);
      const { container } = render(<ResourceScanner />);

      await waitFor(() => expect(screen.queryByText("frame-0001.webp")).not.toBeNull());
      expect(container.querySelector('[aria-labelledby="scanner-file-status"]')).not.toBeNull();
      expect(screen.queryByText("아이템 스크린샷을 인식하지 못했어요")).not.toBeNull();
      expect(screen.queryByText("인식하지 못한 스크린샷이 있어요. 새로 업로드해 다시 시도해 주세요.")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "새로 업로드" })).not.toBeNull();
      expect(screen.queryByText("업로드")).not.toBeNull();
    });

    it("says a screen-share job failed without listing its frames", async () => {
      mockRequestScannerJson.mockResolvedValue({ ...allFailed, inputSource: "screen_share" });
      const { container } = render(<ResourceScanner />);

      await waitFor(() => expect(screen.queryByText("화면 공유로 아이템을 인식하지 못했어요")).not.toBeNull());
      expect(screen.queryByText("화면 공유로 다시 인식해 주세요.")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "새 인식 시작" })).not.toBeNull();
      expect(screen.queryByText("새로 업로드")).toBeNull();
      expect(screen.queryByText("화면 공유")).not.toBeNull();
      expect(screen.queryByText("업로드")).toBeNull();
      expect(screen.queryByText("캡처 2장", { exact: false })).not.toBeNull();
      for (const image of allFailed.images) expect(screen.queryByText(image.filename)).toBeNull();
      expect(container.querySelector('[aria-labelledby="scanner-file-status"]')).toBeNull();
    });
  });

  it("lists the undecided UIDs while a screenshot that was not recognized is selected", async () => {
    const reading = (imageIndex: number, imageUid: string, quantity: number) => ({
      imageIndex,
      position: 0,
      imageUid,
      filename: `${imageUid}.png`,
      imageContentKey: imageUid.padEnd(64, "0"),
      width: 100,
      height: 100,
      bbox: null,
      status: "recognized",
      itemUid: "100",
      resource: { uid: "100", assetUid: "asset-100", name: "아이템 A", rarity: 1 },
      currentQuantity: 0,
      quantity,
      quantityExact: true,
      quantityKnown: true,
      candidates: [],
      reasons: [],
    });
    mockRequestScannerJson.mockResolvedValue({
      ...baseJob,
      progress: { completed: 2, failed: 1, total: 3 },
      images: [
        { uid: "image-1", filename: "image-1.png", status: "succeeded" },
        { uid: "image-2", filename: "image-2.png", status: "succeeded" },
        { uid: "image-3", filename: "image-3.png", status: "failed" },
      ],
      cells: [reading(0, "image-1", 5), reading(1, "image-2", 6)],
    });
    // jsdom has no ResizeObserver; the selected screenshot's view observes its size.
    const scope = globalThis as unknown as Record<string, unknown>;
    const savedResizeObserver = scope.ResizeObserver;
    scope.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    try {
      render(<ResourceScanner />);

      await waitFor(() => expect(screen.queryByRole("group", { name: "아이템 A 수량 선택" })).not.toBeNull());
      fireEvent.click(screen.getByRole("button", { name: "보기" }));

      await waitFor(() =>
        expect(
          screen.queryByText("이 스크린샷은 인식하지 못했어요. 이 스크린샷의 아이템은 반영되지 않아요."),
        ).not.toBeNull(),
      );
      expect(screen.queryByRole("group", { name: "아이템 A 수량 선택" })).not.toBeNull();
    } finally {
      scope.ResizeObserver = savedResizeObserver;
    }
  });

  it("offers a new scan, not an upload, while a screen-share job is reviewed", async () => {
    mockRequestScannerJson.mockResolvedValue({ ...baseJob, inputSource: "screen_share" });
    render(<ResourceScanner />);

    await waitFor(() => expect(screen.queryByRole("button", { name: "새 인식 시작" })).not.toBeNull());
    expect(screen.queryByText("새로 업로드")).toBeNull();
    expect(screen.queryByText("화면 공유")).not.toBeNull();
  });

  it("keeps the upload button and step of a screenshot job under review", async () => {
    mockRequestScannerJson.mockResolvedValue(baseJob);
    render(<ResourceScanner />);

    await waitFor(() => expect(screen.queryByRole("button", { name: "새로 업로드" })).not.toBeNull());
    expect(screen.queryByText("업로드")).not.toBeNull();
    expect(screen.queryByText("화면 공유")).toBeNull();
  });

  it("offers a new scan of either input when the job is not found", async () => {
    mockRequestScannerJson.mockRejectedValue(new ScannerApiRequestError("작업을 찾을 수 없어요", undefined, 404));
    render(<ResourceScanner />);

    await waitFor(() => expect(screen.queryByText("작업을 찾을 수 없어요")).not.toBeNull());
    expect(screen.queryByRole("button", { name: "새 인식 시작" })).not.toBeNull();
  });

  it("names the image quota when it is used up on the start screen", async () => {
    mockSearch = "";
    const saved = mockOutletContext.imageUploadQuota;
    mockOutletContext.imageUploadQuota = { limit: 200, remaining: 0, nextAvailableAt: "2026-01-08T09:30:00.000Z" };
    try {
      render(<ResourceScanner />);

      expect(
        await screen.findByText("최근 7일간 인식에 사용할 수 있는 이미지 한도를 모두 사용했어요"),
      ).not.toBeNull();
      expect(screen.queryByText(/부터 이미지를 다시 사용할 수 있어요$/)).not.toBeNull();
      expect(screen.queryByText("업로드")).not.toBeNull();
    } finally {
      mockOutletContext.imageUploadQuota = saved;
      mockSearch = "job=job-1";
    }
  });

  it("counts a waiting screen-share job's images as captures", async () => {
    mockRequestScannerJson.mockResolvedValue({ ...phaseCases[0].job, inputSource: "screen_share" });
    render(<ResourceScanner />);

    await waitFor(() => expect(screen.queryByText("캡처 1장")).not.toBeNull());
    expect(screen.queryByText("스크린샷 1장")).toBeNull();
  });

  for (const phaseCase of phaseCases) {
    it(`renders one step header and only the ${phaseCase.name} body`, async () => {
      mockRequestScannerJson.mockResolvedValue(phaseCase.job);
      const { container } = render(<ResourceScanner />);

      // The loading skeleton has its own step header, so wait for the loaded body before counting headers.
      await waitFor(() => expect(screen.queryAllByText(phaseCase.body)).toHaveLength(1));
      expect(screen.queryByText(SKELETON_TEXT)).toBeNull();
      expect(container.querySelectorAll(STEPPER_SELECTOR)).toHaveLength(1);
      expect(container.querySelectorAll("progress")).toHaveLength(phaseCase.progressBars);
      for (const text of phaseCase.absent) {
        expect(screen.queryByText(text)).toBeNull();
      }
    });
  }
});

describe("item scanner review rule version", () => {
  const RULE_STALE_NOTICE = "페이지가 최신 상태가 아니라 반영할 수 없어요. 새로고침한 뒤 다시 확인해 주세요.";
  const GENERATION_STALE = "인식 결과가 최신 상태가 아니에요. 결과를 새로고침해 주세요";
  // A result with one cell whose quantity changes, so 반영 is offered.
  const changingJob = {
    ...baseJob,
    cells: [
      {
        imageIndex: 0,
        position: 0,
        imageUid: "image-1",
        filename: "shot.png",
        imageContentKey: "a".repeat(64),
        width: 100,
        height: 100,
        bbox: null,
        status: "recognized",
        itemUid: "100",
        resource: { uid: "100", assetUid: "asset-100", name: "아이템 A", rarity: 1 },
        currentQuantity: 0,
        quantity: 5,
        quantityExact: true,
        quantityKnown: true,
        candidates: [],
        reasons: [],
      },
    ],
  };
  const savedResizeObserver = (globalThis as Record<string, unknown>).ResizeObserver;

  beforeEach(() => {
    mockRequestScannerJson.mockReset();
    mockSearch = "job=job-1";
    // jsdom has no ResizeObserver; the selected screenshot's view observes its size.
    (globalThis as Record<string, unknown>).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).ResizeObserver = savedResizeObserver;
  });

  it("compares the job's review rule with the page's", () => {
    expect(isScannerReviewRuleStale({ reviewRuleVersion: OCR_INVENTORY_REVIEW_RULE_VERSION })).toBe(false);
    expect(isScannerReviewRuleStale({ reviewRuleVersion: "duplicate-omission.v0" })).toBe(true);
    // A server without the field predates the rule check.
    expect(isScannerReviewRuleStale({})).toBe(true);
  });

  it("tells another review rule's 409 from a stale result's", () => {
    expect(isScannerReviewRuleStaleError(new ScannerApiRequestError("x", undefined, 409, "review_rule_version_stale"))).toBe(
      true,
    );
    expect(isScannerReviewRuleStaleError(new ScannerApiRequestError(GENERATION_STALE, undefined, 409))).toBe(false);
    expect(isScannerReviewRuleStaleError(new ScannerApiRequestError("x", undefined, 400, "review_rule_version_stale"))).toBe(
      false,
    );
  });

  it("blocks 반영 and asks for a reload when the job has another review rule", async () => {
    mockRequestScannerJson.mockResolvedValue({ ...changingJob, reviewRuleVersion: "duplicate-omission.v0" });
    render(<ResourceScanner />);

    await waitFor(() => expect(screen.queryByText(RULE_STALE_NOTICE)).not.toBeNull());
    expect(screen.getByRole("button", { name: "새로고침" })).not.toBeNull();
    expect((screen.getByRole("button", { name: "1개 반영" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the reload notice, not the stale result's message, when the apply is refused for another rule", async () => {
    mockRequestScannerJson.mockImplementation(async (...args: unknown[]) => {
      const [url, init] = args as [string, RequestInit | undefined];
      if (init?.method === "POST" && url.endsWith("/apply")) {
        throw new ScannerApiRequestError(GENERATION_STALE, undefined, 409, "review_rule_version_stale");
      }
      return changingJob;
    });
    render(<ResourceScanner />);

    const apply = await screen.findByRole("button", { name: "1개 반영" });
    expect((apply as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(apply);

    await waitFor(() => expect(screen.queryByText(RULE_STALE_NOTICE)).not.toBeNull());
    expect(screen.queryByText(GENERATION_STALE)).toBeNull();
    expect((screen.getByRole("button", { name: "1개 반영" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("item scanner screen-share entry", () => {
  const scope = window as unknown as Record<string, unknown>;
  const saved: Record<string, unknown> = {};
  const capabilities: Record<string, unknown> = {
    MediaStreamTrackProcessor: function MediaStreamTrackProcessor() {},
    Worker: function Worker() {},
    OffscreenCanvas: function OffscreenCanvas() {},
  };

  beforeEach(() => {
    mockSearch = "";
    mockNavigation = { state: "idle" };
    forgetLiveScanStops();
    mockRequestScannerJson.mockReset();
    for (const [key, value] of Object.entries(capabilities)) {
      saved[key] = scope[key];
      scope[key] = value;
    }
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getDisplayMedia: () => null } });
    Object.defineProperty(window, "crypto", { configurable: true, value: { subtle: {} } });
  });

  afterEach(() => {
    for (const key of Object.keys(capabilities)) scope[key] = saved[key];
  });

  it("shows the entry only while screen-share scans are on", async () => {
    const { unmount } = render(<ResourceScanner liveScanEnabled />);
    await waitFor(() => expect(screen.queryByRole("button", { name: "화면 공유로 인식" })).not.toBeNull());
    unmount();

    render(<ResourceScanner liveScanEnabled={false} />);
    await waitFor(() => expect(screen.queryByText(UPLOAD_TITLE)).not.toBeNull());
    expect(screen.queryByRole("button", { name: "화면 공유로 인식" })).toBeNull();
  });

  type CaptureCallbacks = {
    onFrame: (frame: { blob: Blob; sha256: string }) => void;
    onFrameError: () => void;
    onGuide?: (state: "next" | "hold" | "captured") => void;
    onEnded: () => void;
  };
  const liveQuota = { limit: 200, used: 0, remaining: 200, windowDays: 7, nextAvailableAt: null };
  const liveProgress = (status: string) => ({
    uid: "scan-1",
    status,
    generation: 1,
    progress: { completed: 0, failed: 0, total: 0 },
    frames: [],
    resources: {},
    cursor: 0,
  });
  const LIVE_FAILURE_MESSAGE = "화면 공유로 아이템을 인식하지 못했어요. 잠시 후 다시 시도해 주세요.";

  const scanJob = { ...baseJob, uid: "scan-1", inputSource: "screen_share", images: [] };
  const otherJob = { ...baseJob, uid: "job-2" };

  // Serves the scan's requests; `stop` answers the stop request, `pollStatus` the scan's status on each poll, and
  // `loadScan` the scan's job once it ended.
  function serveLiveScan(stop: () => unknown, pollStatus: () => string, loadScan: () => unknown = () => scanJob) {
    mockRequestScannerJson.mockImplementation(async (...args: unknown[]) => {
      const [url, init] = args as [string, RequestInit | undefined];
      const method = init?.method ?? "GET";
      if (method === "POST" && url === "/api/ocr/jobs") return { jobUid: "scan-1", quota: liveQuota };
      if (method === "POST" && url.endsWith("/stop")) return stop();
      if (method === "POST" && url.endsWith("/frames")) {
        const { sha256 } = JSON.parse(String(init?.body));
        return {
          frame: { imageUid: `frame-${sha256}`, status: "pending_upload", uploadUrl: `https://r2.test/${sha256}` },
          quota: liveQuota,
        };
      }
      if (method === "GET" && url.includes("/frames?after=")) return liveProgress(pollStatus());
      if (method === "GET" && url === "/api/ocr/jobs/scan-1") return loadScan();
      if (method === "GET" && url === "/api/ocr/jobs/job-2") return otherJob;
      return null;
    });
  }

  let rerenderPage: () => void = () => undefined;

  // Opens another job from the recent jobs while the page is shown.
  function openOtherJob() {
    mockSearch = "job=job-2";
    rerenderPage();
  }

  function stopRequests(): number {
    return mockRequestScannerJson.mock.calls.filter(([url]) => String(url).endsWith("/stop")).length;
  }

  // Starts a screen-share scan on the page with a capture the test drives.
  async function startScan(): Promise<CaptureCallbacks> {
    let callbacks: CaptureCallbacks | null = null;
    mockStartLiveCapture.mockImplementation(async (...args: unknown[]) => {
      const given = args[0] as CaptureCallbacks;
      callbacks = given;
      let ended = false;
      return {
        stop: () => {
          if (ended) return;
          ended = true;
          given.onEnded();
        },
      };
    });
    const view = render(<ResourceScanner liveScanEnabled />);
    rerenderPage = () => view.rerender(<ResourceScanner liveScanEnabled />);
    const entry = await screen.findByRole("button", { name: "화면 공유로 인식" });
    fireEvent.click(entry);
    await waitFor(() => expect(screen.queryByText("화면 공유 중")).not.toBeNull());
    if (!callbacks) throw new Error("the capture did not start");
    return callbacks;
  }

  it("returns to the start screen with the failure message once three frames in a row could not be uploaded", async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    try {
      serveLiveScan(
        () => ({ status: "cancelled", progress: { completed: 0, failed: 0, total: 0 } }),
        () => "capturing",
      );
      const capture = await startScan();
      act(() => {
        for (const sha256 of ["a", "b", "c"]) capture.onFrame({ blob: new Blob([new Uint8Array([1])]), sha256 });
      });

      await waitFor(() => expect(screen.queryByText(LIVE_FAILURE_MESSAGE)).not.toBeNull());
      expect(screen.queryByText(UPLOAD_TITLE)).not.toBeNull();
      expect(screen.queryByText("화면 공유 중")).toBeNull();
      expect(screen.queryByText("아이템 인식 중")).toBeNull();
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  it("stays on the start screen when the stop answers after the poll already saw the scan cancelled", async () => {
    let answerStop: (value: unknown) => void = () => undefined;
    let status = "capturing";
    serveLiveScan(
      () =>
        new Promise((resolve) => {
          answerStop = resolve;
        }),
      () => status,
    );
    await startScan();
    fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
    await waitFor(() => expect(screen.queryByText("아이템 인식 중")).not.toBeNull());

    // The server has cancelled the scan; the next poll sees it while the stop request is still waiting.
    status = "cancelled";
    await waitFor(() => expect(screen.queryByText(UPLOAD_TITLE)).not.toBeNull(), { timeout: 3000 });

    await act(async () => {
      answerStop({ status: "cancelled", progress: { completed: 0, failed: 0, total: 0 } });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(screen.queryByText(UPLOAD_TITLE)).not.toBeNull();
    expect(screen.queryByText("아이템 인식 중")).toBeNull();
    expect(screen.queryByRole("button", { name: "공유 종료" })).toBeNull();
  });

  it("sends the stop when the page goes away while a stop is still on its way", async () => {
    const sendBeacon = jest.fn((_url: string) => true);
    Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
    serveLiveScan(
      () => new Promise(() => undefined),
      () => "capturing",
    );
    await startScan();
    fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
    await waitFor(() => expect(screen.queryByText("아이템 인식 중")).not.toBeNull());

    window.dispatchEvent(new Event("pagehide"));

    expect(sendBeacon).toHaveBeenCalledWith("/api/ocr/jobs/scan-1/stop");
  });

  it("stops the scan when another job is opened, and keeps that job when the stop answers", async () => {
    let answerStop: (value: unknown) => void = () => undefined;
    serveLiveScan(
      () =>
        new Promise((resolve) => {
          answerStop = resolve;
        }),
      () => "capturing",
    );
    await startScan();

    act(() => openOtherJob());

    await waitFor(() => expect(screen.queryByText(REVIEW_TITLE)).not.toBeNull());
    expect(stopRequests()).toBe(1);
    expect(screen.queryByText("화면 공유 중")).toBeNull();
    expect(screen.queryByText("아이템 인식 중")).toBeNull();

    await act(async () => {
      answerStop({ status: "review_ready", progress: { completed: 1, failed: 0, total: 1 } });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockSetSearchParams).not.toHaveBeenCalledWith({ job: "scan-1" }, expect.anything());
    expect(screen.queryByText(REVIEW_TITLE)).not.toBeNull();
    expect(screen.queryByText("아이템 인식 중")).toBeNull();
  });

  it("keeps a job opened while the ended scan's result is loaded", async () => {
    let answerLoad: (value: unknown) => void = () => undefined;
    serveLiveScan(
      () => ({ status: "review_ready", progress: { completed: 1, failed: 0, total: 1 } }),
      () => "capturing",
      () =>
        new Promise((resolve) => {
          answerLoad = resolve;
        }),
    );
    await startScan();
    fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
    await waitFor(() =>
      expect(mockRequestScannerJson.mock.calls.some(([url]) => url === "/api/ocr/jobs/scan-1")).toBe(true),
    );

    act(() => openOtherJob());
    await act(async () => {
      answerLoad(scanJob);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockSetSearchParams).not.toHaveBeenCalledWith({ job: "scan-1" }, expect.anything());
    await waitFor(() => expect(screen.queryByText(REVIEW_TITLE)).not.toBeNull());
    expect(screen.queryByRole("button", { name: "공유 종료" })).toBeNull();
  });

  it("sends the stop on leaving the page for a scan let go of while its upload is still on its way", async () => {
    const sendBeacon = jest.fn((_url: string) => true);
    Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
    const savedFetch = globalThis.fetch;
    // The frame's upload never answers, so the stop waits for it before it is sent.
    globalThis.fetch = jest.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;
    try {
      serveLiveScan(
        () => ({ status: "processing", progress: { completed: 0, failed: 0, total: 1 } }),
        () => "capturing",
      );
      const capture = await startScan();
      act(() => capture.onFrame({ blob: new Blob([new Uint8Array([1])]), sha256: "a" }));
      await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());

      act(() => openOtherJob());
      await waitFor(() => expect(screen.queryByText(REVIEW_TITLE)).not.toBeNull());
      expect(stopRequests()).toBe(0);

      window.dispatchEvent(new Event("pagehide"));

      expect(sendBeacon).toHaveBeenCalledWith("/api/ocr/jobs/scan-1/stop");
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  it("keeps a navigation to another job that is loading when the ended scan's result arrives", async () => {
    let answerLoad: (value: unknown) => void = () => undefined;
    serveLiveScan(
      () => ({ status: "review_ready", progress: { completed: 1, failed: 0, total: 1 } }),
      () => "capturing",
      () =>
        new Promise((resolve) => {
          answerLoad = resolve;
        }),
    );
    await startScan();
    fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
    await waitFor(() =>
      expect(mockRequestScannerJson.mock.calls.some(([url]) => url === "/api/ocr/jobs/scan-1")).toBe(true),
    );

    // The user picked another job from the recent jobs; its navigation is still loading.
    mockNavigation = { state: "loading", location: { pathname: "/scanner/resource", search: "?job=job-2" } };
    act(() => rerenderPage());
    await act(async () => {
      answerLoad(scanJob);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockSetSearchParams).not.toHaveBeenCalledWith({ job: "scan-1" }, expect.anything());
    expect(screen.queryByText(REVIEW_TITLE)).toBeNull();
  });

  it("opens the ended scan's result while a navigation to the address already shown is loading", async () => {
    let answerLoad: (value: unknown) => void = () => undefined;
    serveLiveScan(
      () => ({ status: "review_ready", progress: { completed: 1, failed: 0, total: 1 } }),
      () => "capturing",
      () =>
        new Promise((resolve) => {
          answerLoad = resolve;
        }),
    );
    await startScan();
    fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
    await waitFor(() =>
      expect(mockRequestScannerJson.mock.calls.some(([url]) => url === "/api/ocr/jobs/scan-1")).toBe(true),
    );

    // The current 아이템 tab clicked again: a navigation to the same address.
    mockNavigation = { state: "loading", location: { pathname: "/scanner/resource", search: "" } };
    act(() => rerenderPage());
    await act(async () => {
      answerLoad(scanJob);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockSetSearchParams).toHaveBeenCalledWith({ job: "scan-1" }, { replace: true });
  });

  describe("leaving the scanner while a stop waits for an upload", () => {
    const savedFetch = globalThis.fetch;
    let sendBeacon: jest.Mock<(url: string) => boolean>;

    beforeEach(() => {
      sendBeacon = jest.fn((_url: string) => true);
      Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
      // The frame's upload never answers, so a stop waits for it before it is sent.
      globalThis.fetch = jest.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;
      serveLiveScan(
        () => ({ status: "processing", progress: { completed: 0, failed: 0, total: 1 } }),
        () => "capturing",
      );
    });

    afterEach(() => {
      globalThis.fetch = savedFetch;
    });

    async function scanWithUploadPending() {
      const capture = await startScan();
      act(() => capture.onFrame({ blob: new Blob([new Uint8Array([1])]), sha256: "a" }));
      await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    }

    it("stops a scan let go of for another job after the page itself is gone", async () => {
      await scanWithUploadPending();
      act(() => openOtherJob());
      await waitFor(() => expect(screen.queryByText(REVIEW_TITLE)).not.toBeNull());
      // Another scanner tab (학생 성장도) replaces the page, then the tab is closed.
      cleanup();

      window.dispatchEvent(new Event("pagehide"));

      expect(stopRequests()).toBe(0);
      expect(sendBeacon).toHaveBeenCalledWith("/api/ocr/jobs/scan-1/stop");
    });

    it("stops the scan being shared after the page itself is gone", async () => {
      await scanWithUploadPending();
      cleanup();

      window.dispatchEvent(new Event("pagehide"));

      expect(stopRequests()).toBe(0);
      expect(sendBeacon).toHaveBeenCalledWith("/api/ocr/jobs/scan-1/stop");
    });
  });

  describe("guide window", () => {
    const scope = window as unknown as Record<string, unknown>;

    // A Document Picture-in-Picture window: its own document; closing it fires its pagehide.
    function fakePipWindow() {
      const pipDocument = document.implementation.createHTMLDocument("");
      const listeners: Array<() => void> = [];
      const pip = {
        document: pipDocument,
        focus: jest.fn(),
        close: jest.fn(() => {
          for (const listener of listeners) listener();
        }),
        addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
      };
      return pip;
    }

    afterEach(() => {
      delete scope.documentPictureInPicture;
    });

    it("offers no 안내 창 보기 where the browser has no Document Picture-in-Picture", async () => {
      serveLiveScan(
        () => ({ status: "cancelled", progress: { completed: 0, failed: 0, total: 0 } }),
        () => "capturing",
      );
      await startScan();
      expect(screen.queryByRole("button", { name: "공유 종료" })).not.toBeNull();
      expect(screen.queryByRole("button", { name: "안내 창 보기" })).toBeNull();
    });

    it("opens with the scan and shows the guide line by state above the page's progress line", async () => {
      const pip = fakePipWindow();
      const requestWindow = jest.fn(async () => pip);
      scope.documentPictureInPicture = { requestWindow };
      let answerStop: (value: unknown) => void = () => undefined;
      serveLiveScan(
        () =>
          new Promise((resolve) => {
            answerStop = resolve;
          }),
        () => "capturing",
      );
      const capture = await startScan();

      await waitFor(() => expect(pip.document.body.textContent).toContain("화면 공유를 기다리고 있어요"));
      expect(requestWindow).toHaveBeenCalledTimes(1);
      expect(pip.document.title).toBe("아이템 인식 안내");
      expect(pip.document.body.textContent).toBe(
        "화면 공유를 기다리고 있어요캡처 0장 · 처리 완료 0장 · 처리 중 0장",
      );

      for (const [state, line] of [
        ["next", "다음 화면까지 스크롤해 주세요"],
        ["hold", "화면을 잠시 그대로 두면 돼요"],
        ["captured", "캡처했어요"],
      ] as const) {
        act(() => capture.onGuide?.(state));
        expect(pip.document.body.querySelector("p")?.textContent).toBe(line);
      }

      // "안내 창 보기" brings the open window to the front instead of opening another one.
      fireEvent.click(screen.getByRole("button", { name: "안내 창 보기" }));
      await waitFor(() => expect(pip.focus).toHaveBeenCalledTimes(1));
      expect(requestWindow).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));
      await waitFor(() =>
        expect(pip.document.body.querySelector("p")?.textContent).toBe("캡처한 화면을 인식하고 있어요"),
      );

      await act(async () => {
        answerStop({ status: "review_ready", progress: { completed: 1, failed: 0, total: 1 } });
      });
      await waitFor(() => expect(pip.document.body.querySelector("p")?.textContent).toBe("인식이 끝났어요"));
      expect(pip.close).not.toHaveBeenCalled();
    });

    it("closes when the scan's job failed", async () => {
      const pip = fakePipWindow();
      const requestWindow = jest.fn(async () => pip);
      scope.documentPictureInPicture = { requestWindow };
      serveLiveScan(
        () => ({ status: "failed", progress: { completed: 0, failed: 1, total: 1 } }),
        () => "capturing",
        () => ({
          ...scanJob,
          status: "failed",
          progress: { completed: 0, failed: 1, total: 1 },
          images: [{ uid: "frame-a", filename: "frame-0001.webp", status: "failed" }],
        }),
      );
      await startScan();
      await waitFor(() => expect(requestWindow).toHaveBeenCalledTimes(1));
      fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));

      await waitFor(() => expect(pip.close).toHaveBeenCalledTimes(1));
      expect(mockSetSearchParams).toHaveBeenCalledWith({ job: "scan-1" }, { replace: true });
      expect(pip.document.body.textContent).not.toContain("인식이 끝났어요");
    });

    it("closes when the scan ends without a result and is not reopened by itself", async () => {
      const pip = fakePipWindow();
      const requestWindow = jest.fn(async () => pip);
      scope.documentPictureInPicture = { requestWindow };
      serveLiveScan(
        () => ({ status: "cancelled", progress: { completed: 0, failed: 0, total: 0 } }),
        () => "capturing",
      );
      await startScan();
      await waitFor(() => expect(requestWindow).toHaveBeenCalledTimes(1));
      fireEvent.click(screen.getByRole("button", { name: "공유 종료" }));

      await waitFor(() => expect(screen.queryByText(UPLOAD_TITLE)).not.toBeNull());
      expect(pip.close).toHaveBeenCalledTimes(1);
      expect(requestWindow).toHaveBeenCalledTimes(1);
    });
  });
});
