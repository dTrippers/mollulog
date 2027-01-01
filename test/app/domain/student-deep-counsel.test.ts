import { describe, expect, it } from "@jest/globals";
import {
  buildStudentDeepCounsel,
  type DeepCounselRaw,
  deepCounselDisplayValue,
  deepCounselMaxStep,
  deepCounselModifiersUpTo,
  deepCounselStatOrder,
  deepCounselUnit,
  selectDeepCounselRange,
} from "~/domain/student-deep-counsel";
import { ResourceTypeEnum, StudentCatalogStat, StudentCatalogStatModifierKind } from "~/graphql/graphql";

const { Base, Coefficient } = StudentCatalogStatModifierKind;
const stat = (name: string) => name as StudentCatalogStat;

const note = { uid: "n1", name: "고민 쪽지", rarity: 1 };
const diary = { uid: "d1", name: "다이어리", rarity: 2 };
const credit = { uid: "1", name: "크레딧 포인트" };

type RawStep = DeepCounselRaw["steps"][number];
const step = (
  number: number,
  modifiers: RawStep["modifiers"],
  items: Array<[typeof note, number]> = [[note, number]],
  credits = number * 1000,
): RawStep => ({
  step: number,
  modifiers,
  cost: {
    // Out of order on purpose: the screen orders them.
    currencies: [{ amount: credits, currency: credit }],
    items: items.map(([item, amount]) => ({ amount, item })),
  },
});

/** 45 steps: step n adds n 최대 체력 and costs n notes and n thousand credits. */
function fortyFiveSteps(): DeepCounselRaw {
  return {
    steps: Array.from({ length: 45 }, (_, index) =>
      step(index + 1, [{ stat: StudentCatalogStat.MaxHp, kind: Base, value: index + 1 }]),
    ),
    exSkillUnlock: null,
  };
}

const build = (raw: DeepCounselRaw, language: "ko" | "en" = "ko") => buildStudentDeepCounsel(raw, language);

describe("deep counsel totals", () => {
  const deepCounsel = build(fortyFiveSteps());

  it("takes the last step from the data", () => {
    expect(deepCounselMaxStep(deepCounsel)).toBe(45);
    expect(deepCounselMaxStep(build({ steps: [step(1, [])], exSkillUnlock: null }))).toBe(1);
  });

  it("adds nothing to the stat calculation at step 0", () => {
    expect(deepCounselModifiersUpTo(deepCounsel, 0)).toEqual([]);
  });

  it.each([
    [1, 1, 1],
    [22, 253, 253],
    [45, 1035, 1035],
  ])("sums the steps from the start to %i with 누적", (upTo, hp, notes) => {
    const view = selectDeepCounselRange(deepCounsel, upTo, true);
    expect(view).toMatchObject({ fromStep: 0, toStep: upTo });
    expect(view.gains).toEqual([
      {
        stat: StudentCatalogStat.MaxHp,
        key: "maxHp",
        effects: [{ stat: StudentCatalogStat.MaxHp, unit: "amount", raw: hp }],
      },
    ]);
    expect(view.cost.map(({ uid, amount }) => [uid, amount])).toEqual([
      ["n1", notes],
      ["1", hp * 1000],
    ]);
  });

  it.each([
    [0, 0, 1, 1],
    [1, 0, 1, 1],
    [22, 21, 22, 22],
    [45, 44, 45, 45],
  ])("gives only the step into %i without 누적, and the first one at 0", (chosen, fromStep, toStep, hp) => {
    const view = selectDeepCounselRange(deepCounsel, chosen, false);
    expect(view).toMatchObject({ fromStep, toStep });
    expect(view.gains.map(({ effects }) => effects.map(({ raw }) => raw))).toEqual([[hp]]);
    expect(view.cost.map(({ amount }) => amount)).toEqual([hp, hp * 1000]);
  });

  it("gives the first step at 0 with 누적 too", () => {
    expect(selectDeepCounselRange(deepCounsel, 0, true)).toEqual(selectDeepCounselRange(deepCounsel, 0, false));
  });

  it("gives the stored modifiers of the steps taken, for the stat calculation", () => {
    expect(deepCounselModifiersUpTo(deepCounsel, 3)).toEqual([
      { stat: StudentCatalogStat.MaxHp, kind: Base, value: 1 },
      { stat: StudentCatalogStat.MaxHp, kind: Base, value: 2 },
      { stat: StudentCatalogStat.MaxHp, kind: Base, value: 3 },
    ]);
  });
});

