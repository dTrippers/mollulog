import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { mergeEditableRecruitmentResultStudents } from "~/domain/recruitment-result";
import { Attack, Defense } from "~/graphql/graphql";
import { getPickupHistory } from "~/models/pickup-history.server";
import {
  getAllHistoricalRecruitmentGroups,
  getRecruitmentGroupByUid,
  getRecruitmentPoolStudents,
} from "~/models/recruitment";
import { getRecruitmentGroupTimelineContents } from "~/models/recruitment-pages.server";
import {
  getRecruitmentResult,
  getRecruitmentResultComment,
  upsertRecruitmentResult,
} from "~/models/recruitment-result.server";
import { getAllStudents } from "~/models/student";
import { getTimelineContentsByRecruitmentGroupUids } from "~/models/timeline-content.server";
import { getTimelineContent } from "~/models/timeline-dates.server";
import {
  action,
  getVisibleTier3StudentUids,
  loader,
  reconcileOffPickupFlags,
  shouldSkipTier3StudentListInitially,
} from "../../../app/routes/$username_.pickups.edit.$id";
import { baqlPoolOnlyRecruitment, confirmedRowsFor, poolStudent } from "../../helpers/non-pickup-students";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(async () => []),
}));

beforeEach(() => {
  jest.mocked(getPostgresConfirmedRecruitmentGroupRows).mockImplementation(confirmedRowsFor([]));
});

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
}));

jest.mock("~/models/recruitment-pages.server", () => {
  const actual = jest.requireActual<typeof import("~/models/recruitment-pages.server")>(
    "~/models/recruitment-pages.server",
  );
  return { ...actual, getRecruitmentGroupTimelineContents: jest.fn(actual.getRecruitmentGroupTimelineContents) };
});

jest.mock("~/models/pickup-history.server", () => ({
  getPickupHistory: jest.fn(),
}));

jest.mock("~/models/recruitment-result.server", () => ({
  getRecruitmentResult: jest.fn(),
  getRecruitmentResultComment: jest.fn(),
  getRecruitmentResults: jest.fn(async () => []),
  upsertRecruitmentResult: jest.fn(),
}));

jest.mock("~/domain/recruitment-result", () => ({
  createRecruitmentResultStudentsFromPickupHistory: jest.fn((history: { result: { tier3StudentIds: string[] }[] }) =>
    history.result.flatMap((trial) =>
      trial.tier3StudentIds.map((studentUid) => ({ studentUid, tier: 3, pickup: false })),
    ),
  ),
  getRecruitmentResultTrialFromPickupHistory: jest.fn((history: { result: { trial: number | null }[] }) => {
    const trials = history.result.map((trial) => trial.trial).filter((trial): trial is number => trial !== null);
    return trials.length > 0 ? Math.max(...trials) : null;
  }),
  getRecruitmentResultTier3CountFromPickupHistory: jest.fn((history: { result: { tier3Count: number }[] }) =>
    history.result.reduce((sum, trial) => sum + trial.tier3Count, 0),
  ),
  isRecordedRecruitmentResult: jest.fn(() => true),
  isValidOffPickupSelection:
    jest.requireActual<typeof import("~/domain/recruitment-result")>("~/domain/recruitment-result")
      .isValidOffPickupSelection,
  mergeEditableRecruitmentResultStudents: jest.fn(),
  resolveRecruitmentResultStudents: jest.fn(
    (
      students: { studentUid: string; tier: number; pickup: boolean }[],
      lookup: {
        allStudentsMap?: Record<string, { name: string; initialTier: number }>;
        group?: {
          recruitments: {
            pickup: boolean;
            recruitmentType?: string | null;
            student?: { uid: string; name?: string | null; initialTier?: number | null } | null;
          }[];
        } | null;
      },
    ) =>
      students
        .filter((student) => student.studentUid)
        .map((student) => {
          const groupRecruitment =
            lookup.group?.recruitments.find((recruitment) => recruitment.student?.uid === student.studentUid) ?? null;
          const studentInfo = lookup.allStudentsMap?.[student.studentUid] ?? groupRecruitment?.student;
          return {
            uid: student.studentUid,
            name: studentInfo?.name ?? student.studentUid,
            tier: studentInfo?.initialTier ?? student.tier,
            pickup:
              groupRecruitment?.recruitmentType === "given" ? false : (groupRecruitment?.pickup ?? student.pickup),
          };
        }),
  ),
}));

