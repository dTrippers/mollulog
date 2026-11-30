import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { getRecruitmentGroupsByUids, getRecruitmentPoolStudents } from "~/models/recruitment";
import { getRecruitmentResults } from "~/models/recruitment-result.server";
import { getAllStudentsMap } from "~/models/student";
import { getRecruitmentRecordSummary } from "~/views/recruitment-record-summary.server";
import { baqlPoolOnlyRecruitment, confirmedRowsFor, poolStudent } from "../../helpers/non-pickup-students";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(async () => []),
}));
jest.mock("~/models/forecast-release-dates.server", () => ({
  getForecastReleaseDates: jest.fn(async () => new Map()),
  getKoreanRecruitmentPoolStudents: (...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment") as { getRecruitmentPoolStudents: (...args: unknown[]) => unknown }
    ).getRecruitmentPoolStudents(...args),
  koreanReleaseAt: (releaseAt: string | null) => releaseAt,
}));
jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));
jest.mock("~/models/recruitment-result.server", () => ({ getRecruitmentResults: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn() }));

const env = {} as Env;
const since = "2026-11-17T02:00:00.000Z";
const until = "2026-11-24T02:00:00.000Z";

function arrange(withBaqlRows: boolean, listedUid: string) {
  jest.mocked(getRecruitmentResults).mockResolvedValue([
    {
      uid: "result-1",
      userId: 1,
      recruitmentGroupUid: "fes-group",
      contentUid: "fes-event",
      completedAt: "2026-11-18T02:00:00.000Z",
      // The record stored the listed student as featured: the group's list decides, not the stored flag.
      recruitedStudents: [
        { studentUid: "a", tier: 3, pickup: true },
        { studentUid: "k", tier: 3, pickup: true },
      ],
      exchangedStudents: [],
      trial: 200,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-11-18T02:00:00.000Z",
      updatedAt: "2026-11-18T02:00:00.000Z",
    },
  ] as never);
  jest.mocked(getAllStudentsMap).mockResolvedValue({
    a: { uid: "a", name: "에이", initialTier: 3 },
    k: { uid: "k", name: "케이", initialTier: 3 },
  } as never);
  jest.mocked(getRecruitmentGroupsByUids).mockResolvedValue([
    {
      uid: "fes-group",
      recruitmentType: "fes",
      startAt: since,
      endAt: until,
      recruitments: [
        { pickup: true, recruitmentType: "fes", student: { uid: "a", name: "에이", initialTier: 3 } },
        ...(withBaqlRows ? [baqlPoolOnlyRecruitment("k", since, until)] : []),
      ],
    },
  ] as never);
  jest
    .mocked(getPostgresConfirmedRecruitmentGroupRows)
    .mockImplementation(confirmedRowsFor(["fes-event"], { "fes-event:fes-group": [listedUid] }));
  jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([poolStudent("k")]);
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("getRecruitmentRecordSummary 픽업 외 모집 가능 students", () => {
  it.each([
    ["present", true],
    ["absent", false],
  ])("counts a listed student as not featured, with BAQL's pool-only rows %s", async (_label, withBaqlRows) => {
    arrange(withBaqlRows, "k");

    await expect(getRecruitmentRecordSummary(env, 1)).resolves.toEqual({
      recordCount: 1,
      totalTrial: 200,
      tier3Count: 2,
      tier3RateCount: 1,
      pickupCount: 1,
      pickupRateCount: 0.5,
    });
  });

  it("fails when a list names a student BAQL does not have", async () => {
    arrange(false, "x");

    await expect(getRecruitmentRecordSummary(env, 1)).rejects.toThrow(
      "non-pickup student x of recruitment group fes-group is not a BAQL student",
    );
  });
});