describe("deep counsel units", () => {
  it("shows a COEFFICIENT as hundredths of a percent, whatever the stat", () => {
    expect(deepCounselUnit({ stat: StudentCatalogStat.AttackPower, kind: Coefficient, value: 500 })).toBe("percent");
    expect(deepCounselDisplayValue("percent", 500)).toBe(5);
    expect(deepCounselDisplayValue("percent", 29)).toBe(0.29);
  });

  it.each([
    StudentCatalogStat.MaxHp,
    StudentCatalogStat.AttackPower,
    StudentCatalogStat.DefensePower,
    StudentCatalogStat.HealPower,
    StudentCatalogStat.RegenCost,
    StudentCatalogStat.DodgePoint,
  ])("shows a BASE %s as a plain amount", (name) => {
    expect(deepCounselUnit({ stat: name, kind: Base, value: 40 })).toBe("amount");
    expect(deepCounselDisplayValue("amount", 40)).toBe(40);
  });

  it.each([
    StudentCatalogStat.HealRate,
    StudentCatalogStat.AddStreetTerrainFactor,
    StudentCatalogStat.EnhanceExDamageRate,
    StudentCatalogStat.ReduceResistDamagedRate,
  ])("shows a BASE %s as hundredths of a percent", (name) => {
    expect(deepCounselUnit({ stat: name, kind: Base, value: 400 })).toBe("percent");
  });

  it("fails on a stat or a kind it does not know, never skipping or naming it raw", () => {
    const failing = (modifiers: RawStep["modifiers"]) => () =>
      build({ steps: [step(1, modifiers)], exSkillUnlock: null });
    expect(failing([{ stat: stat("NEW_STAT"), kind: Base, value: 1 }])).toThrow("NEW_STAT");
    expect(
      failing([{ stat: StudentCatalogStat.MaxHp, kind: StudentCatalogStatModifierKind.Special, value: 1 }]),
    ).toThrow("SPECIAL");
    // A stat of the client that no tree uses is unknown here too.
    expect(failing([{ stat: StudentCatalogStat.CriticalPoint, kind: Base, value: 1 }])).toThrow("CRITICAL_POINT");
  });

  it("fails on steps that are not numbered 1 to the last, and on no steps", () => {
    expect(() => build({ steps: [step(2, [])], exSkillUnlock: null })).toThrow("out of order");
    expect(() => build({ steps: [step(1, []), step(3, [])], exSkillUnlock: null })).toThrow("out of order");
    expect(() => build({ steps: [], exSkillUnlock: null })).toThrow("no steps");
  });
});

describe("deep counsel stat order", () => {
  const deepCounsel = build({
    steps: [
      step(1, [{ stat: StudentCatalogStat.AddStreetTerrainFactor, kind: Base, value: 100 }]),
      step(2, [{ stat: StudentCatalogStat.HealPower, kind: Coefficient, value: 50 }]),
      step(3, [
        { stat: StudentCatalogStat.EnhanceExDamageRate, kind: Base, value: 37 },
        { stat: StudentCatalogStat.AttackPower, kind: Coefficient, value: 29 },
      ]),
      step(4, [{ stat: StudentCatalogStat.AttackPower, kind: Base, value: 10 }]),
      step(5, [{ stat: StudentCatalogStat.MaxHp, kind: Base, value: 40 }]),
    ],
    exSkillUnlock: null,
  });

  it("puts 최대 체력, 공격력, 방어력 and 치유력 first, then the others by their first step", () => {
    expect(deepCounselStatOrder(deepCounsel)).toEqual([
      StudentCatalogStat.MaxHp,
      StudentCatalogStat.AttackPower,
      StudentCatalogStat.HealPower,
      StudentCatalogStat.AddStreetTerrainFactor,
      StudentCatalogStat.EnhanceExDamageRate,
    ]);
  });

  it("sums a stat's amount and percentage apart, the amount first, and lists only the stats of the range", () => {
    const { gains } = selectDeepCounselRange(deepCounsel, 4, true);
    expect(gains.map(({ stat: name }) => name)).toEqual([
      StudentCatalogStat.AttackPower,
      StudentCatalogStat.HealPower,
      StudentCatalogStat.AddStreetTerrainFactor,
      StudentCatalogStat.EnhanceExDamageRate,
    ]);
    expect(gains[0].effects).toEqual([
      { stat: StudentCatalogStat.AttackPower, unit: "amount", raw: 10 },
      { stat: StudentCatalogStat.AttackPower, unit: "percent", raw: 29 },
    ]);
  });
});