jest.mock("~/models/student", () => ({
  getAllStudents: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  ...jest.requireActual<typeof import("~/models/timeline-content.server")>("~/models/timeline-content.server"),
  getTimelineContentsByRecruitmentGroupUids: jest.fn(),
}));
jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContent: jest.fn(),
  // The rule's dates are tested with `timeline-dates.server`; here a group's pages keep the dates they are read with.
  getDatedRecruitmentGroupTimelineContents: jest.fn((...args: unknown[]) =>
    (
      jest.requireMock("~/models/recruitment-pages.server") as {
        getRecruitmentGroupTimelineContents: (...args: unknown[]) => unknown;
      }
    ).getRecruitmentGroupTimelineContents(...args),
  ),
}));

jest.mock("~/models/recruitment", () => ({
  getAllHistoricalRecruitmentGroups: jest.fn(),
  getRecruitmentGroupByUid: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));

const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetPickupHistory = getPickupHistory as jest.MockedFunction<typeof getPickupHistory>;
const mockedGetRecruitmentResult = getRecruitmentResult as jest.MockedFunction<typeof getRecruitmentResult>;
const mockedGetRecruitmentResultComment = getRecruitmentResultComment as jest.MockedFunction<
  typeof getRecruitmentResultComment
>;
const mockedMergeEditableRecruitmentResultStudents = mergeEditableRecruitmentResultStudents as jest.MockedFunction<
  typeof mergeEditableRecruitmentResultStudents
>;
const mockedUpsertRecruitmentResult = upsertRecruitmentResult as jest.MockedFunction<typeof upsertRecruitmentResult>;
const mockedGetAllStudents = getAllStudents as jest.MockedFunction<typeof getAllStudents>;
const mockedGetTimelineContentsByRecruitmentGroupUids =
  getTimelineContentsByRecruitmentGroupUids as jest.MockedFunction<typeof getTimelineContentsByRecruitmentGroupUids>;
const mockedGetTimelineContent = getTimelineContent as jest.MockedFunction<typeof getTimelineContent>;
const mockedGetAllHistoricalRecruitmentGroups = getAllHistoricalRecruitmentGroups as unknown as jest.MockedFunction<
  (...args: unknown[]) => Promise<unknown[]>
>;
const mockedGetRecruitmentGroupByUid = getRecruitmentGroupByUid as unknown as jest.MockedFunction<
  (...args: unknown[]) => Promise<unknown | null>
>;

const env = {
  HYPERDRIVE: { connectionString: "postgres://test" },
} as unknown as Env;

function createGroup(uid: string, startAt: string) {
  return {
    uid,
    startAt,
    endAt: null,
    contentType: "event",
    contentUid: uid,
    recruitmentType: "usual",
    recruitments: [
      {
        recruitmentType: "usual",
        pickup: true,
        rerun: false,
        since: startAt,
        until: null,
        studentName: "스즈미(매지컬)",
        student: {
          uid: "10129",
          name: "스즈미(매지컬)",
          attackType: "explosive",
          defenseType: "light",
          role: "striker",
          schaleDbId: null,
          initialTier: 3,
          releaseAt: null,
          archiveAt: null,
        },
      },
    ],
  };
}

// The call-charge recruitment system starts with this timeline content.
const CALL_CHARGE_ANCHOR_START_AT = "2026-11-10T02:00:00.000Z";

beforeEach(() => {
  mockedGetTimelineContent.mockResolvedValue({
    uid: "pandemonium-cruise",
    startAt: CALL_CHARGE_ANCHOR_START_AT,
  } as Awaited<ReturnType<typeof getTimelineContent>>);
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe("pickup history editor state helpers", () => {
  it("derives visible tier3 students without mutating the preserved selection buffer", () => {
    const selectedStudentUids = ["hina", "aru", "mika"];

    expect(getVisibleTier3StudentUids(selectedStudentUids, 1)).toEqual(["hina"]);
    expect(selectedStudentUids).toEqual(["hina", "aru", "mika"]);
    expect(getVisibleTier3StudentUids(selectedStudentUids, 4)).toEqual(["hina", "aru", "mika"]);
    expect(getVisibleTier3StudentUids(selectedStudentUids, 0)).toEqual([]);
  });

  it("only initializes count-only mode for non-zero counts with no student names", () => {
    expect(shouldSkipTier3StudentListInitially(5, [])).toBe(true);
    expect(shouldSkipTier3StudentListInitially(5, ["hina", "aru", "mika"])).toBe(false);
    expect(shouldSkipTier3StudentListInitially(0, [])).toBe(false);
  });
});

describe("pickup history editor 픽업 외 choice", () => {
  it("keeps each draw's choice when a draw is removed, even between draws of the same student", () => {
    expect(reconcileOffPickupFlags(["neru", "neru", "hina"], [false, true, false], ["neru", "hina"], 0)).toEqual([
      true,
      false,
    ]);
  });

  it("starts an added draw as 픽업 and keeps the others", () => {
    expect(reconcileOffPickupFlags(["neru"], [true], ["neru", "neru"])).toEqual([true, false]);
  });

  it("starts every draw as 픽업 when the list is replaced", () => {
    expect(reconcileOffPickupFlags(["neru", "hina"], [true, false], ["hina", "neru"])).toEqual([false, false]);
  });

  it("rejects a 픽업 외 choice on a student that is not a pickup student of the recruitment", async () => {
    mockedGetRecruitmentGroupByUid.mockResolvedValue(createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z"));
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      { uid: "content-decagrammaton-armed", name: "데카그라마톤 무장", recruitmentGroupUid: "decagrammaton-armed" },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    await expect(
      action({
        context: { cloudflare: { env } },
        request: new Request("https://mollulog.net/@sensei/pickups/edit/new", {
          method: "POST",
          body: JSON.stringify({
            eventUid: "decagrammaton-armed",
            result: [{ trial: 100, tier3Count: 1, tier3StudentIds: ["10000"], tier3StudentOffPickup: [true] }],
            exchangedStudentIds: [],
          }),
        }),
        params: { username: "@sensei", id: "new" },
      } as never),
    ).rejects.toMatchObject({
      data: { error: { code: "pickup_history.off_pickup_student_invalid" } },
      init: { status: 400 },
    });
    expect(mockedUpsertRecruitmentResult).not.toHaveBeenCalled();
  });
});

describe("pickup history editor loader", () => {
  it("builds the selectable pickup list from historical recruitment groups", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("magical-heavy-caliber", "2026-03-10T02:00:00Z");
    const recentGroup = createGroup("gojinraigou-rerun", "2026-05-12T02:00:00Z");
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup, recentGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "magical-heavy-caliber",
        name: "마법소녀 이벤트",
        recruitmentGroupUid: "magical-heavy-caliber",
      },
      {
        uid: "gojinraigou-rerun",
        name: "고진뢰황 복각",
        recruitmentGroupUid: "gojinraigou-rerun",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(mockedGetAllHistoricalRecruitmentGroups).toHaveBeenCalledWith(env);
    expect(result.events.map((event: { uid: string }) => event.uid)).toEqual([
      "gojinraigou-rerun",
      "magical-heavy-caliber",
    ]);
    expect(result.events.every((event: { exchangeable: boolean }) => event.exchangeable)).toBe(true);
  });

  it("shows the shop event's logo for a group whose first row has no content_uid", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-07-01T00:00:00.000Z").getTime());

    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([
      createGroup("group-854-malkuth", "2026-06-09T02:00:00Z"),
      createGroup("group-2-ex-3-1", "2026-06-16T02:00:00Z"),
    ]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "steel-continent-malkuth",
        name: "강철의 대륙 말쿠트",
        recruitmentGroupUid: "group-854-malkuth",
        contentUid: null,
        shopContentUid: "854",
      },
      {
        uid: "mainstory-s2-ex-3-1",
        name: "메인 스토리",
        recruitmentGroupUid: "group-2-ex-3-1",
        contentUid: "2-ex-3-1",
        shopContentUid: "863",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(
      result.events.map((event: { uid: string; logoContentUid: string | null }) => [event.uid, event.logoContentUid]),
    ).toEqual(
      expect.arrayContaining([
        ["group-854-malkuth", "854"],
        ["group-2-ex-3-1", "2-ex-3-1"],
      ]),
    );
  });

  it("offers no recruitment point exchange for recruitments of the call-charge system", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-25T00:00:00.000Z").getTime());

    const legacyGroup = createGroup("before-call-charge", "2026-11-03T02:00:00Z");
    const callChargeGroup = createGroup("call-charge", CALL_CHARGE_ANCHOR_START_AT);
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([legacyGroup, callChargeGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-before",
        name: "이전 모집",
        startAt: "2026-11-03T02:00:00Z",
        recruitmentGroupUid: "before-call-charge",
      },
      {
        uid: "content-after",
        name: "신규 모집",
        startAt: CALL_CHARGE_ANCHOR_START_AT,
        recruitmentGroupUid: "call-charge",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(
      Object.fromEntries(
        result.events.map((event: { uid: string; exchangeable: boolean }) => [event.uid, event.exchangeable]),
      ),
    ).toEqual({ "before-call-charge": true, "call-charge": false });
  });

  it("collapses a group shared by two events into one option with joined names", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-25T00:00:00.000Z").getTime());

    const sharedGroup = createGroup("shared-group", "2026-11-10T02:00:00Z");
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([sharedGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "event-b",
        name: "이벤트B",
        recruitmentGroupUid: "shared-group",
        startAt: "2026-11-12T02:00:00.000Z",
        isSpoiler: false,
      },
      {
        uid: "event-a",
        name: "이벤트A",
        recruitmentGroupUid: "shared-group",
        startAt: "2026-11-10T02:00:00.000Z",
        isSpoiler: false,
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(result.events.map((event: { uid: string; name: string }) => ({ uid: event.uid, name: event.name }))).toEqual(
      [{ uid: "shared-group", name: "이벤트A / 이벤트B" }],
    );
  });

  it("keeps given students out of exchangeable pickup candidates", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    historicalGroup.recruitments.push({
      ...historicalGroup.recruitments[0],
      recruitmentType: "given",
      studentName: "토키(무장)",
      student: {
        ...historicalGroup.recruitments[0].student,
        uid: "16019",
        name: "토키(무장)",
        initialTier: 1,
      },
    });
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(result.events[0].recruitments).toEqual([
      {
        student: { uid: "10129", name: "스즈미(매지컬)" },
        pickup: true,
        recruitmentType: "usual",
      },
      {
        student: { uid: "16019", name: "토키(무장)" },
        pickup: true,
        recruitmentType: "given",
      },
    ]);
  });

  it("keeps an explicitly saved zero-tier3 recruitment result empty when editing", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue({
      uid: "result-zero-tier3",
      userId: 1,
      recruitmentGroupUid: "decagrammaton-armed",
      contentUid: "content-decagrammaton-armed",
      completedAt: "2026-05-26T02:00:00.000Z",
      recruitedStudents: [],
      exchangedStudents: [],
      trial: 100,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-05-26T02:00:00.000Z",
      updatedAt: "2026-05-26T02:00:00.000Z",
    });
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/result-zero-tier3"),
      params: { username: "@sensei", id: "result-zero-tier3" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(result.currentPickupHistory?.result).toEqual([
      {
        trial: 100,
        tier3Count: 0,
        tier3StudentIds: [],
        tier3StudentOffPickup: [],
      },
    ]);
  });

  it("does not count stored tier drift for a given student as an editable tier3 result", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    historicalGroup.recruitments.push({
      ...historicalGroup.recruitments[0],
      recruitmentType: "given",
      studentName: "토키(무장)",
      student: {
        ...historicalGroup.recruitments[0].student,
        uid: "16019",
        name: "토키(무장)",
        initialTier: 1,
      },
    });
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue({
      uid: "result-with-given",
      userId: 1,
      recruitmentGroupUid: "decagrammaton-armed",
      contentUid: "content-decagrammaton-armed",
      completedAt: "2026-05-26T02:00:00.000Z",
      recruitedStudents: [
        { studentUid: "10129", tier: 3, pickup: true },
        { studentUid: "10129", tier: 3, pickup: true },
        { studentUid: "16019", tier: 3, pickup: true },
      ],
      exchangedStudents: [],
      trial: 100,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-05-26T02:00:00.000Z",
      updatedAt: "2026-05-26T02:00:00.000Z",
    });
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([
      {
        uid: "10129",
        name: "스즈미(매지컬)",
        familyName: null,
        altNames: [],
        school: "trinity",
        initialTier: 3,
        order: 1,
        attackType: Attack.Explosive,
        defenseType: Defense.Light,
        position: "front",
        tacticRole: "attacker",
        birthday: "0000-01-01",
        role: "striker",
        equipments: [],
        weaponType: null,
        released: true,
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/result-with-given"),
      params: { username: "@sensei", id: "result-with-given" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(result.currentPickupHistory?.result).toEqual([
      {
        trial: 100,
        tier3Count: 2,
        tier3StudentIds: ["10129", "10129"],
        tier3StudentOffPickup: [false, false],
      },
    ]);
  });

  it("pairs each stored 픽업 외 flag with its own draw and saves it back unchanged", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    historicalGroup.recruitments.push({
      ...historicalGroup.recruitments[0],
      recruitmentType: "given",
      studentName: "토키(무장)",
      student: {
        ...historicalGroup.recruitments[0].student,
        uid: "16019",
        name: "토키(무장)",
        initialTier: 1,
      },
    });
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue({
      uid: "result-with-given",
      userId: 1,
      recruitmentGroupUid: "decagrammaton-armed",
      contentUid: "content-decagrammaton-armed",
      completedAt: "2026-05-26T02:00:00.000Z",
      recruitedStudents: [
        { studentUid: "16019", tier: 3, pickup: true },
        { studentUid: "10129", tier: 3, pickup: true },
        { studentUid: "10129", tier: 3, pickup: false, offPickup: true },
      ],
      exchangedStudents: [],
      trial: 100,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-05-26T02:00:00.000Z",
      updatedAt: "2026-05-26T02:00:00.000Z",
    });
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([
      {
        uid: "10129",
        name: "스즈미(매지컬)",
        familyName: null,
        altNames: [],
        school: "trinity",
        initialTier: 3,
        order: 1,
        attackType: Attack.Explosive,
        defenseType: Defense.Light,
        position: "front",
        tacticRole: "attacker",
        birthday: "0000-01-01",
        role: "striker",
        equipments: [],
        weaponType: null,
        released: true,
      },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/result-with-given"),
      params: { username: "@sensei", id: "result-with-given" },
    } as never);
    if (result instanceof Response) {
      throw new Error(`Expected pickup history editor data, got redirect to ${result.headers.get("Location")}`);
    }

    expect(result.currentPickupHistory?.result).toEqual([
      {
        trial: 100,
        tier3Count: 2,
        tier3StudentIds: ["10129", "10129"],
        tier3StudentOffPickup: [false, true],
      },
    ]);
    const history = result.currentPickupHistory;
    if (!history) throw new Error("Expected the stored record");
    const actualDomain =
      jest.requireActual<typeof import("~/domain/recruitment-result")>("~/domain/recruitment-result");
    expect(
      actualDomain.createRecruitmentResultStudentsFromPickupHistory(
        { result: history.result.map((trial) => ({ ...trial, trial: trial.trial ?? 0 })) },
        new Set(["10129"]),
      ),
    ).toEqual([
      { studentUid: "10129", tier: 3, pickup: true },
      { studentUid: "10129", tier: 3, pickup: false, offPickup: true },
    ]);
  });

  it("rejects given students submitted as exchange students", async () => {
    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    historicalGroup.recruitments.push({
      ...historicalGroup.recruitments[0],
      recruitmentType: "given",
      studentName: "토키(무장)",
      student: {
        ...historicalGroup.recruitments[0].student,
        uid: "16019",
        name: "토키(무장)",
        initialTier: 1,
      },
    });
    mockedGetRecruitmentGroupByUid.mockResolvedValue(historicalGroup);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    await expect(
      action({
        context: { cloudflare: { env } },
        request: new Request("https://mollulog.net/@sensei/pickups/edit/new", {
          method: "POST",
          body: JSON.stringify({
            eventUid: "decagrammaton-armed",
            result: [{ trial: 200, tier3Count: 0, tier3StudentIds: [] }],
            exchangedStudentIds: ["16019"],
          }),
        }),
        params: { username: "@sensei", id: "new" },
      } as never),
    ).rejects.toMatchObject({
      type: "DataWithResponseInit",
      data: {
        error: {
          code: "pickup_history.exchange_student_invalid",
          details: {
            recruitmentGroupUid: "decagrammaton-armed",
            studentUid: "16019",
          },
        },
      },
      init: { status: 400 },
    });
    expect(mockedUpsertRecruitmentResult).not.toHaveBeenCalled();
  });

  it("rejects exchange students for a recruitment of the call-charge system", async () => {
    mockedGetRecruitmentGroupByUid.mockResolvedValue(createGroup("call-charge", CALL_CHARGE_ANCHOR_START_AT));
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      { uid: "content-after", name: "신규 모집", recruitmentGroupUid: "call-charge" },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    await expect(
      action({
        context: { cloudflare: { env } },
        request: new Request("https://mollulog.net/@sensei/pickups/edit/new", {
          method: "POST",
          body: JSON.stringify({
            eventUid: "call-charge",
            result: [{ trial: 200, tier3Count: 0, tier3StudentIds: [] }],
            exchangedStudentIds: ["10129"],
          }),
        }),
        params: { username: "@sensei", id: "new" },
      } as never),
    ).rejects.toMatchObject({
      data: { error: { code: "pickup_history.exchange_unavailable" } },
      init: { status: 400 },
    });
    expect(mockedUpsertRecruitmentResult).not.toHaveBeenCalled();
  });

  it("saves explicit tier3 count even when tier3 student names are omitted", async () => {
    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    mockedGetRecruitmentGroupByUid.mockResolvedValue(historicalGroup);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    await action({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new", {
        method: "POST",
        body: JSON.stringify({
          eventUid: "decagrammaton-armed",
          result: [{ trial: 100, tier3Count: 3, tier3StudentIds: [] }],
          exchangedStudentIds: [],
        }),
      }),
      params: { username: "@sensei", id: "new" },
    } as never);

    expect(mockedUpsertRecruitmentResult).toHaveBeenCalledWith(
      env,
      1,
      expect.objectContaining({
        tier3Count: 3,
        recruitedStudents: [],
      }),
    );
  });

  it.each([
    ["/utils/pyroxene", "/utils/pyroxene"],
    ["https://evil.example/", "/my?path=pickups"],
    ["//evil.example/", "/my?path=pickups"],
    [undefined, "/my?path=pickups"],
  ])("returns to %s after saving only when it is a path on this site", async (returnTo, location) => {
    mockedGetRecruitmentGroupByUid.mockResolvedValue(createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z"));
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    const response = (await action({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new", {
        method: "POST",
        body: JSON.stringify({
          eventUid: "decagrammaton-armed",
          result: [{ trial: 100, tier3Count: 0, tier3StudentIds: [] }],
          exchangedStudentIds: [],
          returnTo,
        }),
      }),
      params: { username: "@sensei", id: "new" },
    } as never)) as Response;

    expect(response.headers.get("Location")).toBe(location);
  });

  it("preserves existing non-tier3 recruited students when editing an existing result", async () => {
    const historicalGroup = createGroup("decagrammaton-armed", "2026-05-26T02:00:00Z");
    historicalGroup.recruitments.push({
      ...historicalGroup.recruitments[0],
      recruitmentType: "given",
      studentName: "토키(무장)",
      student: {
        ...historicalGroup.recruitments[0].student,
        uid: "16019",
        name: "토키(무장)",
        initialTier: 1,
      },
    });
    mockedGetRecruitmentGroupByUid.mockResolvedValue(historicalGroup);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    const existingResult: NonNullable<Awaited<ReturnType<typeof getRecruitmentResult>>> = {
      uid: "result-with-given",
      userId: 1,
      recruitmentGroupUid: "decagrammaton-armed",
      contentUid: "content-decagrammaton-armed",
      completedAt: "2026-05-26T02:00:00.000Z",
      recruitedStudents: [{ studentUid: "16019", tier: 3, pickup: true }],
      exchangedStudents: [],
      trial: 100,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-05-26T02:00:00.000Z",
      updatedAt: "2026-05-26T02:00:00.000Z",
    };
    mockedGetRecruitmentResult.mockResolvedValue(existingResult);
    mockedMergeEditableRecruitmentResultStudents.mockReturnValue([
      { studentUid: "16019", tier: 1, pickup: false },
      { studentUid: "10129", tier: 3, pickup: true },
      { studentUid: "10129", tier: 3, pickup: true },
    ]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      {
        uid: "content-decagrammaton-armed",
        name: "데카그라마톤 무장",
        recruitmentGroupUid: "decagrammaton-armed",
      },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);

    await action({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/result-with-given", {
        method: "POST",
        body: JSON.stringify({
          eventUid: "decagrammaton-armed",
          result: [{ trial: 100, tier3Count: 2, tier3StudentIds: ["10129", "10129"] }],
          exchangedStudentIds: [],
        }),
      }),
      params: { username: "@sensei", id: "result-with-given" },
    } as never);

    const mergeCall = mockedMergeEditableRecruitmentResultStudents.mock.calls[0]?.[0];
    expect(mergeCall).toMatchObject({
      existingStudents: existingResult.recruitedStudents,
      history: { result: [{ trial: 100, tier3Count: 2, tier3StudentIds: ["10129", "10129"] }] },
      lookup: { group: historicalGroup },
      studentInitialTiers: { "10129": 3, "16019": 1 },
    });
    expect(mergeCall?.pickupStudentUids).toEqual(new Set(["10129"]));
    expect(mockedUpsertRecruitmentResult).toHaveBeenCalledWith(
      env,
      1,
      expect.objectContaining({
        recruitedStudents: [
          { studentUid: "16019", tier: 1, pickup: false },
          { studentUid: "10129", tier: 3, pickup: true },
          { studentUid: "10129", tier: 3, pickup: true },
        ],
      }),
    );
  });

  it("fails loudly when a historical recruitment group has no timeline content row", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    const historicalGroup = createGroup("magical-heavy-caliber", "2026-03-10T02:00:00Z");
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([historicalGroup]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);

    await expect(
      loader({
        context: { cloudflare: { env } },
        request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
        params: { username: "@sensei", id: "new" },
      } as never),
    ).rejects.toMatchObject({
      type: "DataWithResponseInit",
      data: {
        error: {
          code: "pickup_history.timeline_content_missing",
          details: {
            recruitmentGroupUids: ["magical-heavy-caliber"],
          },
        },
      },
      init: { status: 500 },
    });
  });
});

