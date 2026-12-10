import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  getPostgresProvisionalFavoriteGroups,
  movePostgresProvisionalFavorites,
} from "~/db/postgres/favorite-students";
import { getProvisionalRecruitmentStudentKey } from "~/domain/recruitment-identity";
import { getAllHistoricalRecruitmentGroupsOrThrow } from "~/models/recruitment";
import { readPageRecruitments } from "~/models/recruitment-pages.server";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";

jest.mock("~/db/postgres/favorite-students", () => ({
  getPostgresProvisionalFavoriteGroups: jest.fn(),
  movePostgresProvisionalFavorites: jest.fn(),
}));

jest.mock("~/models/recruitment", () => ({
  getAllHistoricalRecruitmentGroupsOrThrow: jest.fn(),
}));

jest.mock("~/models/recruitment-pages.server", () => ({
  readPageRecruitments: jest.fn(),
  // The page's periods, flattened: each test's page holds its recruitments in one forecast period.
  pageRecruitmentList: jest.fn((page: { periods: { recruitments: unknown[] }[] } | undefined) =>
    page ? page.periods.flatMap((period) => period.recruitments) : [],
  ),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getTimelineContentsByUids: jest.fn(),
}));

const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn(() => mockLogger) }));

import {
  decideProvisionalFavorite,
  migrateProvisionalFavorites,
  StrandedProvisionalFavoritesError,
} from "~/models/provisional-favorite-migration.server";

const mockedGroups = getPostgresProvisionalFavoriteGroups as jest.MockedFunction<
  typeof getPostgresProvisionalFavoriteGroups
>;
const mockedMove = movePostgresProvisionalFavorites as jest.MockedFunction<typeof movePostgresProvisionalFavorites>;
const mockedRecruitmentGroups = getAllHistoricalRecruitmentGroupsOrThrow as jest.MockedFunction<
  typeof getAllHistoricalRecruitmentGroupsOrThrow
>;
const mockedReadPages = readPageRecruitments as jest.MockedFunction<typeof readPageRecruitments>;
const mockedContents = getTimelineContentsByUids as jest.MockedFunction<typeof getTimelineContentsByUids>;

const env = {} as Env;
const NAME = "시미코(매지컬)";
const KEY = getProvisionalRecruitmentStudentKey(NAME);

const named = (studentName: string) => ({ student: null, studentName });
const linked = (uid: string, studentName: string) => ({ student: { uid }, studentName });

describe("decideProvisionalFavorite", () => {
  it("keeps favorites while the content still shows the name without a student", () => {
    expect(decideProvisionalFavorite(KEY, [named(NAME), linked("10000", "아루")])).toEqual({ kind: "pending" });
  });

  it("moves favorites to the one student BAQL links under the name", () => {
    expect(decideProvisionalFavorite(KEY, [linked("10155", NAME), linked("10155", NAME)])).toEqual({
      kind: "move",
      targetUid: "10155",
    });
  });

  it("matches the name as the key normalizes it", () => {
    expect(decideProvisionalFavorite(KEY, [linked("10155", ` ${NAME} `)])).toEqual({
      kind: "move",
      targetUid: "10155",
    });
  });

  it("leaves favorites no student takes over to an operator", () => {
    expect(decideProvisionalFavorite(KEY, [linked("26004", "シミコ(マジカル)")])).toEqual({
      kind: "stranded",
      reason: "no_student_match",
    });
    expect(decideProvisionalFavorite(KEY, [linked("10155", NAME), linked("10156", NAME)])).toEqual({
      kind: "stranded",
      reason: "ambiguous_student_match",
    });
    expect(decideProvisionalFavorite(KEY, undefined)).toEqual({ kind: "stranded", reason: "no_page" });
  });
});

describe("migrateProvisionalFavorites", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRecruitmentGroups.mockResolvedValue([]);
    mockedContents.mockResolvedValue([]);
    mockedReadPages.mockResolvedValue(new Map());
    mockedMove.mockResolvedValue({ removedDuplicates: 1, moved: 13 });
  });

  it("reads nothing else when no favorite has a provisional key", async () => {
    mockedGroups.mockResolvedValue([]);

    await migrateProvisionalFavorites(env);

    expect(mockedContents).not.toHaveBeenCalled();
    expect(mockedRecruitmentGroups).not.toHaveBeenCalled();
    expect(mockedMove).not.toHaveBeenCalled();
  });

  it("moves a page's favorites once BAQL links the name and leaves a pending one", async () => {
    const pending = getProvisionalRecruitmentStudentKey("세리카(매지컬)");
    mockedGroups.mockResolvedValue([
      { contentId: "event-1", provisionalKey: KEY, favoriteRows: 14 },
      { contentId: "event-1", provisionalKey: pending, favoriteRows: 2 },
    ]);
    mockedContents.mockResolvedValue([{ uid: "event-1" }] as Awaited<ReturnType<typeof getTimelineContentsByUids>>);
    mockedReadPages.mockResolvedValue(
      new Map([
        ["event-1", { periods: [{ recruitments: [linked("10155", NAME), named("세리카(매지컬)")] }] }],
      ]) as unknown as Awaited<ReturnType<typeof readPageRecruitments>>,
    );

    await migrateProvisionalFavorites(env);

    expect(mockedContents).toHaveBeenCalledWith(env, ["event-1"], { ctx: undefined });
    expect(mockedMove).toHaveBeenCalledTimes(1);
    expect(mockedMove).toHaveBeenCalledWith(
      env,
      { contentId: "event-1", provisionalKey: KEY, targetUid: "10155" },
      { ctx: undefined },
    );
    expect(mockLogger.info).toHaveBeenCalledWith("Moved provisional favorites", {
      contentId: "event-1",
      provisionalKey: KEY,
      targetUid: "10155",
      removedDuplicates: 1,
      moved: 13,
    });
  });

  it("reads a favorite taken on a BAQL group no content shows from the group", async () => {
    mockedGroups.mockResolvedValue([{ contentId: "group-1", provisionalKey: KEY, favoriteRows: 3 }]);
    mockedRecruitmentGroups.mockResolvedValue([{ uid: "group-1", recruitments: [linked("10155", NAME)] }] as Awaited<
      ReturnType<typeof getAllHistoricalRecruitmentGroupsOrThrow>
    >);

    await migrateProvisionalFavorites(env);

    expect(mockedReadPages).not.toHaveBeenCalled();
    expect(mockedMove).toHaveBeenCalledWith(
      env,
      { contentId: "group-1", provisionalKey: KEY, targetUid: "10155" },
      { ctx: undefined },
    );
  });

  it("moves what it can, then fails with the favorites no student takes over", async () => {
    mockedGroups.mockResolvedValue([
      { contentId: "group-1", provisionalKey: KEY, favoriteRows: 3 },
      { contentId: "missing", provisionalKey: KEY, favoriteRows: 2 },
    ]);
    mockedRecruitmentGroups.mockResolvedValue([{ uid: "group-1", recruitments: [linked("10155", NAME)] }] as Awaited<
      ReturnType<typeof getAllHistoricalRecruitmentGroupsOrThrow>
    >);

    const run = migrateProvisionalFavorites(env);

    await expect(run).rejects.toThrow(StrandedProvisionalFavoritesError);
    await expect(run).rejects.toThrow(`missing ${KEY} (2, no_page)`);
    expect(mockedMove).toHaveBeenCalledTimes(1);
  });
});
