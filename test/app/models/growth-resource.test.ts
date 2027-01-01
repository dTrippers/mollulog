import { describe, expect, it, jest } from "@jest/globals";
import { runQuery } from "~/lib/baql";
import { ResourceTypeEnum } from "../../../app/graphql/graphql";

jest.mock("~/lib/baql", () => ({
  runQuery: jest.fn(),
}));

import {
  addGrowthResourceItemToMap,
  aggregateGrowthResourceRequirements,
  breakdownCharacterExpToBooks,
  buildRelationshipGiftResourceRequirements,
  buildRelationshipGiftResourceRequirementsByStudent,
  calculateAbilityReleaseRequirements,
  calculateCharacterExpDifference,
  calculateCumulativeTierEleph,
  calculateEquipmentRequiredExp,
  calculateEquipmentResourceItems,
  calculateGearResourceItems,
  calculateLevelRequiredExp,
  calculateLevelResourceItems,
  calculateTierResourceItems,
  classifyGrowthResourceKind,
  GROWTH_RESOURCE_KIND_ORDER,
  getEquipmentBlueprintChoiceBoxTier,
  getEquipmentBlueprintChoiceBoxUid,
  getEquipmentResourceTierLabel,
  getEquipmentTierLabel,
  getGrowthResourceAmountsBySource,
  getSkillMaterialChoiceBoxKindOrder,
  getSkillMaterialChoiceBoxRarity,
  getSkillMaterialResourceChoiceBoxUid,
  getUniversalEquipmentBlueprintTypeKey,
  isUniversalEquipmentBlueprintUid,
  normalizeStudentGrowthInputForCalculation,
  sortGrowthResourceItems,
} from "../../../app/domain/growth-resource";
import { getStudentGrowthResourceRequirements } from "../../../app/models/growth-resource";

const mockedRunQuery = runQuery as jest.MockedFunction<typeof runQuery>;