describe("deep counsel costs", () => {
  it("orders items from the highest rarity, then the currencies, in a step and in a total", () => {
    const deepCounsel = build({
      steps: [
        step(
          1,
          [],
          [
            [diary, 3],
            [note, 2],
          ],
          500,
        ),
        step(2, [], [[note, 4]], 700),
      ],
      exSkillUnlock: null,
    });
    expect(deepCounsel.steps[0].cost.map(({ uid }) => uid)).toEqual(["d1", "n1", "1"]);
    expect(selectDeepCounselRange(deepCounsel, 2, true).cost.map(({ uid, amount }) => [uid, amount])).toEqual([
      ["d1", 3],
      ["n1", 6],
      ["1", 1200],
    ]);
  });

  it("gives a currency no rarity background and the right resource type", () => {
    const [item, currency] = build({ steps: [step(1, [])], exSkillUnlock: null }).steps[0].cost;
    expect(item).toMatchObject({ resourceType: ResourceTypeEnum.Item, rarity: 1 });
    expect(currency).toMatchObject({ resourceType: ResourceTypeEnum.Currency, rarity: null });
  });

  it("puts the EX skill unlock as the step after the last, with its cost and no stat", () => {
    const deepCounsel = build({
      steps: [step(1, [])],
      exSkillUnlock: {
        cost: { items: [{ amount: 120, item: note }], currencies: [{ amount: 5_000_000, currency: credit }] },
      },
    });
    expect(deepCounselMaxStep(deepCounsel)).toBe(2);
    const unlock = selectDeepCounselRange(deepCounsel, 2, false);
    expect(unlock).toMatchObject({ fromStep: 1, toStep: 2, gains: [], unlocksExSkill: true });
    expect(deepCounselModifiersUpTo(deepCounsel, 2)).toEqual([]);
    expect(unlock.cost.map(({ uid, amount }) => [uid, amount])).toEqual([
      ["n1", 120],
      ["1", 5_000_000],
    ]);
    expect(selectDeepCounselRange(deepCounsel, 1, true)).toMatchObject({
      unlocksExSkill: false,
      cost: [{ amount: 1 }, { amount: 1000 }],
    });
    expect(selectDeepCounselRange(deepCounsel, 2, true)).toMatchObject({
      unlocksExSkill: true,
      cost: [{ amount: 121 }, { amount: 5_001_000 }],
    });
  });
});

describe("deep counsel names", () => {
  const localized = (value: string, language: "en" | "ja" | "ko") => ({ value, language });
  const raw = (localizedName: ReturnType<typeof localized> | null): DeepCounselRaw => ({
    steps: [
      {
        step: 1,
        modifiers: [],
        cost: { items: [{ amount: 1, item: { ...note, localizedName } }], currencies: [] },
      },
    ],
    exSkillUnlock: null,
  });

  it("uses the Korean name on the Korean site", () => {
    expect(build(raw(localized("Worry Memo", "en"))).steps[0].cost[0]).toMatchObject({ name: "고민 쪽지" });
    expect(build(raw(localized("Worry Memo", "en"))).steps[0].cost[0]).not.toHaveProperty("nameLanguage");
  });

  it("uses the English name, else the Japanese one with its language, on the English site", () => {
    expect(build(raw(localized("Worry Memo", "en")), "en").steps[0].cost[0]).toMatchObject({ name: "Worry Memo" });
    expect(build(raw(localized("悩みメモ", "ja")), "en").steps[0].cost[0]).toMatchObject({
      name: "悩みメモ",
      nameLanguage: "ja",
    });
  });

  it("says that a name is unavailable rather than showing the Korean one on the English site", () => {
    const [entry] = build(raw(null), "en").steps[0].cost;
    expect(entry.name).toBe("Name unavailable");
    expect(entry.name).not.toContain("고민");
  });
});
