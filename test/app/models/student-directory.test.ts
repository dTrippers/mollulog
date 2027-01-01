import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { print } from "graphql";
import { runQuery } from "~/lib/baql";
import {
  getStudentDirectoryStudents,
  getTranslatedStudentSearchNames,
  syncStudentDirectory,
} from "~/models/student-directory";

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;

jest.mock("~/lib/baql", () => ({
  runQuery: jest.fn(),
}));

const mockForecastReleaseDates = jest.fn<() => Promise<ReadonlyMap<string, string>>>(async () => new Map());
jest.mock("~/models/forecast-release-dates.server", () => ({
  ...jest.requireActual<typeof import("~/models/forecast-release-dates.server")>(
    "~/models/forecast-release-dates.server",
  ),
  getForecastReleaseDates: () => mockForecastReleaseDates(),
}));

const mockTranslatedNames = jest.fn(async () => ({
  students: new Map<string, string>(),
  clubs: new Map<string, string>(),
}));
jest.mock("~/models/student-name-translations.server", () => ({
  getEnglishStudentNames: () => mockTranslatedNames(),
}));

const env = { DISABLE_CACHE: "true" } as unknown as Env;

function rawStudent(overrides: Record<string, unknown> = {}) {
  return {
    uid: "student-a",
    name: "학생",
    familyName: "성",
    altNames: ["별칭"],
    school: "millennium",
    initialTier: 3,
    order: 10,
    releaseAt: null,
    attackType: "explosive",
    defenseType: "light",
    position: "front",
    tacticRole: "attacker",
    birthday: null,
    role: "striker",
    equipments: ["hat", "bag", "shoes"],
    catalog: {
      profile: { age: "17세", schoolYear: "2학년", height: "159.7cm" },
      terrainAdaptations: { street: "SS", outdoor: "A", indoor: "B" },
    },
    ...overrides,
  };
}

describe("student directory source", () => {
  it("normalizes only the compact public projection and preserves source strings", async () => {
    mockedRunQuery.mockResolvedValueOnce({ data: { students: [rawStudent()] }, error: undefined } as never);

    await expect(getStudentDirectoryStudents(env, true)).resolves.toEqual([
      expect.objectContaining({
        uid: "student-a",
        familyName: "성",
        altNames: ["별칭"],
        releaseAt: null,
        catalog: {
          profile: { age: "17세", schoolYear: "2학년", height: "159.7cm" },
          terrainAdaptations: { street: "SS", outdoor: "A", indoor: "B" },
        },
      }),
    ]);
  });

  it.each([
    ["wire string", "2025-03-07T15:30:00.000Z"],
    ["Date", new Date("2025-03-07T15:30:00.000Z")],
  ])("normalizes a BAQL release timestamp supplied as a %s to UTC ISO", async (_shape, releaseAt) => {
    mockedRunQuery.mockResolvedValueOnce({
      data: { students: [rawStudent({ releaseAt })] },
      error: undefined,
    } as never);

    await expect(getStudentDirectoryStudents(env, true)).resolves.toEqual([
      expect.objectContaining({ releaseAt: "2025-03-07T15:30:00.000Z" }),
    ]);
  });

  it("filters students not released by their release time only when the caller requests the public released list", async () => {
    mockedRunQuery.mockResolvedValueOnce({
      data: {
        students: [
          rawStudent({ releaseAt: "2025-03-07T15:30:00.000Z" }),
          rawStudent({ uid: "student-b", releaseAt: "2999-01-01T00:00:00.000Z" }),
          rawStudent({ uid: "student-c", releaseAt: null }),
        ],
      },
      error: undefined,
    } as never);

    await expect(getStudentDirectoryStudents(env)).resolves.toEqual([
      expect.objectContaining({ uid: "student-a", released: true }),
    ]);
  });

  it("gives a student without a BAQL GL release its forecast release date as `releaseAt`", async () => {
    mockedRunQuery.mockResolvedValueOnce({
      data: {
        students: [rawStudent({ uid: "forecast", releaseAt: null }), rawStudent({ uid: "none", releaseAt: null })],
      },
      error: undefined,
    } as never);
    mockForecastReleaseDates.mockResolvedValueOnce(new Map([["forecast", "2025-01-01T02:00:00.000Z"]]));

    await expect(getStudentDirectoryStudents(env)).resolves.toEqual([
      expect.objectContaining({ uid: "forecast", releaseAt: "2025-01-01T02:00:00.000Z", released: true }),
    ]);
  });

  it("keeps an explicit null catalog for students without compact public data", async () => {
    mockedRunQuery.mockResolvedValueOnce({
      data: { students: [rawStudent({ catalog: null })] },
      error: undefined,
    } as never);

    await expect(getStudentDirectoryStudents(env, true)).resolves.toEqual([expect.objectContaining({ catalog: null })]);
  });

  it("rejects upstream errors and malformed student responses", async () => {
    mockedRunQuery.mockResolvedValueOnce({ data: undefined, error: new Error("GraphQL failure") } as never);
    await expect(syncStudentDirectory(env)).rejects.toThrow("GraphQL failure");

    mockedRunQuery.mockResolvedValueOnce({ data: {}, error: undefined } as never);
    await expect(getStudentDirectoryStudents(env, true)).rejects.toThrow("missing students");
  });
});

