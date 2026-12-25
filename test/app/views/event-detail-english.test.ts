import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";
import { readEnglishEventOverview, readEnglishSimulator } from "~/views/event-detail-english";

const mockNamer = jest.fn<() => Promise<(row: { uid: string }) => string[]>>();
const mockStudents = jest.fn<() => Promise<Map<string, unknown>>>();
const mockDirectory = jest.fn<() => Promise<unknown[]>>();

jest.mock("~/models/english-content-namer", () => ({
  createEnglishNameReader: () => ({ namer: mockNamer, students: mockStudents }),
}));
jest.mock("~/models/student-directory", () => ({ getStudentDirectoryStudents: () => mockDirectory() }));
jest.mock("~/models/timeline-content.server", () => ({ getTimelineContentsByUids: jest.fn() }));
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
    await expect(readEnglishEventOverview(env, content as never, [], [recruitment])).resolves.toMatchObject({
      content: { name: "Summer Event" },
      recruitments: [{ studentName: "Kisaki (Swimsuit)", student: { name: "Kisaki (Swimsuit)" } }],
    });
  });

  it("gives up the recruitment, not the page, when the students cannot be read", async () => {
    mockStudents.mockRejectedValue(new Error("BAQL unavailable"));

    await expect(readEnglishEventOverview(env, content as never, [], [recruitment])).resolves.toMatchObject({
      content: { name: "Summer Event" },
      recruitments: null,
    });
  });

  it("never falls back to the Korean event name", async () => {
    mockNamer.mockRejectedValue(new Error("BAQL unavailable"));

    const overview = await readEnglishEventOverview(env, content as never, [], [recruitment]);

    expect(overview.content.name).not.toMatch(/[가-힣]/);
  });
});

describe("English recruitment simulator names", () => {
  it("shows the English name and still finds the student by the Korean and Japanese names", async () => {
    const result = await readEnglishSimulator(env, content as never, snapshot);

    expect(result.eventName).toBe("Summer Event");
    expect(result.snapshot.pickupStudents[0]).toMatchObject({
      name: "Kisaki (Swimsuit)",
      searchNames: ["키사키(수영복)", "Kisaki (Swimsuit)", "Ryuge", "キサキ（水着）"],
    });
  });
});
