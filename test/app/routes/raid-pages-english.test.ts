// `/en` requests through the raid season loaders, with the real name reads: only BAQL, the database and the caches of
// the raid data are replaced.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { LoaderFunctionArgs } from "react-router";
import { filterStudentByName } from "~/filters/student";
import { runQuery } from "~/lib/baql";
import { getEnglishStudentNames } from "~/models/student-name-translations.server";
import { loader as seasonLoader } from "~/routes/raids.$raidType.$seasonIndex";
import { loader as ranksLoader } from "~/routes/raids.$raidType.$seasonIndex.ranks";
import { loader as studentsLoader } from "~/routes/raids.$raidType.$seasonIndex.students";
import { loader as videosLoader } from "~/routes/raids.$raidType.$seasonIndex.videos";

const SEASON_WITH_BATTLES = 80;
const SEASON_WITHOUT_BATTLES = 81;

function season(seasonIndex: number) {
  return {
    uid: `gl_${seasonIndex}`,
    raidType: "total_assault",
    seasonIndex,
    startAt: "2026-05-13T02:00:00.000Z",
    endAt: "2026-05-19T18:59:59.000Z",
    raidBoss: { uid: "binah", name: "비나" },
    jpSchedule: null,
    defenseTypeSets:
      seasonIndex === SEASON_WITHOUT_BATTLES
        ? []
        : [{ difficulty: "torment", defenseTypes: ["heavy"], primaryDefenseType: "heavy" }],
  };
}
const SEASONS = [season(SEASON_WITH_BATTLES), season(SEASON_WITHOUT_BATTLES)];

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => null }));
jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/lib/cache", () => ({
  ...(jest.requireActual("~/lib/cache") as object),
  fetchSourceCached: async (_env: unknown, _key: string, load: () => Promise<unknown>) => load(),
}));
jest.mock("~/models/student-name-translations.server", () => ({ getEnglishStudentNames: jest.fn() }));
jest.mock("~/models/student", () => ({
  ...(jest.requireActual("~/models/student") as object),
  getAllStudentsMap: async () => ({
    "10000": { uid: "10000", name: "아루", attackType: "explosive", defenseType: "light", role: "striker" },
    "10031": {
      uid: "10031",
      name: "아루(새해)",
      altNames: ["새아루"],
      attackType: "explosive",
      defenseType: "light",
      role: "striker",
    },
  }),
  getStudentForms: async () => ({}),
}));
jest.mock("~/models/raid-season.server", () => ({
  loadKoreanRaidSeasons: async () => ({}),
  getKoreanRaidScheduleByTypeAndSeason: async (_env: unknown, _raidType: string, seasonIndex: number) =>
    SEASONS.find((entry) => entry.seasonIndex === seasonIndex) ?? null,
  getNumberedKoreanRaidSchedules: async () => SEASONS,
}));
jest.mock("~/models/raid-videos", () => ({
  ...(jest.requireActual("~/models/raid-videos") as object),
  getVideoDateRange: async () => null,
}));

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;
const mockedNames = getEnglishStudentNames as jest.MockedFunction<typeof getEnglishStudentNames>;

const text = (value: string, language: "en" | "ja" = "en") => ({ value, language });

function directoryStudent(uid: string, name: string, japanese: string) {
  return {
    uid,
    localizedName: text(name),
    // BAQL has no English family name of these students, so the Japanese one stands in.
    localizedFamilyName: text("陸八魔", "ja"),
    japaneseName: text(japanese, "ja"),
    japaneseFamilyName: text("陸八魔", "ja"),
    releaseAt: null,
    club: null,
    studentVariant: null,
    catalog: null,
  };
}

let failing: "StudentDirectory" | "TranslatedRaidBossNames" | null;
const operationsRead = () =>
  mockedRunQuery.mock.calls.map(
    ([query]) => (query as unknown as { definitions: { name?: { value: string } }[] }).definitions[0].name?.value,
  );

beforeEach(() => {
  failing = null;
  mockedRunQuery.mockReset();
  mockedRunQuery.mockImplementation((async (query: { definitions: { name?: { value: string } }[] }) => {
    const operation = query.definitions[0].name?.value;
    if (operation === failing) return { error: new Error(`${operation} failed`) };
    if (operation === "TranslatedRaidBossNames") {
      return {
        data: {
          raidBosses: { nodes: [{ uid: "binah", localizedName: text("Binah"), japaneseName: text("ビナー", "ja") }] },
        },
      };
    }
    if (operation === "StudentDirectory") {
      return {
        data: {
          students: [
            directoryStudent("10000", "Aru", "アル"),
            directoryStudent("10031", "Aru (New Year)", "アル（正月）"),
          ],
        },
      };
    }
    throw new Error(`Unexpected BAQL operation ${operation}`);
  }) as never);
  mockedNames.mockReset().mockResolvedValue({ students: new Map(), clubs: new Map() });
});

