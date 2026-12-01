import { describe, expect, it } from "@jest/globals";
import {
  mergeNonPickupStudentLists,
  UnknownNonPickupStudentError,
  withNonPickupStudents,
} from "~/domain/non-pickup-students";
import { resolveRecruitmentResultStudents } from "~/domain/recruitment-result";
import { buildRecruitmentPoolSnapshotFromBaql } from "~/domain/recruitment-simulator";
import type { RecruitmentGroup, RecruitmentPoolStudent } from "~/models/recruitment";

const period = { since: "2026-11-17T02:00:00Z", until: "2026-11-24T02:00:00Z" };

function student(uid: string, name: string, initialTier = 3) {
  return {
    uid,
    name,
    initialTier,
    attackType: "mystic",
    defenseType: "composite",
    role: "striker",
    releaseAt: "2024-01-01T00:00:00Z",
    archiveAt: null,
  };
}

const featured = {
  recruitmentType: "fes",
  pickup: true,
  rerun: false,
  ...period,
  studentName: "이부키(수영복)",
  student: { ...student("20060", "이부키(수영복)"), schaleDbId: "20060" },
};
const given = {
  recruitmentType: "given",
  pickup: false,
  rerun: false,
  ...period,
  studentName: "배포 학생",
  student: { ...student("16019", "배포 학생", 1), schaleDbId: null },
};
// A student a group already lists as 픽업 외 모집 가능, as `withNonPickupStudents` shows it.
const listedBefore = {
  recruitmentType: "fes",
  pickup: false,
  rerun: true,
  ...period,
  studentName: "케이",
  student: { ...student("10135", "케이"), schaleDbId: "10135" },
};

function group(recruitments: unknown[]): RecruitmentGroup {
  return {
    uid: "5-5th-fes",
    contentType: null,
    contentUid: null,
    startAt: period.since,
    endAt: period.until,
    recruitmentType: "fes",
    recruitments,
  } as unknown as RecruitmentGroup;
}

const students = new Map<string, RecruitmentPoolStudent>(
  [student("10135", "케이"), student("10134", "아리스(무장)")].map(
    (value) => [value.uid, { ...value, recruitments: [{ recruitmentType: "fes" }] }] as never,
  ),
);

// `withNonPickupStudents` also takes a group that already holds a list; the new list takes its place.
const alreadyListed = group([featured, given, listedBefore]);
const notListed = group([featured, given]);

describe("withNonPickupStudents", () => {
  it.each([
    ["a group that already holds a list", alreadyListed],
    ["a group without one", notListed],
  ])("shows a link row's list after the group's other recruitments, for %s", (_, shownGroup) => {
    const shown = withNonPickupStudents(shownGroup, ["10134", "10135"], students);

    expect(shown.recruitments.map((recruitment) => recruitment.student?.uid)).toEqual([
      "20060",
      "16019",
      "10134",
      "10135",
    ]);
    expect(shown.recruitments.slice(2)).toEqual([
      {
        recruitmentType: "fes",
        pickup: false,
        rerun: true,
        ...period,
        studentName: "아리스(무장)",
        student: student("10134", "아리스(무장)"),
      },
      {
        recruitmentType: "fes",
        pickup: false,
        rerun: true,
        ...period,
        studentName: "케이",
        student: student("10135", "케이"),
      },
    ]);
  });

  it.each([
    ["a group that already holds a list", alreadyListed],
    ["a group without one", notListed],
  ])("shows no 픽업 외 모집 가능 student for a link row without a list, for %s", (_, shownGroup) => {
    expect(withNonPickupStudents(shownGroup, null, new Map()).recruitments).toEqual([featured, given]);
  });

  it("fails when a listed uid names no BAQL student", () => {
    expect(() => withNonPickupStudents(notListed, ["99999"], students)).toThrow(UnknownNonPickupStudentError);
  });
});

describe("mergeNonPickupStudentLists", () => {
  it("merges the rows of a group in row order, each student once", () => {
    expect(mergeNonPickupStudentLists([["a", "b"], null, ["b", "c"]])).toEqual(["a", "b", "c"]);
  });

  it("is null when no row lists any student", () => {
    expect(mergeNonPickupStudentLists([null, null])).toBeNull();
    expect(mergeNonPickupStudentLists([])).toBeNull();
  });
});

describe("recruitment simulator pool", () => {
  it.each([
    ["a group that already holds a list", alreadyListed],
    ["a group without one", notListed],
  ])("draws a listed student from the ★3 pool, for %s", (_, shownGroup) => {
    const snapshot = buildRecruitmentPoolSnapshotFromBaql({
      recruitmentGroup: withNonPickupStudents(shownGroup, ["10135"], students),
      students: [],
    });

    expect(snapshot.pickupStudents.map((value) => value.uid)).toEqual(["20060"]);
    expect(snapshot.nonPickupStudentsByTier.tier3.map((value) => value.uid)).toEqual(["10135", "20060"]);
  });

  it("leaves a group's earlier list out of the pool when the link row has no list", () => {
    const snapshot = buildRecruitmentPoolSnapshotFromBaql({
      recruitmentGroup: withNonPickupStudents(alreadyListed, null, students),
      students: [],
    });

    expect(snapshot.nonPickupStudentsByTier.tier3.map((value) => value.uid)).toEqual(["20060"]);
  });
});

describe("recruitment record pickup", () => {
  const stored = [{ studentUid: "10135", tier: 3, pickup: true }];

  it.each([
    ["a group that already holds a list", alreadyListed],
    ["a group without one", notListed],
  ])("reads a listed student as no pickup, for %s", (_, shownGroup) => {
    const [resolved] = resolveRecruitmentResultStudents(stored, {
      poolStudentsMap: students,
      group: withNonPickupStudents(shownGroup, ["10135"], students),
    });

    expect(resolved).toMatchObject({ uid: "10135", pickup: false });
  });
});
