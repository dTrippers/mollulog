import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { apPackagePanelSummary, formatApDate, formatApShortDate } from "~/domain/ap-planner";
import { PYROXENE_SOURCE_DEFINITIONS } from "~/domain/pyroxene-sources";
import { pyroxeneDescriptionText, pyroxeneSourceLabelText } from "~/domain/pyroxene-text";
import { messages as calendarViewMessages } from "~/messages/planner/calendar-view";
import { messages as plannerCalendarMessages } from "~/messages/planner/planner-calendar";
import {
  describeImportCleanup,
  describeImportFailure,
  describeImportSelectionSummary,
  describeImportSuccess,
} from "~/routes/planner_.import";
import { loadPlannerNamer } from "~/views/planner-namer";

const mockEveryNamer = jest.fn<(onSourceError: (error: unknown) => void) => Promise<unknown>>();
const mockStudents = jest.fn<() => Promise<unknown>>();
jest.mock("~/models/english-content-namer", () => ({
  createEnglishNameReader: () => ({ everyNamer: mockEveryNamer, students: mockStudents }),
}));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

const env = {} as Env;
const HANGUL = /[가-힣]/;
const row = { contentType: "event", contentUid: "1", name: "여름 이벤트" };

// Every text of a message tree, with its functions called.
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return texts(value(2, 3));
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

beforeEach(() => {
  mockEveryNamer.mockReset();
  mockStudents.mockReset();
});

describe("planner names", () => {
  it("reads nothing for a Korean page and keeps its names", async () => {
    const { namer, namesUnavailable } = await loadPlannerNamer(env, "ko", jest.fn());

    expect(namer.content(row)).toBe("여름 이벤트");
    expect(namer.student("10000", "아루")).toBe("아루");
    expect(namesUnavailable).toBe(false);
    expect(mockEveryNamer).not.toHaveBeenCalled();
    expect(mockStudents).not.toHaveBeenCalled();
  });

  it("names content on one line and students in English", async () => {
    mockEveryNamer.mockResolvedValue(() => [{ value: "Summer\nEvent", language: "en" }]);
    mockStudents.mockResolvedValue(new Map([["10000", { value: "Aru", language: "en" }]]));

    const { namer, namesUnavailable } = await loadPlannerNamer(env, "en", jest.fn());

    expect(namer.content(row)).toBe("Summer Event");
    expect(namer.student("10000", "아루")).toBe("Aru");
    expect(namer.student("99999", "아루")).toBe("Name unavailable");
    expect(namesUnavailable).toBe(false);
  });

  it("says that names could not be read instead of showing Korean ones", async () => {
    const error = new Error("failed");
    mockEveryNamer.mockImplementation(async (onSourceError) => {
      onSourceError(error);
      return () => ["Name unavailable"];
    });
    mockStudents.mockRejectedValue(error);
    const onError = jest.fn();

    const { namer, namesUnavailable } = await loadPlannerNamer(env, "en", onError);

    expect(namer.content(row)).toBe("Name unavailable");
    expect(namer.student("10000", "아루")).toBe("Name unavailable");
    expect(namesUnavailable).toBe(true);
    expect(onError).toHaveBeenCalledTimes(2);
  });
});

describe("planner words in English", () => {
  it("names every income source without Korean", () => {
    for (const { type, label } of PYROXENE_SOURCE_DEFINITIONS) {
      expect(pyroxeneSourceLabelText(type, "en")).not.toMatch(HANGUL);
      expect(pyroxeneSourceLabelText(type)).toBe(label);
    }
  });

  it("translates the text the planner wrote and keeps what the user typed", () => {
    for (const [type, description] of [
      ["daily_mission", "일일 임무"],
      ["weekly_mission", "주간 임무"],
      ["tactical", "전술대회"],
      ["ap_charge", "AP 충전"],
      ["buy", "청휘석 구매"],
      ["package_daily", "청휘석 패키지 (일간)"],
      ["package_onetime", "하프 패키지 (초회)"],
      ["attendance", "출석 3일차"],
      ["raid", "대결전 10회 모집 티켓 만료"],
    ] as const) {
      expect(pyroxeneDescriptionText(type, description, "en")).not.toMatch(HANGUL);
      expect(pyroxeneDescriptionText(type, description)).toBe(description);
    }
    expect(pyroxeneDescriptionText("other", "내가 적은 메모", "en")).toBe("내가 적은 메모");
    expect(pyroxeneDescriptionText("buy", "생일 선물", "en")).toBe("생일 선물");
  });

  it("writes AP planner dates and package states in English", () => {
    const instant = "2026-05-13T02:00:00.000Z";
    expect(formatApDate(instant, "en")).toBe("5/13 (Wed)");
    expect(formatApShortDate(instant, "en")).toBe("5/13 (Wed) 11:00");
    expect(formatApDate(instant)).toBe("5/13(수)");
    expect(apPackagePanelSummary([], instant, "en")).not.toMatch(HANGUL);
  });

  it("describes an import without Korean", () => {
    const cleanup = { deletedCount: 2, hasRemainingItems: true };
    for (const text of [
      describeImportSelectionSummary(2, 1, "en"),
      describeImportCleanup(cleanup, "en"),
      describeImportCleanup({ deletedCount: 0, hasRemainingItems: false }, "en"),
      describeImportFailure(["Full Planner"], cleanup, "en"),
      describeImportFailure(["Full Planner"], null, "en"),
      describeImportSuccess(null, "en"),
    ]) {
      expect(text).not.toBe("");
      expect(text).not.toMatch(HANGUL);
    }
  });

  it("writes no Korean in the calendar's English messages", () => {
    for (const text of texts([plannerCalendarMessages.en, calendarViewMessages.en])) expect(text).not.toMatch(HANGUL);
  });
});
