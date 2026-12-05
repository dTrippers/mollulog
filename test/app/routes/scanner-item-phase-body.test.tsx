/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen, waitFor } from "@testing-library/react";
import ResourceScanner from "~/routes/scanner.resource._components/ResourceScanner";
import {
  getScannerTerminalJobDescription,
  getScannerTerminalJobTitle,
} from "~/routes/scanner._components/scanner-messages";

const mockRequestScannerJson = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSetSearchParams = jest.fn();
let mockSearch = "job=job-1";
const mockOutletContext = {
  imageUploadQuota: { limit: 200, remaining: 150, nextAvailableAt: null },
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
}));

jest.mock("~/routes/scanner._components/scanner-client", () => {
  const actual = jest.requireActual<Record<string, unknown>>("~/routes/scanner._components/scanner-client");
  return { ...actual, requestScannerJson: (...args: unknown[]) => mockRequestScannerJson(...args) };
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
      expect(screen.queryByText(getScannerTerminalJobTitle("failed", "item_inventory_images_v1"))).not.toBeNull();
    });

    it("says a screen-share job failed without listing its frames", async () => {
      mockRequestScannerJson.mockResolvedValue({ ...allFailed, inputSource: "screen_share" });
      const { container } = render(<ResourceScanner />);

      await waitFor(() =>
        expect(screen.queryByText(getScannerTerminalJobTitle("failed", "item_inventory_images_v1"))).not.toBeNull(),
      );
      expect(screen.queryByText(getScannerTerminalJobDescription("failed", "item_inventory_images_v1"))).not.toBeNull();
      expect(screen.queryByText("캡처 2장", { exact: false })).not.toBeNull();
      for (const image of allFailed.images) expect(screen.queryByText(image.filename)).toBeNull();
      expect(container.querySelector('[aria-labelledby="scanner-file-status"]')).toBeNull();
    });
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
});
