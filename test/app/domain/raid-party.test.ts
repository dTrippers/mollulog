import { describe, expect, it } from "@jest/globals";
import {
  buildRaidPartyStudentMap,
  partySlotsFromRank,
  partySlotsFromServer,
  type RaidPartyStudentMap,
} from "~/domain/raid-party";
import { Attack, Defense } from "~/graphql/graphql";

const students: RaidPartyStudentMap = {
  a: { name: "학생A", attackType: Attack.Explosive, defenseType: Defense.Light, role: "striker" },
  b: { name: "학생B", attackType: Attack.Explosive, defenseType: Defense.Light, role: "special" },
};

describe("party slots", () => {
  it("adds the star and weapon tiers of range statistics into the total tier", () => {
    const slots = partySlotsFromServer(
      {
        students: [
          { slot: "student", student: { uid: "a", tier: 5, weaponTier: 3, isAssist: true } },
          { slot: "empty" },
        ],
      },
      students,
      null,
    );
    expect(slots).toEqual([
      {
        uid: "a",
        name: "학생A",
        attackType: Attack.Explosive,
        defenseType: Defense.Light,
        role: "striker",
        tier: 8,
        isAssist: true,
        startingSkillOrder: null,
        unrecruited: false,
      },
      {
        uid: null,
        name: null,
        attackType: null,
        defenseType: null,
        role: null,
        tier: null,
        isAssist: false,
        startingSkillOrder: null,
        unrecruited: false,
      },
    ]);
  });

  it("preserves starting skill order on rank slots", () => {
    const slots = partySlotsFromRank(
      [
        { studentUid: "a", tier: 9, isAssist: false, startingSkillOrder: 1 },
        { studentUid: "b", tier: 5, isAssist: true, startingSkillOrder: 4 },
      ],
      students,
      null,
    );
    expect(slots.map((slot) => slot.startingSkillOrder)).toEqual([1, 4]);
  });

  it("marks unrecruited students only when the recruited tiers are given", () => {
    const rankSlots = [
      { studentUid: "a", tier: 9, isAssist: false },
      { studentUid: "b", tier: 5, isAssist: null },
    ];
    expect(partySlotsFromRank(rankSlots, students, { a: 5 }).map((slot) => slot.unrecruited)).toEqual([false, true]);
    expect(partySlotsFromRank(rankSlots, students, null).map((slot) => slot.unrecruited)).toEqual([false, false]);
  });

  it("preserves student altNames on primary students and inherits them onto forms", () => {
    const map = buildRaidPartyStudentMap(
      {
        hoshino: {
          name: "호시노(무장)",
          altNames: ["무시노"],
          attackType: Attack.Mystic,
          defenseType: Defense.Heavy,
          role: "striker",
        },
      },
      {
        "hoshino-form2": {
          name: "호시노(무장)",
          attackType: Attack.Mystic,
          defenseType: Defense.Heavy,
          role: "striker",
          primaryUid: "hoshino",
          formIndex: 2,
        },
      },
    );
    expect(map.hoshino.altNames).toEqual(["무시노"]);
    expect(map["hoshino-form2"].altNames).toEqual(["무시노"]);
  });

  it("shows the deployed form's name and judges its ownership by the representative student", () => {
    const shun = { attackType: Attack.Sonic, defenseType: Defense.Light, role: "striker" as const };
    const map = buildRaidPartyStudentMap(
      { "10143": { ...shun, name: "슌(수영복)" } },
      {
        "10143": { ...shun, name: "슌(수영복)", primaryUid: "10143", formIndex: 1 },
        "10144": { ...shun, name: "슈에링(수영복)", primaryUid: "10143", formIndex: 2 },
      },
    );
    const slot = [{ studentUid: "10144", tier: 8, isAssist: false }];

    expect(map["10144"]).toMatchObject({ primaryUid: "10143", formIndex: 2 });
    expect(partySlotsFromRank(slot, map, { "10143": 5 })[0]).toMatchObject({
      uid: "10144",
      name: "슈에링(수영복)",
      unrecruited: false,
    });
    expect(partySlotsFromRank(slot, map, {})[0]).toMatchObject({ unrecruited: true });
  });
});