describe("pickup history editor loader for a group a GL banner confirms from a forecast period", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("offers the group under its period's page, which names no group in recruitment_group_uid", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-05-27T00:00:00.000Z").getTime());

    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([
      createGroup("period-confirmed-group", "2026-03-10T02:00:00Z"),
    ]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue(null);
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetPickupHistory.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([]);
    jest.mocked(getRecruitmentGroupTimelineContents).mockResolvedValueOnce(
      new Map([
        [
          "period-confirmed-group",
          [
            {
              uid: "period-page",
              name: "예정 이벤트",
              contentType: "event",
              startAt: "2026-03-10T02:00:00Z",
              recruitmentGroupUid: null,
              isSpoiler: false,
            },
          ],
        ],
      ]) as never,
    );

    const result = await loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/new"),
      params: { username: "@sensei", id: "new" },
    } as never);

    expect(getRecruitmentGroupTimelineContents).toHaveBeenCalledWith(env, ["period-confirmed-group"], {
      ctx: undefined,
    });
    expect((result as { events: { uid: string; name: string }[] }).events).toEqual([
      expect.objectContaining({ uid: "period-confirmed-group", name: "예정 이벤트" }),
    ]);
  });
});

describe("pickup history editor loader 픽업 외 모집 가능 students", () => {
  async function loadStoredRecord(withBaqlRows: boolean, listedUid: string) {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-25T00:00:00.000Z").getTime());

    const group = createGroup("fes-group", "2026-11-17T02:00:00Z");
    group.recruitmentType = "fes";
    if (withBaqlRows) {
      group.recruitments.push(
        baqlPoolOnlyRecruitment(
          "k",
          "2026-11-17T02:00:00Z",
          "2026-11-24T02:00:00Z",
        ) as unknown as (typeof group.recruitments)[number],
      );
    }
    mockedGetAllHistoricalRecruitmentGroups.mockResolvedValue([group]);
    mockedGetActiveSensei.mockResolvedValue({
      id: 1,
      uid: "sensei-1",
      username: "sensei",
    } as Awaited<ReturnType<typeof getActiveSensei>>);
    mockedGetRecruitmentResult.mockResolvedValue({
      uid: "result-fes",
      userId: 1,
      recruitmentGroupUid: "fes-group",
      contentUid: "fes-event",
      completedAt: "2026-11-18T02:00:00.000Z",
      // The student catalog does not list "k", and the stored tier drifted: its tier comes from the group's student.
      recruitedStudents: [{ studentUid: "k", tier: 2, pickup: false }],
      exchangedStudents: [],
      trial: 100,
      rawResult: null,
      commentPostUid: null,
      createdAt: "2026-11-18T02:00:00.000Z",
      updatedAt: "2026-11-18T02:00:00.000Z",
    });
    mockedGetRecruitmentResultComment.mockResolvedValue(null);
    mockedGetAllStudents.mockResolvedValue([]);
    mockedGetTimelineContentsByRecruitmentGroupUids.mockResolvedValue([
      { uid: "fes-event", name: "페스", recruitmentGroupUid: "fes-group" },
    ] as Awaited<ReturnType<typeof getTimelineContentsByRecruitmentGroupUids>>);
    jest
      .mocked(getPostgresConfirmedRecruitmentGroupRows)
      .mockImplementation(confirmedRowsFor(["fes-event"], { "fes-event:fes-group": [listedUid] }));
    jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([poolStudent("k")]);

    return loader({
      context: { cloudflare: { env } },
      request: new Request("https://mollulog.net/@sensei/pickups/edit/result-fes"),
      params: { username: "@sensei", id: "result-fes" },
    } as never);
  }

  it.each([
    ["present", true],
    ["absent", false],
  ])("resolves a stored student from the group's list, with BAQL's pool-only rows %s", async (_label, withBaqlRows) => {
    const result = await loadStoredRecord(withBaqlRows, "k");
    if (result instanceof Response) throw new Error("Expected pickup history editor data");

    expect(result.currentPickupHistory?.result).toEqual([
      { trial: 100, tier3Count: 1, tier3StudentIds: ["k"], tier3StudentOffPickup: [false] },
    ]);
  });

  it("fails when a list names a student BAQL does not have", async () => {
    await expect(loadStoredRecord(false, "x")).rejects.toThrow(
      "non-pickup student x of recruitment group fes-group is not a BAQL student",
    );
  });
});