type Loader = (args: LoaderFunctionArgs) => Promise<unknown>;

function request<Result>(loader: Loader, path: string, seasonIndex: number | string): Promise<Result> {
  return loader({
    request: new Request(`https://mollulog.net${path}`),
    params: { raidType: "total-assault", seasonIndex: String(seasonIndex) },
    context: { cloudflare: { env: {}, ctx: {} } },
  } as unknown as LoaderFunctionArgs) as Promise<Result>;
}

type Season = { currentRaid: { raidBoss: { name: string } } };
type Students = { allStudents: Record<string, { name: string; altNames?: string[] }> };

const found = (students: Students["allStudents"], keyword: string) =>
  filterStudentByName(keyword, Object.values(students), undefined, "en").map(({ name }) => name);

describe("an English season page", () => {
  it("names the boss and the students in English", async () => {
    const page = await request<Season>(seasonLoader, "/en/raids/total-assault/80", 80);
    expect(page.currentRaid.raidBoss.name).toBe("Binah");

    for (const [loader, screen] of [
      [studentsLoader, "students"],
      [ranksLoader, "ranks"],
    ] as const) {
      const { allStudents } = await request<Students>(loader, `/en/raids/total-assault/80/${screen}`, 80);
      expect(allStudents["10000"].name).toBe("Aru");
      // Search finds a student by every text the student directory searches by, and by the names the student had.
      expect(found(allStudents, "陸八魔")).toEqual(["Aru", "Aru (New Year)"]);
      expect(found(allStudents, "アル（正月）")).toEqual(["Aru (New Year)"]);
      expect(found(allStudents, "new year")).toEqual(["Aru (New Year)"]);
      expect(found(allStudents, "새아루")).toEqual(["Aru (New Year)"]);
    }
  });

  it("leaves the Korean page as it is, without an English read", async () => {
    const page = await request<Season>(seasonLoader, "/raids/total-assault/80", 80);
    const { allStudents } = await request<Students>(studentsLoader, "/raids/total-assault/80/students", 80);

    expect(page.currentRaid.raidBoss.name).toBe("비나");
    expect(allStudents["10031"]).toMatchObject({ name: "아루(새해)", altNames: ["새아루"] });
    expect(operationsRead()).toEqual([]);
    expect(mockedNames).not.toHaveBeenCalled();
  });

  it.each(["999", "80abc"])("answers 404 for the season %s", async (seasonIndex) => {
    await expect(request(seasonLoader, `/en/raids/total-assault/${seasonIndex}`, seasonIndex)).rejects.toMatchObject({
      init: { status: 404 },
    });
  });

  it("fails instead of showing Korean names when a name cannot be read", async () => {
    failing = "TranslatedRaidBossNames";
    await expect(request(seasonLoader, "/en/raids/total-assault/80", 80)).rejects.toThrow(
      "TranslatedRaidBossNames failed",
    );
    await expect(request(seasonLoader, "/raids/total-assault/80", 80)).resolves.toBeDefined();

    failing = "StudentDirectory";
    await expect(request(studentsLoader, "/en/raids/total-assault/80/students", 80)).rejects.toThrow(
      "StudentDirectory failed",
    );
    await expect(request(studentsLoader, "/raids/total-assault/80/students", 80)).resolves.toBeDefined();

    failing = null;
    mockedNames.mockRejectedValue(new Error("database unavailable"));
    await expect(request(ranksLoader, "/en/raids/total-assault/80/ranks", 80)).rejects.toThrow("database unavailable");
  });

  it("returns the empty videos of a season without battles without reading a name", async () => {
    const page = await request(videosLoader, "/en/raids/total-assault/81/videos", SEASON_WITHOUT_BATTLES);

    expect(page).toEqual({
      initialData: null,
      allStudents: {},
      recruitedStudentTiers: {},
      hasRecruitedStudentData: false,
      canCreateTimeline: false,
    });
    expect(operationsRead()).toEqual([]);
    expect(mockedNames).not.toHaveBeenCalled();
  });
});
