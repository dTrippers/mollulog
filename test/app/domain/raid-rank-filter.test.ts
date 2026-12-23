import { describe, expect, it } from "@jest/globals";
import type { RaidPartyStudentMap } from "~/components/features/raids/toRaidPartyRow";
import {
  buildRaidPartyStudentMap,
  isRepresentativeStudent,
  toRaidPartyRow,
} from "~/components/features/raids/toRaidPartyRow";
import {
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

  it("marks an unowned rank slot only when borrow mode enables unrecruited display", () => {
    const party = {
      partyIndex: 0,
      slots: [
        {
          slotIndex: 0,
          tier: 5,
          level: 85,
          isAssist: false,
          startingSkillOrder: 2,
          studentUid: "unowned",
        },
      ],
    };

    const borrowedRow = toRaidPartyRow({
      party,
      allStudents,
      maxLevel: 90,
      recruitedStudentTiers: { owned: 5 },
      showUnrecruitedStudents: true,
    });
    const regularRow = toRaidPartyRow({ party, allStudents, maxLevel: 90 });

    expect(borrowedRow.slots[0]).toMatchObject({ grayscale: true, unrecruited: true, startingSkillOrder: 2 });
    expect(regularRow.slots[0]).toMatchObject({ grayscale: false, unrecruited: false, startingSkillOrder: 2 });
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
  const party = (studentUid: string) => ({
    partyIndex: 0,
    slots: [{ slotIndex: 0, tier: 8, level: 90, isAssist: false, startingSkillOrder: null, studentUid }],
  });

  it("shows the deployed form's name and form number", () => {
    const row = toRaidPartyRow({ party: party("10144"), allStudents: formStudents, maxLevel: 90 });

    expect(row.slots[0]).toMatchObject({ uid: "10144", name: "슈에링(수영복)", formIndex: 2 });
    expect(toRaidPartyRow({ party: party("10143"), allStudents: formStudents, maxLevel: 90 }).slots[0]).toMatchObject({
      name: "슌(수영복)",
      formIndex: 1,
    });
    expect(toRaidPartyRow({ party: party("owned"), allStudents: formStudents, maxLevel: 90 }).slots[0]).toMatchObject({
      formIndex: undefined,
    });
  });

  it("judges ownership of every form by the representative student", () => {
    const owned = toRaidPartyRow({
      party: party("10144"),
      allStudents: formStudents,
      maxLevel: 90,
      recruitedStudentTiers: { "10143": 5 },
      showUnrecruitedStudents: true,
    });
    const unowned = toRaidPartyRow({
      party: party("10144"),
      allStudents: formStudents,
      maxLevel: 90,
      recruitedStudentTiers: { owned: 5 },
      showUnrecruitedStudents: true,
    });

    expect(owned.slots[0]).toMatchObject({ unrecruited: false });
    expect(unowned.slots[0]).toMatchObject({ unrecruited: true });
  });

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
