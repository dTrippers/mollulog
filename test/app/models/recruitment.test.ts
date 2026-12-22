import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  hasUnresolvedFeaturedRecruitment,
  recruitmentEntryKey,
  unresolvedFeaturedNameKey,
} from "~/domain/recruitment-identity";
import { runQuery } from "~/lib/baql";
import {
  getAllHistoricalRecruitmentGroups,
  getRecruitmentGroupByUid,
  getRecruitmentGroupByUidStrict,
  getRecruitmentGroupsByUids,
  getRecruitmentGroupsByUidsStrict,
  getStudentRecruitmentGroupUids,
  normalizeRecruitmentGroupPeriod,
  warmRecruitmentCache,
} from "../../../app/models/recruitment";

jest.mock("~/lib/baql", () => ({
  runQuery: jest.fn(),
}));

type ModelEnv = Env;
const mockedRunQuery = runQuery as unknown as {
  mockReset: () => void;
  mockResolvedValueOnce: (value: unknown) => unknown;
  mockRejectedValueOnce: (value: unknown) => unknown;
  mockImplementation: (fn: () => Promise<unknown>) => unknown;
};

function createEnv(disableCache = "true"): ModelEnv {
  return {
    DISABLE_CACHE: disableCache,
    KV_CACHE: {
      get: jest.fn(async () => null),
      put: jest.fn(async () => undefined),
      delete: jest.fn(async () => undefined),
      list: jest.fn(async () => ({ keys: [] })),
    },
  } as unknown as ModelEnv;
}

function createResult(groups: unknown[]) {
  return {
    data: { recruitmentGroups: groups },
    error: undefined,
    extensions: undefined,
    operation: {} as never,
    stale: false,
    hasNext: false,
  };
}

function createPoolResult(students: unknown[]) {
  return {
    data: { students, recruitmentBanners: [] },
    error: undefined,
    extensions: undefined,
    operation: {} as never,
    stale: false,
    hasNext: false,
  };
}

function mockRefreshResults(groups: unknown[]) {
  mockedRunQuery.mockResolvedValueOnce(createResult(groups));
  mockedRunQuery.mockResolvedValueOnce(createResult([]));
  mockedRunQuery.mockResolvedValueOnce(createPoolResult([]));
}