describe("student directory release state", () => {
  const releaseAt = "2026-11-17T02:00:00.000Z";
  const releaseTime = Date.parse(releaseAt);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("lists a student whose release time passes after the cache was written, without refreshing the cache", async () => {
    const store = new Map<string, string>();
    const kvEnv = {
      KV_CACHE: {
        get: jest.fn(async (key: string) => store.get(key) ?? null),
        put: jest.fn(async (key: string, value: string) => {
          store.set(key, value);
        }),
        delete: jest.fn(async () => undefined),
        list: jest.fn(async () => ({ keys: [], list_complete: true })),
      },
    } as unknown as Env;
    mockedRunQuery.mockReset();
    mockedRunQuery.mockResolvedValue({
      data: {
        students: [
          rawStudent({ uid: "new-fes", releaseAt }),
          rawStudent({ uid: "later", releaseAt: "2026-12-01T00:00:00.000Z" }),
        ],
      },
      error: undefined,
    } as never);
    const now = jest.spyOn(Date, "now");

    now.mockReturnValue(releaseTime - 10 * 60 * 1000);
    await expect(syncStudentDirectory(kvEnv)).resolves.toEqual([
      expect.objectContaining({ uid: "new-fes", released: false }),
      expect.objectContaining({ uid: "later", released: false }),
    ]);
    await expect(getStudentDirectoryStudents(kvEnv)).resolves.toEqual([]);

    now.mockReturnValue(releaseTime + 11 * 60 * 1000);
    await expect(getStudentDirectoryStudents(kvEnv)).resolves.toEqual([
      expect.objectContaining({ uid: "new-fes", released: true }),
    ]);
    expect(mockedRunQuery).toHaveBeenCalledTimes(1);

    const cached = JSON.parse(store.get("source::student-directory::v3::all") as string).data;
    expect(cached[0]).not.toHaveProperty("released");
  });
});

