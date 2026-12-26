import { describe, expect, it } from "@jest/globals";
import { calculateSkillStepResourceItems, type SkillCostStudent } from "~/domain/growth-resource";
import {
  buildSkillStepMaterials,
  findWeaponSkillEnhancement,
  type StudentSkillStepMaterials,
  selectSkillMaterials,
} from "~/domain/student-skill-growth";
import { ResourceTypeEnum, StudentSkillTypeEnum } from "~/graphql/graphql";

const stage = (stageNumber: number, learnSkillSlot: StudentSkillTypeEnum | null, unlocked = true) => ({
  stage: stageNumber,
  unlocked,
  learnSkillSlot,
});

const item = (uid: string, rarity: number, amount: number) => ({ amount, item: { uid, rarity } });

// Cost rows shaped like BAQL's: 3xxx are BD, 4xxx 기술 노트, the three-digit uids artifacts.
const skillCost: SkillCostStudent = {
  uid: "10005",
  ex2: [item("3040", 1, 12), item("100", 1, 19)],
  ex3: [item("3040", 1, 12), item("3041", 2, 12), item("101", 2, 8)],
  ex4: [item("3042", 3, 12), item("101", 2, 5)],
  ex5: [item("3043", 4, 8), item("103", 4, 4)],
  normal2: [item("4040", 1, 5)],
  normal9: [item("4043", 4, 12), item("103", 4, 8)],
};

const catalog: Record<string, { name: string; subCategory: string }> = {
  "3040": { name: "기초 BD", subCategory: "cd_item" },
  "3041": { name: "일반 BD", subCategory: "cd_item" },
  "3042": { name: "상급 BD", subCategory: "cd_item" },
  "3043": { name: "최상급 BD", subCategory: "cd_item" },
  "4040": { name: "기초 노트", subCategory: "book_item" },
  "4043": { name: "최상급 노트", subCategory: "book_item" },
  "100": { name: "디스크 조각", subCategory: "artifact" },
  "101": { name: "파손된 디스크", subCategory: "artifact" },
  "103": { name: "온전한 디스크", subCategory: "artifact" },
  "9999": { name: "비의서", subCategory: "book_item" },
};

const findMetadata = (resource: { uid: string; type: ResourceTypeEnum; rarity: number }) =>
  catalog[resource.uid] ? { ...catalog[resource.uid], rarity: resource.rarity, type: resource.type } : undefined;

const materials: StudentSkillStepMaterials = {
  status: "available",
  steps: buildSkillStepMaterials(skillCost, findMetadata),
};

const amounts = (view: ReturnType<typeof selectSkillMaterials>) =>
  view.kind === "items" ? view.items.map(({ uid, amount }) => [uid, amount]) : view.kind;

describe("findWeaponSkillEnhancement", () => {
  it("reads the slot and stage of the stage that enhances a skill", () => {
    const stages = [stage(1, null), stage(2, StudentSkillTypeEnum.Passive), stage(3, null), stage(5, null, false)];

    expect(findWeaponSkillEnhancement(stages)).toEqual({ slot: StudentSkillTypeEnum.Passive, stage: 2 });
  });

  it("follows the data when another slot or stage is enhanced", () => {
    expect(findWeaponSkillEnhancement([stage(3, StudentSkillTypeEnum.Public), stage(1, null)])).toEqual({
      slot: StudentSkillTypeEnum.Public,
      stage: 3,
    });
  });

  it("takes the lowest stage when several enhance a skill", () => {
    expect(
      findWeaponSkillEnhancement([stage(4, StudentSkillTypeEnum.Ex), stage(2, StudentSkillTypeEnum.Passive)]),
    ).toEqual({ slot: StudentSkillTypeEnum.Passive, stage: 2 });
  });

  it("returns null without an unlocked stage that enhances a skill", () => {
    expect(findWeaponSkillEnhancement([stage(2, StudentSkillTypeEnum.Passive, false)])).toBeNull();
    expect(findWeaponSkillEnhancement([stage(1, null), stage(2, null)])).toBeNull();
    expect(findWeaponSkillEnhancement(undefined)).toBeNull();
  });
});

