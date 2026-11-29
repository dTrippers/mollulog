import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getPostgresConfirmedRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { readNonPickupStudentLists, showRecruitmentGroups } from "~/models/non-pickup-students.server";
import { getRecruitmentPoolStudents, type RecruitmentGroup } from "~/models/recruitment";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
}));
jest.mock("~/models/recruitment", () => ({ getRecruitmentPoolStudents: jest.fn() }));

const env = {} as Env;
const rows = jest.mocked(getPostgresConfirmedRecruitmentGroupRows);
const poolStudents = jest.mocked(getRecruitmentPoolStudents);
const kei = {
  uid: "10135",
  name: "케이",
  initialTier: 3,
  attackType: "mystic",
  defenseType: "composite",
  role: "striker",
  releaseAt: null,
  archiveAt: null,
  recruitments: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  poolStudents.mockResolvedValue([kei] as never);
});

describe("readNonPickupStudentLists", () => {
  it("gives a page's row list, and the merged lists of a group's rows", async () => {
    rows.mockResolvedValue([
      { id: 1, timelineContentUid: "a", recruitmentGroupUid: "g", nonPickupStudentUids: ["10135"] },
      { id: 2, timelineContentUid: "b", recruitmentGroupUid: "g", nonPickupStudentUids: null },
    ]);

    const lists = await readNonPickupStudentLists(env, ["g"]);

    expect(lists.ofTimelineContent("a", "g")).toEqual(["10135"]);
    expect(lists.ofTimelineContent("b", "g")).toBeNull();
    expect(lists.ofRecruitmentGroup("g")).toEqual(["10135"]);
    expect(lists.ofRecruitmentGroup("other")).toBeNull();
    expect([...lists.students.keys()]).toEqual(["10135"]);
  });

  it("fails for a page that names a group without a row", async () => {
    rows.mockResolvedValue([]);

    const lists = await readNonPickupStudentLists(env, ["g"]);

    expect(() => lists.ofTimelineContent("a", "g")).toThrow(
      "timeline content a names recruitment group g without a timeline_content_recruitment_groups row",
    );
  });

  it("reads no BAQL students when no row lists any", async () => {
    rows.mockResolvedValue([{ id: 1, timelineContentUid: "a", recruitmentGroupUid: "g", nonPickupStudentUids: null }]);

    await readNonPickupStudentLists(env, ["g"]);

    expect(poolStudents).not.toHaveBeenCalled();
  });

  it("propagates a failure to read BAQL's students", async () => {
    rows.mockResolvedValue([{ id: 1, timelineContentUid: "a", recruitmentGroupUid: "g", nonPickupStudentUids: ["1"] }]);
    poolStudents.mockRejectedValue(new Error("BAQL down"));

    await expect(readNonPickupStudentLists(env, ["g"])).rejects.toThrow("BAQL down");
  });
});

describe("showRecruitmentGroups", () => {
  const baqlPoolOnly = {
    recruitmentType: "fes",
    pickup: false,
    rerun: true,
    since: "2026-11-17T02:00:00Z",
    until: "2026-11-24T02:00:00Z",
    studentName: "케이",
    student: { uid: "10135" },
  };
  const group = (recruitments: unknown[]) =>
    ({
      uid: "g",
      recruitmentType: "fes",
      startAt: "2026-11-17T02:00:00Z",
      endAt: "2026-11-24T02:00:00Z",
      recruitments,
    }) as unknown as RecruitmentGroup;

  it.each([
    ["present", [baqlPoolOnly]],
    ["absent", []],
  ])("shows a group's list once when BAQL's pool-only rows are %s", async (_, recruitments) => {
    rows.mockResolvedValue([
      { id: 1, timelineContentUid: "a", recruitmentGroupUid: "g", nonPickupStudentUids: ["10135"] },
    ]);

    const [shown] = await showRecruitmentGroups(env, [group(recruitments)]);

    expect(shown.recruitments.map((recruitment) => recruitment.student?.uid)).toEqual(["10135"]);
  });

  it("reads nothing for no group", async () => {
    expect(await showRecruitmentGroups(env, [])).toEqual([]);
    expect(rows).not.toHaveBeenCalled();
  });
});