describe("English student directory source", () => {
  const text = (language: string, value: string) => ({ language, value });

  function rawTranslatedStudent(overrides: Record<string, unknown> = {}) {
    const { name: _name, familyName: _familyName, altNames: _altNames, ...rest } = rawStudent();
    return {
      ...rest,
      localizedName: text("en", "Kisaki (Swimsuit)"),
      localizedFamilyName: text("ja", "竜華"),
      japaneseName: text("ja", "キサキ（水着）"),
      japaneseFamilyName: text("ja", "竜華"),
      club: { uid: "club-a", localizedName: text("ja", "玄龍門") },
      catalog: {
        localizedProfile: { age: text("ja", "17歳"), schoolYear: null, height: text("en", "149cm") },
        terrainAdaptations: { street: "SS", outdoor: "A", indoor: "B" },
      },
      ...overrides,
    };
  }

  function respond(...students: Record<string, unknown>[]) {
    mockedRunQuery.mockReset();
    mockedRunQuery.mockResolvedValue({ data: { students }, error: undefined } as never);
  }

  it("asks BAQL for English, then Japanese, and never for a name that fills a gap by itself", async () => {
    respond();
    await getStudentDirectoryStudents(env, true, "en");
    expect(mockedRunQuery).toHaveBeenCalledWith(expect.anything(), { translated: true, languages: ["en", "ja"] });

    const document = print(mockedRunQuery.mock.calls[0][0] as never).replace(/\s+/g, " ");
    expect(document).toContain("localizedName(languages: $languages) @include(if: $translated)");
    expect(document).not.toContain("lang: en");
    // The Korean read gets none of the English fields, and the English read none of the Korean ones.
    for (const field of ["name", "familyName", "altNames", "profile"]) {
      expect(document).toContain(` ${field} @skip(if: $translated)`);
    }

    await getStudentDirectoryStudents(env, true, "ja");
    expect(mockedRunQuery).toHaveBeenLastCalledWith(expect.anything(), { translated: true, languages: ["ja"] });

    await getStudentDirectoryStudents(env, true);
    expect(mockedRunQuery).toHaveBeenLastCalledWith(expect.anything(), { translated: false, languages: [] });
  });

  it.each([
    "en",
    "ja",
  ] as const)("reads the names other screens show in the language of the page (%s)", async (language) => {
    respond(rawTranslatedStudent());
    await getTranslatedStudentSearchNames(env, language);
    expect(mockedRunQuery).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ languages: language === "en" ? ["en", "ja"] : ["ja"] }),
    );
  });

  it("gives an English text as it is and a Japanese one with its language", async () => {
    respond(
      rawTranslatedStudent(),
      rawTranslatedStudent({ uid: "student-b", localizedName: text("ja", "サツキ（水着）") }),
    );

    await expect(getStudentDirectoryStudents(env, true, "en")).resolves.toEqual([
      expect.objectContaining({
        name: "Kisaki (Swimsuit)",
        familyName: "竜華",
        altNames: ["キサキ（水着）"],
        club: { uid: "club-a", name: { value: "玄龍門", language: "ja" } },
        catalog: expect.objectContaining({
          profile: { age: { value: "17歳", language: "ja" }, schoolYear: null, height: "149cm" },
        }),
      }),
      expect.objectContaining({ name: { value: "サツキ（水着）", language: "ja" } }),
    ]);
  });

  it("shows MolluLog's English names only where BAQL has none, and keeps the Japanese name for search", async () => {
    respond(
      rawTranslatedStudent(),
      rawTranslatedStudent({
        uid: "student-b",
        localizedName: text("ja", "ヒフミ（レーシング）"),
        japaneseName: text("ja", "ヒフミ（レーシング）"),
        club: { uid: "club-b", localizedName: text("en", "Make-Up Work Club") },
      }),
    );
    mockTranslatedNames.mockResolvedValueOnce({
      students: new Map([
        ["student-a", "Not the official name"],
        ["student-b", "Hifumi (Racing)"],
      ]),
      clubs: new Map([
        ["club-a", "Genryumon"],
        ["club-b", "Not the official club"],
      ]),
    });

    await expect(getStudentDirectoryStudents(env, true, "en")).resolves.toEqual([
      expect.objectContaining({
        name: "Kisaki (Swimsuit)",
        altNames: ["キサキ（水着）"],
        club: { uid: "club-a", name: "Genryumon" },
      }),
      expect.objectContaining({
        name: "Hifumi (Racing)",
        altNames: ["ヒフミ（レーシング）"],
        club: { uid: "club-b", name: "Make-Up Work Club" },
      }),
    ]);
  });

  it("does not read the English names for the Korean directory, and throws when they cannot be read", async () => {
    mockTranslatedNames.mockClear();
    respond(rawStudent());
    await getStudentDirectoryStudents(env, true);
    expect(mockTranslatedNames).not.toHaveBeenCalled();

    respond(rawTranslatedStudent());
    mockTranslatedNames.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(getStudentDirectoryStudents(env, true, "en")).rejects.toThrow("database unavailable");
  });

  it("gives null, not the uid or a Korean text, for a value with neither language", async () => {
    respond(
      rawTranslatedStudent({
        name: "키사키",
        localizedName: null,
        japaneseName: null,
        club: { uid: "club-a", name: "현룡문", localizedName: null },
      }),
    );

    await expect(getStudentDirectoryStudents(env, true, "en")).resolves.toEqual([
      expect.objectContaining({ name: null, club: { uid: "club-a", name: null } }),
    ]);
  });

  it("keeps the two languages in separate cache entries, and the Korean key as it was", async () => {
    const store = new Map<string, string>();
    const kvEnv = {
      KV_CACHE: {
        get: jest.fn(async (key: string) => store.get(key) ?? null),
        put: jest.fn(async (key: string, value: string) => {
          store.set(key, value);
        }),
        delete: jest.fn(async () => undefined),
        list: jest.fn(async () => ({ keys: [], list_complete: true })),
      },
    } as unknown as Env;
    respond(rawStudent());
    await syncStudentDirectory(kvEnv);
    respond(rawTranslatedStudent());
    await syncStudentDirectory(kvEnv, true, "en");
    mockedRunQuery.mockClear();

    const names = async (language: "ko" | "en") =>
      (await getStudentDirectoryStudents(kvEnv, true, language)).map(({ name }) => name);
    await expect(names("ko")).resolves.toEqual(["학생"]);
    await expect(names("en")).resolves.toEqual(["Kisaki (Swimsuit)"]);
    expect(mockedRunQuery).not.toHaveBeenCalled();
    const cached = (key: string) => JSON.parse(store.get(key) as string).data[0].name;
    expect(cached("source::student-directory::v3::all")).toBe("학생");
    expect(cached("source::student-directory::v3::all:en")).toBe("Kisaki (Swimsuit)");
  });
});