describe("growth-resource", () => {
  const levelSixCosts = [12, 16, 10].map((amount, index) => ({
    amount,
    item: { uid: String(150 + index), rarity: 4 },
  }));

  it.each([
    { max: 6, costs: levelSixCosts, available: true },
    { max: 6, costs: [], available: false },
    { max: 6, costs: levelSixCosts.slice(0, 2), available: false },
    { max: 6, costs: [levelSixCosts[0], levelSixCosts[0], levelSixCosts[2]], available: false },
    { max: 5, costs: levelSixCosts, available: false },
    { max: null, costs: levelSixCosts, available: false },
  ])("calculates EX 5→6 once and exposes incomplete data ($max, $available)", async ({ max, costs, available }) => {
    mockedRunQuery.mockReset();
    mockedRunQuery.mockResolvedValueOnce({ data: { students: [{ uid: "student", ex6: costs }] } } as never);
    if (available) mockedRunQuery.mockResolvedValueOnce({ data: { items: [] } } as never);
    const student = {
      uid: "student",
      initialTier: 3,
      tier: 3,
      level: null,
      skillEx: 5,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equip1: null,
      equip2: null,
      equip3: null,
      equipSpecial: null,
      targetLevel: null,
      targetSkillEx: 6,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquip1: null,
      targetEquip2: null,
      targetEquip3: null,
      targetEquipSpecial: null,
      targetTier: null,
    };
    const requirements = await getStudentGrowthResourceRequirements(
      { DISABLE_CACHE: "true" } as unknown as Env,
      [student],
      { student: { exSkillMaxLevel: max, equipments: [] } } as never,
      new Map(),
    );
    expect(requirements.student.skillUnavailable).toBe(!available);
    const amounts = Object.fromEntries(requirements.student.items.map(({ uid, amount }) => [uid, amount]));
    expect(amounts).toEqual(available ? { "150": 12, "151": 16, "152": 10 } : {});
  });
  it("calculates exact character exp difference between levels", () => {
    expect(calculateCharacterExpDifference(1, 2)).toBe(10);
    expect(calculateCharacterExpDifference(80, 90)).toBe(635355);
  });

  it("never needs less character exp for a level than for the one before", () => {
    const perLevel = Array.from({ length: 89 }, (_, index) => calculateCharacterExpDifference(index + 1, index + 2));
    expect(perLevel.every((exp) => exp > 0)).toBe(true);
    expect(perLevel).toEqual([...perLevel].sort((left, right) => left - right));
  });

  it("adds up the enhancement exp of all three equipment slots", () => {
    expect(
      calculateEquipmentRequiredExp({
        equip1: 1,
        targetEquip1: 2,
        equip2: 2,
        targetEquip2: 3,
        equip3: 3,
        targetEquip3: 4,
      }),
    ).toBe(1_841 + 5_456 + 12_326);
  });

  it("breaks character exp into the smallest report set that still covers the requirement", () => {
    expect(breakdownCharacterExpToBooks(35)).toEqual([
      {
        uid: "10",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 1,
        source: "level",
      },
    ]);

    expect(breakdownCharacterExpToBooks(12340)).toEqual([
      {
        uid: "13",
        type: ResourceTypeEnum.Item,
        rarity: 4,
        amount: 2,
        source: "level",
      },
    ]);
  });

  it("calculates level resources from current to target level", () => {
    expect(calculateLevelResourceItems({ level: 1, targetLevel: 3 })).toEqual([
      {
        uid: "10",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 1,
        source: "level",
      },
    ]);
  });

  it("calculates level requirements as character exp", () => {
    expect(calculateLevelRequiredExp({ level: 1, targetLevel: 3 })).toBe(35);
    expect(calculateLevelRequiredExp({ level: 30, targetLevel: 30 })).toBe(0);
  });

  it("stores student level requirements as character exp instead of report counts", async () => {
    const requirements = await getStudentGrowthResourceRequirements(
      {} as Env,
      [
        {
          uid: "10000",
          initialTier: 3,
          tier: 3,
          level: 1,
          skillEx: null,
          skillNormal: null,
          skillEnhanced: null,
          skillSub: null,
          equip1: null,
          equip2: null,
          equip3: null,
          equipSpecial: null,
          targetLevel: 3,
          targetSkillEx: null,
          targetSkillNormal: null,
          targetSkillEnhanced: null,
          targetSkillSub: null,
          targetEquip1: null,
          targetEquip2: null,
          targetEquip3: null,
          targetEquipSpecial: null,
          targetTier: null,
        },
      ],
      { "10000": { equipments: [] } } as never,
      new Map(),
    );

    expect(requirements["10000"]).toMatchObject({
      characterExp: 35,
      items: [],
      skillUnavailable: false,
    });
  });

  it("stores equipment and unique-weapon requirements as EXP by weapon bonus family", async () => {
    const baseStudent = {
      initialTier: 3,
      level: null,
      skillEx: null,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equipSpecial: null,
      targetLevel: null,
      targetSkillEx: null,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquipSpecial: null,
      targetTier: null,
    };
    const requirements = await getStudentGrowthResourceRequirements(
      {} as Env,
      [
        {
          ...baseStudent,
          uid: "10000",
          tier: 9,
          equip1: 7,
          equip2: 8,
          equip3: null,
          targetEquip1: 8,
          targetEquip2: 8,
          targetEquip3: null,
          weaponLevel: 40,
          targetWeaponLevel: 50,
        },
        {
          ...baseStudent,
          uid: "10001",
          tier: 9,
          equip1: null,
          equip2: null,
          equip3: null,
          targetEquip1: null,
          targetEquip2: null,
          targetEquip3: null,
          weaponLevel: 0,
          targetWeaponLevel: 30,
        },
      ],
      {
        "10000": { equipments: [], weaponType: "ar" },
        "10001": { equipments: [], weaponType: "taser" },
      } as never,
      new Map(),
    );

    expect(requirements["10000"]).toMatchObject({
      equipmentExp: 40231,
      weaponExp: { a: 0, b: 26280 - 11755, c: 0, none: 0 },
    });
    expect(requirements["10001"]).toMatchObject({
      equipmentExp: 0,
      weaponExp: { a: 0, b: 0, c: 0, none: 4355 },
    });
  });

  it("treats missing current level as level 1 when a target level exists", () => {
    const student = normalizeStudentGrowthInputForCalculation({
      uid: "10000",
      initialTier: 3,
      tier: null,
      level: null,
      skillEx: null,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equip1: null,
      equip2: null,
      equip3: null,
      equipSpecial: null,
      targetLevel: 2,
      targetSkillEx: null,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquip1: null,
      targetEquip2: null,
      targetEquip3: null,
      targetEquipSpecial: null,
      targetTier: null,
    });

    expect(calculateLevelResourceItems(student)).toEqual([
      {
        uid: "10",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 1,
        source: "level",
      },
    ]);
  });

  it.each([
    { currentTier: 8, targetTier: 9, amounts: { "101008": 50, "101006": 15, "101005": 10 } },
    { currentTier: 9, targetTier: 10, amounts: { "101009": 60, "101007": 20, "101006": 10 } },
  ])("calculates T$targetTier equipment blueprint requirements", (row) => {
    expect(
      calculateEquipmentResourceItems(
        {
          equip1: row.currentTier,
          targetEquip1: row.targetTier,
          equip2: null,
          targetEquip2: null,
          equip3: null,
          targetEquip3: null,
        },
        ["hat", "hairpin", "watch"],
      ),
    ).toEqual(
      Object.entries(row.amounts)
        .sort(([left], [right]) => Number(right) - Number(left))
        .map(([uid, amount]) => ({ uid, type: ResourceTypeEnum.Equipment, rarity: 1, amount, source: "equipment" })),
    );
  });

  it("maps equipment blueprint choice boxes by tier", () => {
    expect(getEquipmentBlueprintChoiceBoxUid(2)).toBe("150028");
    expect(getEquipmentBlueprintChoiceBoxUid(10)).toBe("150048");
    expect(getEquipmentBlueprintChoiceBoxUid(1)).toBeNull();
    expect(getEquipmentBlueprintChoiceBoxTier("150028")).toBe(2);
    expect(getEquipmentBlueprintChoiceBoxTier("150048")).toBe(10);
    expect(getEquipmentBlueprintChoiceBoxTier("999999")).toBeNull();
  });

  it("classifies only canonical gift-box UIDs as gifts", () => {
    const giftBoxUids = ["100000", "100008", "100009"];

    expect(
      giftBoxUids.map((uid) =>
        classifyGrowthResourceKind({ uid, type: ResourceTypeEnum.Item, category: "consumable" }),
      ),
    ).toEqual(Array.from({ length: giftBoxUids.length }, () => GROWTH_RESOURCE_KIND_ORDER.favor));
    expect(
      classifyGrowthResourceKind({ uid: "100010", type: ResourceTypeEnum.Item, category: "consumable" }),
    ).toBeNull();
    expect(classifyGrowthResourceKind({ uid: "100000", type: ResourceTypeEnum.Equipment, category: "hat" })).toBeNull();
  });

  it("maps the first BD and tech note choice box UID set by rarity", () => {
    expect(getSkillMaterialChoiceBoxKindOrder("150000")).toBe(GROWTH_RESOURCE_KIND_ORDER.techNote);
    expect(getSkillMaterialChoiceBoxKindOrder("150003")).toBe(GROWTH_RESOURCE_KIND_ORDER.techNote);
    expect(getSkillMaterialChoiceBoxRarity("150000")).toBe(1);
    expect(getSkillMaterialChoiceBoxRarity("150003")).toBe(4);
    expect(getSkillMaterialChoiceBoxKindOrder("150004")).toBe(GROWTH_RESOURCE_KIND_ORDER.bd);
    expect(getSkillMaterialChoiceBoxKindOrder("150007")).toBe(GROWTH_RESOURCE_KIND_ORDER.bd);
    expect(getSkillMaterialChoiceBoxRarity("150004")).toBe(1);
    expect(getSkillMaterialChoiceBoxRarity("150007")).toBe(4);
    expect(getSkillMaterialChoiceBoxKindOrder("150012")).toBeNull();
    expect(getSkillMaterialChoiceBoxKindOrder("150020")).toBeNull();
  });

  it("maps BD and tech note resources to matching same-rarity choice boxes", () => {
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "3030", rarity: 1, subCategory: "cd_item" })).toBe("150004");
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "3033", rarity: 4, subCategory: "cd_item" })).toBe("150007");
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "4030", rarity: 1, subCategory: "book_item" })).toBe("150000");
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "4033", rarity: 4, subCategory: "book_item" })).toBe("150003");
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "150000", rarity: 1 })).toBeNull();
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "9998", rarity: 4 })).toBeNull();
    expect(getSkillMaterialResourceChoiceBoxUid({ uid: "9999", rarity: 4, subCategory: "book_item" })).toBeNull();
  });

  it("uses Secret Tech Sheet for non-EX skill level 10 requirements", async () => {
    mockedRunQuery
      .mockResolvedValueOnce({
        data: { students: [{ uid: "10000", __typename: "Student" }] },
        error: undefined,
      } as Awaited<ReturnType<typeof runQuery>>)
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              uid: "9999",
              name: "Secret Tech Sheet",
              rarity: 4,
              type: ResourceTypeEnum.Item,
              category: "material",
              subCategory: null,
            },
          ],
        },
        error: undefined,
      } as Awaited<ReturnType<typeof runQuery>>);

    const requirements = await getStudentGrowthResourceRequirements(
      {} as Env,
      [
        {
          uid: "10000",
          initialTier: 3,
          tier: null,
          level: null,
          skillEx: null,
          skillNormal: 9,
          skillEnhanced: null,
          skillSub: null,
          equip1: null,
          equip2: null,
          equip3: null,
          equipSpecial: null,
          targetLevel: null,
          targetSkillEx: null,
          targetSkillNormal: 10,
          targetSkillEnhanced: null,
          targetSkillSub: null,
          targetEquip1: null,
          targetEquip2: null,
          targetEquip3: null,
          targetEquipSpecial: null,
          targetTier: null,
        },
      ],
      { "10000": { equipments: [] } } as never,
      new Map(),
    );

    expect(requirements["10000"].items.map((item) => [item.uid, item.amount])).toEqual([["9999", 1]]);
  });

  it("calculates ability release artifacts and WB items from 0 to 25", () => {
    const requirements = calculateAbilityReleaseRequirements(
      {
        abilityHp: 0,
        targetAbilityHp: 25,
        abilityAtk: null,
        targetAbilityAtk: null,
        abilityHeal: null,
        targetAbilityHeal: null,
      },
      {
        uid: "10000",
        ex2: [
          {
            amount: 1,
            item: {
              uid: "150",
              rarity: 1,
              category: "material",
              subCategory: "artifact",
            },
          },
        ],
        normal5: [
          {
            amount: 1,
            item: {
              uid: "151",
              rarity: 2,
              category: "material",
              subCategory: "artifact",
            },
          },
        ],
      },
    );

    expect(requirements).toEqual({
      unavailable: false,
      credit: 0,
      items: [
        {
          uid: "150",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 225,
          category: "material",
          subCategory: "artifact",
          source: "ability",
        },
        {
          uid: "2000",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 70,
          source: "ability",
        },
        {
          uid: "151",
          type: ResourceTypeEnum.Item,
          rarity: 2,
          amount: 70,
          category: "material",
          subCategory: "artifact",
          source: "ability",
        },
      ],
    });
  });

  it("calculates ability release requirements for partial ranges and each WB type", () => {
    const requirements = calculateAbilityReleaseRequirements(
      {
        abilityHp: 10,
        targetAbilityHp: 12,
        abilityAtk: 20,
        targetAbilityAtk: 21,
        abilityHeal: 24,
        targetAbilityHeal: 25,
      },
      {
        uid: "10000",
        ex2: [
          {
            amount: 1,
            item: {
              uid: "150",
              rarity: 1,
              category: "material",
              subCategory: "artifact",
            },
          },
        ],
        normal5: [
          {
            amount: 1,
            item: {
              uid: "151",
              rarity: 2,
              category: "material",
              subCategory: "artifact",
            },
          },
        ],
      },
    );

    expect(requirements.credit).toBe(0);
    expect(requirements.items.map((item) => [item.uid, item.amount])).toEqual([
      ["150", 40],
      ["2000", 4],
      ["151", 16],
      ["2001", 4],
      ["2002", 4],
    ]);
  });

  it("takes the ability release artifacts from the EX skill's level 2 artifact family", () => {
    const artifact = (uid: string, rarity: number) => ({
      amount: 1,
      item: { uid, rarity, category: "material", subCategory: "artifact" },
    });
    const requirements = calculateAbilityReleaseRequirements(
      {
        abilityHp: 0,
        targetAbilityHp: 16,
        abilityAtk: null,
        targetAbilityAtk: null,
        abilityHeal: null,
        targetAbilityHeal: null,
      },
      {
        uid: "10000",
        ex2: [artifact("230", 1)],
        ex3: [artifact("231", 2)],
        normal2: [artifact("150", 1)],
        normal4: [artifact("151", 2), artifact("230", 1)],
        normal5: [artifact("152", 3), artifact("231", 2)],
      },
    );

    expect(requirements.unavailable).toBe(false);
    expect(requirements.items.map((item) => [item.uid, item.amount])).toEqual([
      ["230", 225],
      ["2000", 34],
      ["231", 6],
    ]);
  });

  it("marks ability release artifacts unavailable when the EX skill has no level 2 artifact", () => {
    const requirements = calculateAbilityReleaseRequirements(
      {
        abilityHp: 0,
        targetAbilityHp: 1,
        abilityAtk: null,
        targetAbilityAtk: null,
        abilityHeal: null,
        targetAbilityHeal: null,
      },
      {
        uid: "10079",
        ex2: [{ amount: 1, item: { uid: "9999", rarity: 1, category: "material", subCategory: null } }],
        normal2: [{ amount: 1, item: { uid: "150", rarity: 1, category: "material", subCategory: "artifact" } }],
      },
    );

    expect(requirements).toEqual({
      unavailable: true,
      credit: 0,
      items: [
        {
          uid: "2000",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 2,
          source: "ability",
        },
      ],
    });
  });

  it("formats equipment blueprint tier labels for resource cards", () => {
    expect(getEquipmentTierLabel("101007")).toBe("T8");
    expect(getEquipmentTierLabel("108009")).toBe("T10");
    expect(getEquipmentTierLabel("501000")).toBeNull();
    expect(getEquipmentTierLabel("150041")).toBeNull();
    expect(getEquipmentTierLabel("999999")).toBeNull();
    expect(getEquipmentResourceTierLabel("101007")).toBe("T8");
    expect(getEquipmentResourceTierLabel("150041")).toBe("T8");
    expect(getEquipmentResourceTierLabel("501000")).toBeNull();
    expect(getEquipmentResourceTierLabel("999999")).toBeNull();
  });

  it("maps only the nine canonical universal blueprint UIDs to equipment categories", () => {
    expect(
      ["501000", "502000", "503000", "504000", "505000", "506000", "507000", "508000", "509000"].map(
        getUniversalEquipmentBlueprintTypeKey,
      ),
    ).toEqual(["hat", "gloves", "shoes", "bag", "badge", "hairpin", "charm", "watch", "necklace"]);
    expect(isUniversalEquipmentBlueprintUid("501001")).toBe(false);
    expect(isUniversalEquipmentBlueprintUid("100000")).toBe(false);
    expect(classifyGrowthResourceKind({ uid: "501001", type: ResourceTypeEnum.Equipment, category: "hat" })).toBeNull();
  });

  it("treats missing current equipment tier as tier 1 when a target tier exists", () => {
    const student = normalizeStudentGrowthInputForCalculation({
      uid: "10000",
      isRecruited: false,
      initialTier: 3,
      tier: null,
      level: null,
      skillEx: null,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equip1: null,
      equip2: null,
      equip3: null,
      equipSpecial: null,
      targetLevel: null,
      targetSkillEx: null,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquip1: 2,
      targetEquip2: null,
      targetEquip3: null,
      targetEquipSpecial: null,
      targetTier: null,
    });

    expect(
      calculateEquipmentResourceItems(
        {
          equip1: student.equip1,
          targetEquip1: student.targetEquip1,
          equip2: student.equip2,
          targetEquip2: student.targetEquip2,
          equip3: student.equip3,
          targetEquip3: student.targetEquip3,
        },
        ["hat", "hairpin", "watch"],
      ),
    ).toEqual([
      {
        uid: "101001",
        type: ResourceTypeEnum.Equipment,
        rarity: 1,
        amount: 15,
        source: "equipment",
      },
    ]);
  });

  it("ignores stored current growth values for unrecruited students and uses minimum values", () => {
    const student = normalizeStudentGrowthInputForCalculation({
      uid: "10130",
      isRecruited: false,
      initialTier: 3,
      tier: null,
      level: 90,
      skillEx: 5,
      skillNormal: 10,
      skillEnhanced: 10,
      skillSub: 10,
      equip1: 10,
      equip2: 10,
      equip3: 10,
      equipSpecial: null,
      targetLevel: 90,
      targetSkillEx: 5,
      targetSkillNormal: 10,
      targetSkillEnhanced: 10,
      targetSkillSub: 10,
      targetEquip1: 10,
      targetEquip2: 10,
      targetEquip3: 10,
      targetEquipSpecial: null,
      targetTier: 9,
    });

    expect(student.level).toBe(1);
    expect(student.skillEx).toBe(1);
    expect(student.skillNormal).toBe(1);
    expect(student.skillEnhanced).toBe(1);
    expect(student.skillSub).toBe(1);
    expect(student.equip1).toBe(1);
    expect(student.equip2).toBe(1);
    expect(student.equip3).toBe(1);
    expect(calculateLevelResourceItems(student)).not.toEqual([]);
    expect(
      calculateEquipmentResourceItems(
        {
          equip1: student.equip1,
          targetEquip1: student.targetEquip1,
          equip2: student.equip2,
          targetEquip2: student.targetEquip2,
          equip3: student.equip3,
          targetEquip3: student.targetEquip3,
        },
        ["hat", "hairpin", "watch"],
      ),
    ).not.toEqual([]);
  });

  it("calculates eleph requirements for star growth using the student uid item", () => {
    expect(
      calculateTierResourceItems({
        uid: "10000",
        initialTier: 3,
        tier: 3,
        targetTier: 5,
      }),
    ).toEqual([
      {
        uid: "10000",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 220,
        source: "tier",
      },
    ]);
  });

  it("treats missing current tier as initial tier for unrecruited students", () => {
    expect(
      calculateTierResourceItems({
        uid: "10000",
        initialTier: 3,
        tier: null,
        targetTier: 4,
      }),
    ).toEqual([
      {
        uid: "10000",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 100,
        source: "tier",
      },
    ]);
  });

  it("does not require eleph for the free 5 to 6 transition", () => {
    expect(calculateCumulativeTierEleph(3, 6) - calculateCumulativeTierEleph(3, 5)).toBe(0);
    expect(
      calculateTierResourceItems({
        uid: "10000",
        initialTier: 3,
        tier: 5,
        targetTier: 6,
      }),
    ).toEqual([]);
  });

  it("uses 200 eleph for the 8 to 9 tier transition", () => {
    expect(calculateCumulativeTierEleph(5, 9) - calculateCumulativeTierEleph(5, 8)).toBe(200);
    expect(
      calculateTierResourceItems({
        uid: "10000",
        initialTier: 3,
        tier: 8,
        targetTier: 9,
      }),
    ).toEqual([
      {
        uid: "10000",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 200,
        source: "tier",
      },
    ]);
  });

  it("calculates gear growth items from current to target gear tier", () => {
    expect(
      calculateGearResourceItems(
        {
          equipSpecial: 1,
          targetEquipSpecial: 2,
        },
        {
          name: "아루의 엄청 귀중한 지갑",
          growthItems: [
            {
              gearTier: 2,
              amount: 4,
              item: {
                uid: "5017",
                name: "매장금의 지도",
                rarity: 3,
                type: ResourceTypeEnum.Item,
                category: "favor",
                subCategory: null,
              },
            },
            {
              gearTier: 2,
              amount: 80,
              item: {
                uid: "150",
                name: "로혼치 사본 페이지",
                rarity: 1,
                type: ResourceTypeEnum.Item,
                category: "material",
                subCategory: "artifact",
              },
            },
          ],
        },
      ),
    ).toEqual([
      {
        uid: "5017",
        type: ResourceTypeEnum.Item,
        rarity: 3,
        amount: 4,
        name: "매장금의 지도",
        category: "favor",
        subCategory: null,
        source: "gear",
      },
      {
        uid: "150",
        type: ResourceTypeEnum.Item,
        rarity: 1,
        amount: 80,
        name: "로혼치 사본 페이지",
        category: "material",
        subCategory: "artifact",
        source: "gear",
      },
    ]);
  });

  it("sorts resources by growth resource display order before rarity", () => {
    expect(
      sortGrowthResourceItems([
        {
          uid: "10000",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 100,
          source: "tier",
        },
        {
          uid: "150",
          type: ResourceTypeEnum.Item,
          rarity: 2,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "4030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 12,
          source: "skill",
          subCategory: "book_item",
        },
        {
          uid: "3030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 12,
          source: "skill",
          subCategory: "cd_item",
        },
        {
          uid: "13",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 2,
          source: "level",
          category: "character_exp_growth",
        },
        {
          uid: "9998",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 1,
          source: "skill",
        },
      ]).map((item) => item.uid),
    ).toEqual(["13", "150", "3030", "4030", "9998", "10000"]);
  });

  it("sorts BD and tech notes by uid ascending like the game inventory", () => {
    expect(
      sortGrowthResourceItems([
        {
          uid: "4033",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 10,
          source: "skill",
          subCategory: "book_item",
        },
        {
          uid: "3033",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 10,
          source: "skill",
          subCategory: "cd_item",
        },
        {
          uid: "4030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "skill",
          subCategory: "book_item",
        },
        {
          uid: "3030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "skill",
          subCategory: "cd_item",
        },
      ]).map((item) => item.uid),
    ).toEqual(["3030", "3033", "4030", "4033"]);
  });

  it("sorts artifacts by uid ascending like the game inventory", () => {
    expect(
      sortGrowthResourceItems([
        {
          uid: "113",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "150",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "112",
          type: ResourceTypeEnum.Item,
          rarity: 3,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "110",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "153",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
        {
          uid: "151",
          type: ResourceTypeEnum.Item,
          rarity: 2,
          amount: 10,
          source: "skill",
          subCategory: "artifact",
        },
      ]).map((item) => item.uid),
    ).toEqual(["110", "112", "113", "150", "151", "153"]);
  });

  it("keeps the intended kind order even when BAQL category metadata is missing", () => {
    expect(
      sortGrowthResourceItems([
        {
          uid: "101009",
          type: ResourceTypeEnum.Equipment,
          rarity: 1,
          amount: 60,
          source: "equipment",
        },
        {
          uid: "150",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "skill",
        },
        {
          uid: "9998",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 1,
          source: "skill",
        },
        {
          uid: "4030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 12,
          source: "skill",
        },
        {
          uid: "3030",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 12,
          source: "skill",
        },
        {
          uid: "13",
          type: ResourceTypeEnum.Item,
          rarity: 4,
          amount: 2,
          source: "level",
        },
      ]).map((item) => item.uid),
    ).toEqual(["13", "150", "3030", "4030", "9998", "101009"]);
  });

  it("places artifacts before favor items and equipment", () => {
    expect(
      sortGrowthResourceItems([
        {
          uid: "101009",
          type: ResourceTypeEnum.Equipment,
          rarity: 1,
          amount: 60,
          source: "equipment",
        },
        {
          uid: "150",
          type: ResourceTypeEnum.Item,
          rarity: 1,
          amount: 10,
          source: "gear",
          category: "material",
          subCategory: "artifact",
        },
        {
          uid: "5017",
          type: ResourceTypeEnum.Item,
          rarity: 3,
          amount: 4,
          source: "gear",
          category: "favor",
          subCategory: null,
        },
      ]).map((item) => item.uid),
    ).toEqual(["150", "5017", "101009"]);
  });

  it("aggregates duplicated resource uids across students and keeps the existing sort order", () => {
    const aggregated = aggregateGrowthResourceRequirements([
      {
        characterExp: 0,
        equipmentExp: 0,
        weaponExp: { a: 0, b: 0, c: 0, none: 0 },
        credit: 0,
        skillUnavailable: false,
        items: [
          {
            uid: "150",
            type: ResourceTypeEnum.Item,
            rarity: 1,
            amount: 80,
            source: "gear",
            category: "material",
            subCategory: "artifact",
          },
          {
            uid: "10000",
            type: ResourceTypeEnum.Item,
            rarity: 1,
            amount: 120,
            source: "tier",
          },
        ],
      },
      {
        characterExp: 12340,
        equipmentExp: 0,
        weaponExp: { a: 0, b: 0, c: 0, none: 0 },
        credit: 5000,
        skillUnavailable: true,
        items: [
          {
            uid: "10000",
            type: ResourceTypeEnum.Item,
            rarity: 1,
            amount: 80,
            source: "tier",
          },
        ],
      },
    ]);

    expect(aggregated.skillUnavailable).toBe(true);
    expect(aggregated.characterExp).toBe(12340);
    expect(aggregated.credit).toBe(5000);
    expect(aggregated.items.map((item) => [item.uid, item.amount])).toEqual([
      ["150", 80],
      ["10000", 200],
    ]);
  });

  it("sums equipment EXP and each weapon bonus family's EXP across students", () => {
    const aggregated = aggregateGrowthResourceRequirements([
      {
        characterExp: 0,
        equipmentExp: 40231,
        weaponExp: { a: 4355, b: 0, c: 1000, none: 0 },
        credit: 0,
        skillUnavailable: false,
        items: [],
      },
      {
        characterExp: 0,
        equipmentExp: 50961,
        weaponExp: { a: 7400, b: 14525, c: 0, none: 300 },
        credit: 0,
        skillUnavailable: false,
        items: [],
      },
    ]);

    expect(aggregated.equipmentExp).toBe(91192);
    expect(aggregated.weaponExp).toEqual({ a: 11755, b: 14525, c: 1000, none: 300 });
  });

  it("keeps colliding resource uids distinct by resource type", () => {
    const aggregated = aggregateGrowthResourceRequirements([
      {
        characterExp: 0,
        equipmentExp: 0,
        weaponExp: { a: 0, b: 0, c: 0, none: 0 },
        credit: 0,
        skillUnavailable: false,
        items: [
          {
            uid: "23",
            type: ResourceTypeEnum.Item,
            rarity: 1,
            amount: 5,
            source: "relationship",
          },
          {
            uid: "23",
            type: ResourceTypeEnum.Equipment,
            rarity: 4,
            amount: 6,
            source: "equipment",
          },
        ],
      },
      {
        characterExp: 0,
        equipmentExp: 0,
        weaponExp: { a: 0, b: 0, c: 0, none: 0 },
        credit: 0,
        skillUnavailable: false,
        items: [
          {
            uid: "23",
            type: ResourceTypeEnum.Item,
            rarity: 1,
            amount: 2,
            source: "relationship",
          },
        ],
      },
    ]);

    expect(aggregated.items.map(({ uid, type, amount }) => ({ uid, type, amount }))).toEqual(
      expect.arrayContaining([
        { uid: "23", type: ResourceTypeEnum.Item, amount: 7 },
        { uid: "23", type: ResourceTypeEnum.Equipment, amount: 6 },
      ]),
    );
    expect(aggregated.items).toHaveLength(2);
  });

  it("keeps colliding resource uids distinct while building one requirement", () => {
    const items = new Map();

    addGrowthResourceItemToMap(items, {
      uid: "23",
      type: ResourceTypeEnum.Item,
      rarity: 1,
      amount: 5,
      source: "relationship",
    });
    addGrowthResourceItemToMap(items, {
      uid: "23",
      type: ResourceTypeEnum.Equipment,
      rarity: 4,
      amount: 6,
      source: "equipment",
    });

    expect(Array.from(items.values()).map(({ uid, type, amount }) => ({ uid, type, amount }))).toEqual([
      { uid: "23", type: ResourceTypeEnum.Item, amount: 5 },
      { uid: "23", type: ResourceTypeEnum.Equipment, amount: 6 },
    ]);
  });
  describe("amounts per growth item", () => {
    const requirement = (items: Parameters<typeof aggregateGrowthResourceRequirements>[0][number]["items"]) => ({
      characterExp: 0,
      equipmentExp: 0,
      weaponExp: { a: 0, b: 0, c: 0, none: 0 },
      credit: 0,
      skillUnavailable: false,
      items,
    });
    const artifact = { uid: "150", type: ResourceTypeEnum.Item, rarity: 1, category: "material" } as const;

    it("keeps each growth item's amount when one student's requirement merges a resource", () => {
      const items = new Map();
      addGrowthResourceItemToMap(items, { ...artifact, amount: 80, source: "gear" });
      addGrowthResourceItemToMap(items, { ...artifact, amount: 5, source: "skill" });
      addGrowthResourceItemToMap(items, { ...artifact, amount: 3, source: "skill" });

      const [merged] = Array.from(items.values());
      expect(merged).toMatchObject({ amount: 88, source: "gear", amountsBySource: { gear: 80, skill: 8 } });
    });

    it("leaves a single-source item's shape unchanged and reads its whole amount under its source", () => {
      const items = new Map();
      addGrowthResourceItemToMap(items, { ...artifact, amount: 5, source: "skill" });
      addGrowthResourceItemToMap(items, { ...artifact, amount: 3, source: "skill" });

      const [merged] = Array.from(items.values());
      expect(merged).toEqual({ ...artifact, amount: 8, source: "skill" });
      expect(getGrowthResourceAmountsBySource(merged)).toEqual({ skill: 8 });
    });

    it("keeps the amounts per growth item through aggregation, adding up to the unchanged total", () => {
      const merged = new Map();
      addGrowthResourceItemToMap(merged, { ...artifact, amount: 80, source: "gear" });
      addGrowthResourceItemToMap(merged, { ...artifact, amount: 5, source: "skill" });
      const first = requirement(Array.from(merged.values()));
      const second = requirement([{ ...artifact, amount: 40, source: "ability" }]);

      const aggregated = aggregateGrowthResourceRequirements([first, second]);

      expect(aggregated.items).toHaveLength(1);
      expect(aggregated.items[0]).toMatchObject({ amount: 125, amountsBySource: { gear: 80, skill: 5, ability: 40 } });
      // The inputs are not changed by aggregation.
      expect(first.items[0]).toMatchObject({ amount: 85, amountsBySource: { gear: 80, skill: 5 } });
      expect(second.items[0]).not.toHaveProperty("amountsBySource");
    });

    it("splits one student's gear and skill need for the same artifact", async () => {
      mockedRunQuery.mockReset();
      mockedRunQuery
        .mockResolvedValueOnce({
          data: {
            students: [
              {
                uid: "10010",
                __typename: "Student",
                normal2: [
                  { amount: 5, item: { uid: "150", rarity: 1, category: "material", subCategory: "artifact" } },
                ],
              },
            ],
          },
          error: undefined,
        } as Awaited<ReturnType<typeof runQuery>>)
        .mockResolvedValueOnce({
          data: { items: [] },
          error: undefined,
        } as Awaited<ReturnType<typeof runQuery>>);

      const requirements = await getStudentGrowthResourceRequirements(
        {} as Env,
        [
          {
            uid: "10010",
            initialTier: 3,
            tier: null,
            level: null,
            skillEx: null,
            skillNormal: 1,
            skillEnhanced: null,
            skillSub: null,
            equip1: null,
            equip2: null,
            equip3: null,
            equipSpecial: 1,
            targetLevel: null,
            targetSkillEx: null,
            targetSkillNormal: 2,
            targetSkillEnhanced: null,
            targetSkillSub: null,
            targetEquip1: null,
            targetEquip2: null,
            targetEquip3: null,
            targetEquipSpecial: 2,
            targetTier: null,
          },
        ],
        { "10010": { equipments: [] } } as never,
        new Map([
          [
            "10010",
            {
              name: "애용품",
              growthItems: [
                {
                  gearTier: 2,
                  amount: 80,
                  item: {
                    uid: "150",
                    name: "로혼치 사본 페이지",
                    rarity: 1,
                    type: ResourceTypeEnum.Item,
                    category: "material",
                    subCategory: "artifact",
                  },
                },
              ],
            },
          ],
        ]),
      );

      const [item] = requirements["10010"].items;
      expect(item).toMatchObject({ uid: "150", amount: 85, amountsBySource: { gear: 80, skill: 5 } });
    });
  });

  describe("relationship gifts per student", () => {
    const metadata = [
      { uid: "5000", name: "선물 A", rarity: 2, type: ResourceTypeEnum.Item, category: "favor" },
      { uid: "5001", name: "선물 B", rarity: 3, type: ResourceTypeEnum.Item, category: "favor" },
    ];
    const relationships: Array<{ studentId: string; items: Record<string, number> }> = [
      { studentId: "10001", items: { "5000": 3, "5001": 1 } },
      { studentId: "10002", items: { "5000": 2, "5001": 0, "5002": 1.5 } },
      { studentId: "10003", items: {} },
    ];

    it("keeps each student's gift plan apart", () => {
      const byStudent = buildRelationshipGiftResourceRequirementsByStudent(relationships, metadata);

      expect(Object.keys(byStudent).sort()).toEqual(["10001", "10002"]);
      expect(byStudent["10001"].items.map((item) => [item.uid, item.amount, item.source])).toEqual([
        ["5000", 3, "relationship"],
        ["5001", 1, "relationship"],
      ]);
      expect(byStudent["10002"].items.map((item) => [item.uid, item.amount])).toEqual([["5000", 2]]);
    });

    it("adds up to the summed gift requirement", () => {
      const byStudent = buildRelationshipGiftResourceRequirementsByStudent(relationships, metadata);
      const summed = buildRelationshipGiftResourceRequirements(relationships, metadata);

      expect(aggregateGrowthResourceRequirements(Object.values(byStudent))).toEqual({
        ...summed,
        skillUnavailable: false,
      });
    });
  });
});