describe("calculateSkillStepResourceItems", () => {
  it("takes nothing at level 1", () => {
    expect(calculateSkillStepResourceItems(skillCost, "ex", 1)).toEqual([]);
    expect(calculateSkillStepResourceItems(skillCost, "normal", 1)).toEqual([]);
  });

  it("takes one 비의서 for level 10 of a normal skill", () => {
    expect(calculateSkillStepResourceItems(skillCost, "normal", 10)).toEqual([
      { uid: "9999", type: ResourceTypeEnum.Item, rarity: 4, amount: 1, source: "skill" },
    ]);
  });

  it("returns null for a level the table lacks or the skill cannot reach", () => {
    expect(calculateSkillStepResourceItems(skillCost, "normal", 3)).toBeNull();
    expect(calculateSkillStepResourceItems(skillCost, "ex", 6)).toBeNull();
    expect(calculateSkillStepResourceItems(skillCost, "normal", 11)).toBeNull();
    expect(calculateSkillStepResourceItems({ uid: "10005", normal2: [] }, "normal", 2)).toBeNull();
  });
});

describe("buildSkillStepMaterials", () => {
  it("leaves out a step one of whose items has no name, rather than showing its id", () => {
    const steps = buildSkillStepMaterials(skillCost, (resource) =>
      resource.uid === "103" ? undefined : findMetadata(resource),
    );

    expect(steps.ex5).toBeUndefined();
    expect(steps.ex2).toHaveLength(2);
  });
});

describe("EX level 6", () => {
  const ex6 = [item("3043", 4, 20), item("103", 4, 10), item("101", 2, 5)];

  it("has a step when its three materials are complete", () => {
    const steps = buildSkillStepMaterials({ ...skillCost, ex6 }, findMetadata);
    const view = selectSkillMaterials({ status: "available", steps }, StudentSkillTypeEnum.Ex, 6, false);

    expect(view).toMatchObject({ kind: "items", fromLevel: 5, toLevel: 6 });
    expect(amounts(view)).toEqual([
      ["3043", 20],
      ["103", 10],
      ["101", 5],
    ]);
  });

  it("is not read when a material is missing", () => {
    expect(buildSkillStepMaterials({ ...skillCost, ex6: ex6.slice(1) }, findMetadata).ex6).toBeUndefined();
  });
});

describe("selectSkillMaterials", () => {
  it("takes only the level-up into the selected level, skill books first", () => {
    const view = selectSkillMaterials(materials, StudentSkillTypeEnum.Ex, 3, false);

    expect(view).toMatchObject({ kind: "items", fromLevel: 2, toLevel: 3 });
    expect(amounts(view)).toEqual([
      ["3041", 12],
      ["3040", 12],
      ["101", 8],
    ]);
  });

  it("adds every level-up from level 1 when cumulative, skill books then others, each from the highest rarity", () => {
    const view = selectSkillMaterials(materials, StudentSkillTypeEnum.Ex, 5, true);

    expect(view).toMatchObject({ kind: "items", fromLevel: 1, toLevel: 5 });
    expect(amounts(view)).toEqual([
      ["3043", 8],
      ["3042", 12],
      ["3041", 12],
      ["3040", 24],
      ["103", 4],
      ["101", 13],
      ["100", 19],
    ]);
  });

  it("does not change the steps it adds up", () => {
    selectSkillMaterials(materials, StudentSkillTypeEnum.Ex, 3, true);

    expect(amounts(selectSkillMaterials(materials, StudentSkillTypeEnum.Ex, 3, true))).toContainEqual(["3040", 24]);
  });

  it.each([
    StudentSkillTypeEnum.Public,
    StudentSkillTypeEnum.Passive,
    StudentSkillTypeEnum.ExtraPassive,
  ])("reads the %s skill from the shared normal table", (slot) => {
    expect(amounts(selectSkillMaterials(materials, slot, 10, false))).toEqual([["9999", 1]]);
  });

  it.each([false, true])("shows the first level-up at level 1 (cumulative: %s)", (cumulative) => {
    const view = selectSkillMaterials(materials, StudentSkillTypeEnum.Ex, 1, cumulative);

    expect(view).toMatchObject({ kind: "items", fromLevel: 1, toLevel: 2 });
    expect(amounts(view)).toEqual([
      ["3040", 12],
      ["100", 19],
    ]);
  });

  it("reports a failed read when the materials failed to load", () => {
    expect(selectSkillMaterials({ status: "failed" }, StudentSkillTypeEnum.Ex, 3, false)).toEqual({
      kind: "failed",
      fromLevel: 2,
      toLevel: 3,
    });
  });

  it("reports a failed read, never a partial sum, when a step in the range is missing", () => {
    // The normal table holds levels 2 and 9 only, so 9 alone reads but 1 → 9 does not.
    expect(selectSkillMaterials(materials, StudentSkillTypeEnum.Public, 9, false).kind).toBe("items");
    expect(selectSkillMaterials(materials, StudentSkillTypeEnum.Public, 9, true)).toEqual({
      kind: "failed",
      fromLevel: 1,
      toLevel: 9,
    });
  });
});
