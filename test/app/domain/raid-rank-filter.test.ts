import { describe, expect, it } from "@jest/globals";
import { buildRaidPartyStudentMap, isRepresentativeStudent, type RaidPartyStudentMap } from "~/domain/raid-party";
import {
  addExcludedStudentTier,
  buildRaidRankApiFilter,
  difficultyScoreRange,
  formationMatchesFilter,
  mergeFilteredStudents,
  parseRaidRankStudentLinkParams,
  RANKS_PER_PAGE,
  type RaidRankFilterState,
  raidRankStudentParam,
} from "~/domain/raid-rank-filter";
import { Attack, Defense } from "~/graphql/graphql";

const allStudents: RaidPartyStudentMap = {
  owned: { name: "보유 학생", attackType: Attack.Explosive, defenseType: Defense.Light, role: "striker" },
  unowned: { name: "미보유 학생", attackType: Attack.Explosive, defenseType: Defense.Light, role: "striker" },
};

const baseState: RaidRankFilterState = {
  filterNotOwned: false,
  allowBorrowedStudent: false,
  exactParties: [],
  includeStudents: [],
  excludeStudents: [],
  difficulty: null,
};

describe("rank API filter conversion", () => {
  it("marks only automatic unowned exclusions borrowable in assist mode", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: {
        ...baseState,
        filterNotOwned: true,
        allowBorrowedStudent: true,
        excludeStudents: [{ uid: "unowned", tiers: [] }],
      },
      allStudents,
      recruitedStudentTiers: { owned: 5 },
      signedIn: true,
    });

    expect(apiFilter.excludeStudents).toEqual([{ uid: "unowned", tiers: [] }]);
    expect(apiFilter.maxBorrowedSlots).toBe(1);
    expect(apiFilter.showUnrecruitedStudents).toBe(true);
  });

  it("adds borrowable coverage for unowned students with tier-specific manual exclusions", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: {
        ...baseState,
        filterNotOwned: true,
        allowBorrowedStudent: true,
        excludeStudents: [{ uid: "manual", tiers: [9] }],
      },
      allStudents: { ...allStudents, manual: allStudents.unowned },
      recruitedStudentTiers: { owned: 5 },
      signedIn: true,
    });

    expect(apiFilter.excludeStudents).toEqual([
      { uid: "manual", tiers: [[5, 4]] },
      { uid: "unowned", tiers: [], borrowable: true },
      { uid: "manual", tiers: [], borrowable: true },
    ]);
    expect(apiFilter.maxBorrowedSlots).toBe(1);
  });

  it("does not add borrowable coverage for an all-tier manual exclusion", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: {
        ...baseState,
        filterNotOwned: true,
        allowBorrowedStudent: true,
        excludeStudents: [{ uid: "manual", tiers: [] }],
      },
      allStudents: { owned: allStudents.owned, manual: allStudents.unowned },
      recruitedStudentTiers: { owned: 5 },
      signedIn: true,
    });

    expect(apiFilter.excludeStudents).toEqual([{ uid: "manual", tiers: [] }]);
    expect(apiFilter.maxBorrowedSlots).toBe(1);
  });

  it("asks for five stars without the exclusive weapon apart from the exclusive weapon levels", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: {
        ...baseState,
        includeStudents: [{ uid: "owned", tiers: [5, 6] }],
        excludeStudents: [{ uid: "unowned", tiers: [4, 5] }],
      },
      allStudents,
      recruitedStudentTiers: {},
      signedIn: false,
    });

    expect(apiFilter.includeStudents).toEqual([
      {
        uid: "owned",
        tiers: [
          [5, 0],
          [5, 1],
        ],
      },
    ]);
    expect(apiFilter.excludeStudents).toEqual([{ uid: "unowned", tiers: [[4], [5, 0]] }]);
  });

  it("keeps the request shape unchanged when assist mode is off", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: {
        ...baseState,
        filterNotOwned: true,
        excludeStudents: [{ uid: "manual", tiers: [9] }],
      },
      allStudents: { ...allStudents, manual: allStudents.unowned },
      recruitedStudentTiers: { owned: 5 },
      signedIn: true,
    });

    expect(apiFilter.excludeStudents).toEqual([
      { uid: "manual", tiers: [[5, 4]] },
      { uid: "unowned", tiers: [] },
    ]);
    expect(apiFilter).not.toHaveProperty("maxBorrowedSlots");
    expect(apiFilter.showUnrecruitedStudents).toBe(false);
  });

  it("does not apply saved ownership options for guests", () => {
    const apiFilter = buildRaidRankApiFilter({
      filterState: { ...baseState, filterNotOwned: true, allowBorrowedStudent: true },
      allStudents,
      recruitedStudentTiers: {},
      signedIn: false,
    });

    expect(apiFilter.excludeStudents).toEqual([]);
    expect(apiFilter).not.toHaveProperty("maxBorrowedSlots");
    expect(apiFilter.showUnrecruitedStudents).toBe(false);
  });
});

