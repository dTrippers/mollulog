import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";
import type { GameText } from "~/lib/game-text";
import {
  readTranslatedEventLayout,
  readTranslatedEventOverview,
  readTranslatedSimulator,
} from "~/views/event-detail-translation";

const mockNamer = jest.fn<() => Promise<(row: { uid: string }) => GameText[]>>();
const mockStudents = jest.fn<() => Promise<Map<string, unknown>>>();
const mockDirectory = jest.fn<() => Promise<unknown[]>>();
const mockTimeline = jest.fn<() => Promise<unknown>>();
const mockTimelineRows = jest.fn<() => Promise<unknown[]>>();

jest.mock("~/models/content-namer", () => ({
  createNameReader: () => ({ namer: mockNamer, students: mockStudents, timeline: mockTimeline }),
}));
jest.mock("~/models/student-directory", () => ({ getStudentDirectoryStudents: () => mockDirectory() }));
jest.mock("~/models/timeline-content.server", () => ({ getTimelineContentsByUids: () => mockTimelineRows() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: jest.fn() }) }));

const env = {} as Env;
const content = { uid: "event-1", contentType: "event", contentUid: "content-1", nameI18n: { ko: "여름 이벤트" } };
const recruitment = { studentName: "키사키(수영복)", student: { uid: "kisaki", name: "키사키(수영복)" } };
const snapshot = {
  pickupStudents: [{ uid: "kisaki", name: "키사키(수영복)" }],
  nonPickupStudentsByTier: { tier1: [], tier2: [], tier3: [] },
} as unknown as RecruitmentPoolSnapshot;

beforeEach(() => {
  mockNamer.mockReset().mockResolvedValue(() => ["Summer Event"]);
  mockStudents.mockReset().mockResolvedValue(new Map([["kisaki", { value: "Kisaki (Swimsuit)", language: "en" }]]));
  mockDirectory.mockReset().mockResolvedValue([
    {
      uid: "kisaki",
      name: { value: "Kisaki (Swimsuit)", language: "en" },
      familyName: "Ryuge",
      altNames: ["キサキ（水着）"],
    },
  ]);
});

describe("English event overview names", () => {
  it("names the event and its pickup students", async () => {
    await expect(readTranslatedEventOverview(env, "en", content as never, [], [recruitment])).resolves.toMatchObject({
      content: { name: "Summer Event" },
      recruitments: [{ studentName: "Kisaki (Swimsuit)", student: { name: "Kisaki (Swimsuit)" } }],
    });
  });

  it("gives up the recruitment, not the page, when the students cannot be read", async () => {
    mockStudents.mockRejectedValue(new Error("BAQL unavailable"));

    await expect(readTranslatedEventOverview(env, "en", content as never, [], [recruitment])).resolves.toMatchObject({
      content: { name: "Summer Event" },
      recruitments: null,
    });
  });

  it("never falls back to the Korean event name", async () => {
    mockNamer.mockRejectedValue(new Error("BAQL unavailable"));

    const overview = await readTranslatedEventOverview(env, "en", content as never, [], [recruitment]);

    expect(overview.content.name).not.toMatch(/[가-힣]/);
  });
});

describe("English recruitment simulator names", () => {
  it("shows the English name and still finds the student by the Korean and Japanese names", async () => {
    const result = await readTranslatedSimulator(env, "en", content as never, snapshot);

    expect(result.eventName).toBe("Summer Event");
    expect(result.snapshot.pickupStudents[0]).toMatchObject({
      name: "Kisaki (Swimsuit)",
      searchNames: ["키사키(수영복)", "Kisaki (Swimsuit)", "Ryuge", "キサキ（水着）"],
    });
  });

  it("rejects when the students cannot be read, instead of a simulator of unnamed students", async () => {
    mockDirectory.mockRejectedValue(new Error("BAQL unavailable"));

    await expect(readTranslatedSimulator(env, "en", content as never, snapshot)).rejects.toThrow("BAQL unavailable");
  });

  it("puts a name of two lines in one line for the title", async () => {
    mockNamer.mockResolvedValue(() => ["Summer\nEvent"]);

    expect((await readTranslatedSimulator(env, "en", content as never, snapshot)).eventName).toBe("Summer Event");
  });

  it("has no name for the title when the event's is Korean only or cannot be read", async () => {
    mockNamer.mockResolvedValue(() => [{ value: "데카그라마톤", language: "ko" }]);
    expect((await readTranslatedSimulator(env, "en", content as never, snapshot)).eventName).toBeNull();

    mockNamer.mockRejectedValue(new Error("BAQL unavailable"));
    expect((await readTranslatedSimulator(env, "en", content as never, snapshot)).eventName).toBeNull();
  });
});

describe("English event layout", () => {
  const events = [
    {
      uid: "event-1",
      name: "여름 이벤트",
      since: "2026-12-22T02:00:00.000Z",
      until: null,
      isSpoiler: false,
      recruitments: [{ pickup: true, student: { uid: "kisaki", name: "키사키(수영복)" } }],
    },
  ];

  beforeEach(() => {
    mockTimelineRows.mockReset().mockResolvedValue([content]);
    mockTimeline.mockReset().mockResolvedValue({ events: [{ uid: "content-1", japaneseName: "夏のイベント" }] });
  });

  it("names the selector's events and finds them by the names of their students", async () => {
    const layout = await readTranslatedEventLayout(env, "en", "event-1", events as never);

    expect(layout).toMatchObject({ nameSegments: ["Summer Event"], unavailable: false });
    expect(layout.events[0]).toMatchObject({
      name: "Summer Event",
      searchNames: ["여름 이벤트", "夏のイベント", "Kisaki (Swimsuit)", "Ryuge", "キサキ（水着）"],
    });
  });

  it("reports a failed read of the students, whose names the selector is searched by", async () => {
    mockDirectory.mockRejectedValue(new Error("BAQL unavailable"));

    const layout = await readTranslatedEventLayout(env, "en", "event-1", events as never);

    expect(layout).toMatchObject({ nameSegments: ["Summer Event"], unavailable: true });
  });
});