async function waitForRunQueryCall() {
  for (let i = 0; i < 10; i += 1) {
    if ((runQuery as jest.Mock).mock.calls.length > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** A BAQL group as the models read it: its banners' students as its recruitments. */
function read(group: { recruitmentBanners: unknown[] }) {
  const { recruitmentBanners: _banners, ...rest } = group;
  return { ...rest, recruitments: [] };
}

afterEach(() => {
  jest.restoreAllMocks();
  mockedRunQuery.mockReset();
});

describe("warmRecruitmentCache", () => {
  it("passes a seven-day endAfter bound to BAQL", async () => {
    jest.spyOn(Date, "now").mockReturnValue(new Date("2026-05-11T00:00:00.000Z").getTime());
    mockRefreshResults([]);

    await expect(warmRecruitmentCache(createEnv())).resolves.toEqual([]);

    expect(runQuery).toHaveBeenCalledWith(expect.anything(), {
      endAfter: new Date("2026-05-04T00:00:00.000Z"),
      uids: null,
    });
  });

  it("refreshes again after a successful refresh completes", async () => {
    const firstGroups = [
      {
        uid: "pickup-a",
        startAt: "2026-04-01T00:00:00Z",
        endAt: null,
        recruitmentType: "pickup",
        recruitmentBanners: [],
      },
    ];
    const secondGroups = [
      {
        uid: "pickup-b",
        startAt: "2026-04-02T00:00:00Z",
        endAt: null,
        recruitmentType: "pickup",
        recruitmentBanners: [],
      },
    ];
    mockRefreshResults(firstGroups);
    mockRefreshResults(secondGroups);

    const env = createEnv();

    await expect(warmRecruitmentCache(env)).resolves.toEqual(firstGroups.map(read));
    await expect(warmRecruitmentCache(env)).resolves.toEqual(secondGroups.map(read));

    expect(runQuery).toHaveBeenCalledTimes(6);
  });

  it("uses source-cache in-flight deduplication for concurrent non-force list requests", async () => {
    let callCount = 0;
    let releaseListPromise!: (value: ReturnType<typeof createResult>) => void;
    mockedRunQuery.mockImplementation(() => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<ReturnType<typeof createResult>>((resolve) => {
          releaseListPromise = resolve as (value: ReturnType<typeof createResult>) => void;
        });
      }

      return Promise.resolve(createResult([]));
    });

    const env = createEnv("false");
    const expectedGroups = [
      {
        uid: "pickup-a",
        startAt: "2026-04-01T00:00:00Z",
        endAt: null,
        recruitmentType: "pickup",
        recruitmentBanners: [],
      },
    ];

    const firstRequest = getAllHistoricalRecruitmentGroups(env);
    const secondRequest = getAllHistoricalRecruitmentGroups(env);
    await waitForRunQueryCall();

    expect(runQuery).toHaveBeenCalledTimes(1);

    releaseListPromise(createResult(expectedGroups));

    await expect(Promise.all([firstRequest, secondRequest])).resolves.toEqual([
      expectedGroups.map(read),
      expectedGroups.map(read),
    ]);
    expect(runQuery).toHaveBeenCalledTimes(1);
  });
});

describe("recruitment historical lookups", () => {
  it("fetches historical recruitment groups without the seven-day endAfter bound", async () => {
    mockedRunQuery.mockResolvedValueOnce(createResult([]));

    await expect(getAllHistoricalRecruitmentGroups(createEnv())).resolves.toEqual([]);

    expect(runQuery).toHaveBeenCalledWith(expect.anything(), {
      endAfter: null,
      uids: null,
    });
  });

  it("reads a group's recruitments from its GL banners' students, each a pickup with its banner's type and dates", async () => {
    const student = {
      uid: "10129",
      attackType: "explosive",
      defenseType: "light",
      role: "striker",
      name: "스즈미(매지컬)",
      schaleDbId: null,
      initialTier: 3,
      releaseAt: null,
      archiveAt: null,
    };
    const group = {
      uid: "magical-heavy-caliber",
      startAt: "2026-03-10T02:00:00Z",
      endAt: "2026-03-24T02:00:00Z",
      recruitmentType: "usual",
      recruitmentBanners: [
        {
          uid: "gl_1",
          recruitmentType: "limited",
          startAt: "2026-03-10T02:00:00Z",
          endAt: "2026-03-24T02:00:00Z",
          featuredStudentNames: [],
          students: [{ studentUid: "10129", rerun: true, student }],
        },
      ],
    };
    mockedRunQuery.mockResolvedValueOnce(createResult([group]));

    await expect(getRecruitmentGroupsByUids(createEnv(), ["magical-heavy-caliber"])).resolves.toEqual([
      {
        uid: "magical-heavy-caliber",
        startAt: "2026-03-10T02:00:00Z",
        endAt: "2026-03-24T02:00:00Z",
        recruitmentType: "usual",
        recruitments: [
          {
            recruitmentType: "limited",
            pickup: true,
            rerun: true,
            since: "2026-03-10T02:00:00Z",
            until: "2026-03-24T02:00:00Z",
            studentName: "스즈미(매지컬)",
            student,
          },
        ],
      },
    ]);
    expect(runQuery).toHaveBeenCalledWith(expect.anything(), {
      endAfter: null,
      uids: null,
    });
  });

  it("reads the featured students a GL banner names only by name after its students, without a student and as 신규", async () => {
    const student = { uid: "10129", name: "스즈미(매지컬)" };
    mockedRunQuery.mockResolvedValueOnce(
      createResult([
        {
          uid: "group-named",
          startAt: "2026-12-09T02:00:00Z",
          endAt: "2026-12-23T02:00:00Z",
          recruitmentType: "limited",
          recruitmentBanners: [
            // A mixed banner: a known student, then a name.
            {
              uid: "gl_mixed",
              recruitmentType: "limited",
              startAt: "2026-12-09T02:00:00Z",
              endAt: "2026-12-23T02:00:00Z",
              featuredStudentNames: ["シミコ(マジカル)"],
              students: [{ studentUid: "10129", rerun: true, student }],
            },
            // A banner with names only.
            {
              uid: "gl_named",
              recruitmentType: "usual",
              startAt: "2026-12-16T02:00:00Z",
              endAt: "2026-12-23T02:00:00Z",
              featuredStudentNames: ["A", "B"],
              students: [],
            },
          ],
        },
      ]),
    );

    const [group] = await getRecruitmentGroupsByUidsStrict(createEnv(), ["group-named"]);
    expect(group.recruitments).toEqual([
      {
        recruitmentType: "limited",
        pickup: true,
        rerun: true,
        since: "2026-12-09T02:00:00Z",
        until: "2026-12-23T02:00:00Z",
        studentName: "스즈미(매지컬)",
        student,
      },
      {
        recruitmentType: "limited",
        pickup: true,
        rerun: false,
        since: "2026-12-09T02:00:00Z",
        until: "2026-12-23T02:00:00Z",
        studentName: "シミコ(マジカル)",
        student: null,
        nameKey: unresolvedFeaturedNameKey("gl_mixed", 0, "シミコ(マジカル)"),
      },
      {
        recruitmentType: "usual",
        pickup: true,
        rerun: false,
        since: "2026-12-16T02:00:00Z",
        until: "2026-12-23T02:00:00Z",
        studentName: "A",
        student: null,
        nameKey: unresolvedFeaturedNameKey("gl_named", 0, "A"),
      },
      {
        recruitmentType: "usual",
        pickup: true,
        rerun: false,
        since: "2026-12-16T02:00:00Z",
        until: "2026-12-23T02:00:00Z",
        studentName: "B",
        student: null,
        nameKey: unresolvedFeaturedNameKey("gl_named", 1, "B"),
      },
    ]);
    expect(group.recruitments.map(recruitmentEntryKey)).toEqual([
      "10129",
      unresolvedFeaturedNameKey("gl_mixed", 0, "シミコ(マジカル)"),
      unresolvedFeaturedNameKey("gl_named", 0, "A"),
      unresolvedFeaturedNameKey("gl_named", 1, "B"),
    ]);
    expect(hasUnresolvedFeaturedRecruitment(group.recruitments)).toBe(true);
    expect(hasUnresolvedFeaturedRecruitment(group.recruitments.slice(0, 1))).toBe(false);
  });

  it("fails on a banner without a recruitment type", async () => {
    mockedRunQuery.mockResolvedValueOnce(
      createResult([
        {
          uid: "group-a",
          startAt: "2026-03-10T02:00:00Z",
          endAt: null,
          recruitmentType: "usual",
          recruitmentBanners: [
            {
              uid: "gl_1",
              recruitmentType: null,
              startAt: "2026-03-10T02:00:00Z",
              endAt: null,
              featuredStudentNames: [],
              students: [{ studentUid: "10129", rerun: false, student: { uid: "10129", name: "스즈미(매지컬)" } }],
            },
          ],
        },
      ]),
    );

    await expect(getRecruitmentGroupsByUidsStrict(createEnv(), ["group-a"])).rejects.toThrow(
      "GL recruitment banner gl_1 has no recruitment type",
    );
  });

  it("resolves a single requested uid from historical groups", async () => {
    const oldPickupGroup = {
      uid: "magical-heavy-caliber",
      startAt: "2026-03-10T02:00:00Z",
      endAt: "2026-03-24T02:00:00Z",
      recruitmentType: "usual",
      recruitmentBanners: [],
    };
    mockedRunQuery.mockResolvedValueOnce(createResult([oldPickupGroup]));

    await expect(getRecruitmentGroupByUid(createEnv(), "magical-heavy-caliber")).resolves.toEqual(read(oldPickupGroup));
    expect(runQuery).toHaveBeenCalledWith(expect.anything(), {
      endAfter: null,
      uids: null,
    });
  });

  it("normalizes recruitment group periods to UTC ISO strings", () => {
    expect(
      normalizeRecruitmentGroupPeriod({
        startAt: "2026-03-10T11:00:00+09:00" as never,
        endAt: "2026-03-24T11:00:00+09:00" as never,
        recruitmentType: "usual" as never,
      }),
    ).toEqual({
      startAt: "2026-03-10T02:00:00.000Z",
      endAt: "2026-03-24T02:00:00.000Z",
      recruitmentType: "usual",
    });
  });

  it("throws when a strict single-group lookup cannot resolve the requested uid", async () => {
    mockedRunQuery.mockResolvedValueOnce(createResult([]));

    await expect(getRecruitmentGroupByUidStrict(createEnv(), "missing-group")).rejects.toThrow(
      "recruitment group not found: missing-group",
    );
  });

  it("propagates BAQL failures from a strict single-group lookup", async () => {
    const error = new Error("BAQL unavailable");
    mockedRunQuery.mockRejectedValueOnce(error);

    await expect(getRecruitmentGroupByUidStrict(createEnv(), "group-a")).rejects.toBe(error);
  });

  it("throws when a strict multi-group lookup has a missing uid", async () => {
    mockedRunQuery.mockResolvedValueOnce(
      createResult([
        {
          uid: "present-group",
          startAt: "2026-03-10T00:00:00Z",
          endAt: null,
          recruitmentType: "usual",
          recruitmentBanners: [],
        },
      ]),
    );

    await expect(getRecruitmentGroupsByUidsStrict(createEnv(), ["present-group", "missing-group"])).rejects.toThrow(
      "recruitment groups not found: missing-group",
    );
  });

  it("returns strict groups in requested uid order", async () => {
    const groups = [
      {
        uid: "group-b",
        startAt: "2026-03-11T00:00:00Z",
        endAt: null,
        recruitmentType: "usual",
        recruitmentBanners: [],
      },
      {
        uid: "group-a",
        startAt: "2026-03-10T00:00:00Z",
        endAt: null,
        recruitmentType: "usual",
        recruitmentBanners: [],
      },
    ];
    mockedRunQuery.mockResolvedValueOnce(createResult(groups));

    await expect(getRecruitmentGroupsByUidsStrict(createEnv(), ["group-a", "group-b", "group-a"])).resolves.toEqual([
      read(groups[1]),
      read(groups[0]),
    ]);
  });
});

describe("getStudentRecruitmentGroupUids", () => {
  function banner(uid: string, startAt: string, studentUids: string[]) {
    return {
      uid,
      recruitmentType: "usual",
      startAt,
      endAt: null,
      featuredStudentNames: [],
      students: studentUids.map((studentUid) => ({
        studentUid,
        rerun: false,
        student: { uid: studentUid, name: `name-${studentUid}` },
      })),
    };
  }

  it("gives the groups of the GL banners that have the student, by the banner's start", async () => {
    mockedRunQuery.mockResolvedValueOnce(
      createResult([
        {
          uid: "later",
          startAt: "2026-05-01T00:00:00Z",
          endAt: null,
          recruitmentType: "usual",
          recruitmentBanners: [banner("gl_3", "2026-05-01T00:00:00Z", ["10001"])],
        },
        {
          uid: "earlier",
          startAt: "2026-04-01T00:00:00Z",
          endAt: null,
          recruitmentType: "usual",
          recruitmentBanners: [
            banner("gl_1", "2026-04-01T00:00:00Z", ["10001", "10002"]),
            banner("gl_2", "2026-04-08T00:00:00Z", ["10002"]),
          ],
        },
      ]),
    );

    await expect(getStudentRecruitmentGroupUids(createEnv(), "10001")).resolves.toEqual(["earlier", "later"]);
  });

  it("passes over the featured students a banner names only by name", async () => {
    mockedRunQuery.mockResolvedValueOnce(
      createResult([
        {
          uid: "named",
          startAt: "2026-04-01T00:00:00Z",
          endAt: null,
          recruitmentType: "usual",
          recruitmentBanners: [
            { ...banner("gl_1", "2026-04-01T00:00:00Z", []), featuredStudentNames: ["A"] },
            banner("gl_2", "2026-04-08T00:00:00Z", ["10001"]),
          ],
        },
      ]),
    );

    await expect(getStudentRecruitmentGroupUids(createEnv(), "10001")).resolves.toEqual(["named"]);
  });
});