describe("multi-form students in rank parties", () => {
  const swimsuitShun = {
    name: "슌(수영복)",
    attackType: Attack.Sonic,
    defenseType: Defense.Light,
    role: "striker" as const,
  };
  const formStudents = buildRaidPartyStudentMap(
    { "10143": swimsuitShun, owned: allStudents.owned },
    {
      "10143": { ...swimsuitShun, primaryUid: "10143", formIndex: 1 },
      "10144": { ...swimsuitShun, name: "슈에링(수영복)", primaryUid: "10143", formIndex: 2 },
    },
  );
  it("excludes other forms only when the representative student is not owned", () => {
    const filterFor = (recruitedStudentTiers: Record<string, number>) =>
      buildRaidRankApiFilter({
        filterState: { ...baseState, filterNotOwned: true },
        allStudents: formStudents,
        recruitedStudentTiers,
        signedIn: true,
      }).excludeStudents.map(({ uid }) => uid);

    expect(filterFor({ owned: 5, "10143": 5 })).toEqual([]);
    expect(filterFor({ owned: 5 })).toEqual(["10143", "10144"]);
  });

  it("keeps statistics on the representative student only", () => {
    expect(isRepresentativeStudent("10143", formStudents["10143"])).toBe(true);
    expect(isRepresentativeStudent("10144", formStudents["10144"])).toBe(false);
    expect(isRepresentativeStudent("owned", formStudents.owned)).toBe(true);
    expect(isRepresentativeStudent("missing", formStudents.missing)).toBe(false);
  });
});

describe("score range of a difficulty", () => {
  const bands = [
    { difficulty: "lunatic", minScore: 40_000_000, maxScore: 45_999_999 },
    { difficulty: "torment", minScore: 30_000_000, maxScore: 39_999_999 },
  ];

  it("reads the range from the season's band, with an exclusive upper bound", () => {
    expect(difficultyScoreRange("torment", bands)).toEqual({ gte: 30_000_000, lt: 40_000_000 });
  });

  it("gives no range for all difficulties or a difficulty without a band", () => {
    expect(difficultyScoreRange(null, bands)).toBeUndefined();
    expect(difficultyScoreRange("insane", bands)).toBeUndefined();
  });
});

describe("merging a filtered student", () => {
  it("adds a new student and replaces the tiers of one already chosen", () => {
    const one = mergeFilteredStudents([], { uid: "a", tiers: [8] });
    expect(one).toEqual([{ uid: "a", tiers: [8] }]);
    expect(mergeFilteredStudents(one, { uid: "a", tiers: [9] })).toEqual([{ uid: "a", tiers: [9] }]);
  });
});

describe("excluding a tier of a student", () => {
  it("keeps the tiers excluded before", () => {
    const one = addExcludedStudentTier([], { uid: "a", tier: 7 });
    expect(one).toEqual([{ uid: "a", tiers: [7] }]);
    expect(addExcludedStudentTier(one, { uid: "a", tier: 8 })).toEqual([{ uid: "a", tiers: [7, 8] }]);
    expect(addExcludedStudentTier(one, { uid: "a", tier: 7 })).toEqual(one);
  });

  it("does not narrow a student excluded at any tier", () => {
    const any = [{ uid: "a", tiers: [] }];
    expect(addExcludedStudentTier(any, { uid: "a", tier: 7 })).toEqual(any);
  });
});

describe("popular formations under the rank filter", () => {
  const slot = (uid: string, tier = 8, unrecruited = false) => ({ uid, tier, unrecruited });
  const formation = [[slot("a"), slot("b", 9)], [slot("c", 5, true)]];
  const state = {
    includeStudents: [],
    excludeStudents: [],
    filterNotOwned: false,
    allowBorrowedStudent: false,
  };

  it("matches the party count exactly or from a lower bound", () => {
    expect(
      formationMatchesFilter({ parties: formation, filterState: state, signedIn: false, partyCount: { eq: 2 } }),
    ).toBe(true);
    expect(
      formationMatchesFilter({ parties: formation, filterState: state, signedIn: false, partyCount: { eq: 1 } }),
    ).toBe(false);
    expect(
      formationMatchesFilter({ parties: formation, filterState: state, signedIn: false, partyCount: { gte: 4 } }),
    ).toBe(false);
    expect(formationMatchesFilter({ parties: formation, filterState: state, signedIn: false, partyCount: null })).toBe(
      true,
    );
  });

  it("needs every included student, with the chosen tiers", () => {
    const include = (tiers: number[]) => ({ ...state, includeStudents: [{ uid: "b", tiers }] });
    expect(
      formationMatchesFilter({ parties: formation, filterState: include([]), signedIn: false, partyCount: null }),
    ).toBe(true);
    expect(
      formationMatchesFilter({ parties: formation, filterState: include([9]), signedIn: false, partyCount: null }),
    ).toBe(true);
    expect(
      formationMatchesFilter({ parties: formation, filterState: include([8]), signedIn: false, partyCount: null }),
    ).toBe(false);
  });

  it("drops a formation with an excluded student", () => {
    const filterState = { ...state, excludeStudents: [{ uid: "a", tiers: [] }] };
    expect(formationMatchesFilter({ parties: formation, filterState, signedIn: false, partyCount: null })).toBe(false);
  });

  it("allows one unrecruited student only with 조력자 1명 허용, and only for a signed-in Sensei", () => {
    const notOwned = { ...state, filterNotOwned: true };
    expect(
      formationMatchesFilter({ parties: formation, filterState: notOwned, signedIn: true, partyCount: null }),
    ).toBe(false);
    expect(
      formationMatchesFilter({
        parties: formation,
        filterState: { ...notOwned, allowBorrowedStudent: true },
        signedIn: true,
        partyCount: null,
      }),
    ).toBe(true);
    expect(
      formationMatchesFilter({ parties: formation, filterState: notOwned, signedIn: false, partyCount: null }),
    ).toBe(true);
  });
});

describe("students of a link to the ranks screen", () => {
  const parse = (query: string) => parseRaidRankStudentLinkParams(new URLSearchParams(query));

  it("reads the single uid of an existing link as any tier", () => {
    expect(parse("exclude=10059")).toEqual({ includeStudents: [], excludeStudents: [{ uid: "10059", tiers: [] }] });
    expect(parse("include=10059")).toEqual({ includeStudents: [{ uid: "10059", tiers: [] }], excludeStudents: [] });
  });

  it("reads repeated parameters and total tiers", () => {
    expect(parse("include=10000&include=10001:4&include=10002:7&exclude=10059&exclude=10060:5")).toEqual({
      includeStudents: [
        { uid: "10000", tiers: [] },
        { uid: "10001", tiers: [4] },
        { uid: "10002", tiers: [7] },
      ],
      excludeStudents: [
        { uid: "10059", tiers: [] },
        { uid: "10060", tiers: [5] },
      ],
    });
  });

  it("merges the tiers of one student, and any tier wins over a tier", () => {
    expect(parse("include=10001:4&include=10001:6&include=10001:4").includeStudents).toEqual([
      { uid: "10001", tiers: [4, 6] },
    ]);
    expect(parse("include=10001:4&include=10001").includeStudents).toEqual([{ uid: "10001", tiers: [] }]);
    expect(parse("include=10001&include=10001:4").includeStudents).toEqual([{ uid: "10001", tiers: [] }]);
  });

  it("skips a parameter that is neither a uid nor a uid with a total tier", () => {
    expect(
      parse("include=&include=10001:0&include=10001:10&include=10001:x&include=a:1:2&include=10002:3").includeStudents,
    ).toEqual([{ uid: "10002", tiers: [3] }]);
    expect(parse("")).toEqual({ includeStudents: [], excludeStudents: [] });
  });

  it("round-trips the parameter a link writes", () => {
    expect(
      parse(`include=${encodeURIComponent(raidRankStudentParam({ uid: "10001", tier: 7 }))}`).includeStudents,
    ).toEqual([{ uid: "10001", tiers: [7] }]);
    expect(RANKS_PER_PAGE).toBe(10);
  });
});
