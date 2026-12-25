// What the recruitment guide (/guide/recruitment) shows, derived from the rules the recruitment simulator ships, so the
// guide can never disagree with it: the rates of one pull, the odds of a pickup student within n pulls from stack 0, and
// what those pulls cost. The guide reads no saved user value; everyone sees the same example.

import { CALL_CHARGE_CEILING, CALL_CHARGE_MIDPOINT } from "~/domain/recruitment-call-charge-simulation";
import { RECRUITMENT_PERK_TEN_PULL_THRESHOLDS } from "~/domain/recruitment-cost";
import {
  calculateRecruitmentOdds,
  calculateRecruitmentSpending,
  getOddsAxisMax,
  probabilityWithin,
  type RecruitmentOdds,
} from "~/domain/recruitment-simulation";
import {
  createDefaultRecruitmentRateTable,
  DEFAULT_PICKUP_STUDENT_RATE_BY_TIER,
  type RecruitmentPoolSnapshot,
  type SimulationStudent,
} from "~/domain/recruitment-simulator";
import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";
import { defineMessages } from "~/lib/messages";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";

// The day the text of the guide (/guide and /guide/recruitment) last changed, which the sitemap gives as `lastmod`. Set
// it to the release day when that text changes: a date that moves on its own makes search engines ignore it.
export const GUIDE_CONTENT_UPDATED_ON = "2026-12-24";

/** The stack at which a ★3 student is guaranteed, and the one at which the pickup student is. */
export const GUIDE_STACK_STAR3_GUARANTEE = CALL_CHARGE_MIDPOINT;
export const GUIDE_STACK_PICKUP_GUARANTEE = CALL_CHARGE_CEILING;

/** The pulls the rate picture stands for. */
export const GUIDE_RATE_SAMPLE_PULLS = 1000;

/** The recruitments of one ten-pull step on the "필요한 청휘석" slider. */
export const GUIDE_NEED_PULL_STEP = 10;
export const GUIDE_NEED_DEFAULT_PULLS = 100;

/** The mileage values at which a 10-pull ticket is given (what the simulator and the pyroxene planner use). */
export const GUIDE_MILEAGE_TICKET_THRESHOLDS: readonly number[] = RECRUITMENT_PERK_TEN_PULL_THRESHOLDS;

export type GuideRateKind = "pickup" | "fes";

export type GuideRateTone = "pickup" | "fesTier3" | "tier3" | "tier2" | "tier1";

export type GuideRateGroup = {
  tone: GuideRateTone;
  label: string;
  /** Students of this group per `GUIDE_RATE_SAMPLE_PULLS` pulls, on average. */
  count: number;
  /** The group's share of one pull, in percent. */
  percent: number;
};

/**
 * Of a 페스 recruitment's ★3 share, the part of the other 페스 ★3 students together. The simulator draws a ★3
 * student that is not the pickup uniformly from its pool, so it has no such split; this value is not computed from a
 * shipped rule. It is the figure 나무위키 gives, and the official game guide confirms only the ★3 total (6%).
 */
export const GUIDE_FES_OTHER_FES_TIER3_RATE = 0.009;

const EXAMPLE_PICKUP_UID = "guide-example-pickup";

function exampleStudent(uid: string, initialTier: number): SimulationStudent {
  return {
    uid,
    name: uid,
    initialTier,
    attackType: "explosion" as Attack,
    defenseType: "light" as Defense,
    role: "striker" as SimulationStudent["role"],
  };
}

// One ★3 pickup and one student of each other tier, which is all the rate table and the odds of a single pickup read.
function exampleSnapshot(recruitmentType: "usual" | "fes"): RecruitmentPoolSnapshot {
  const pickup = exampleStudent(EXAMPLE_PICKUP_UID, 3);
  return {
    recruitmentGroupUid: "guide-example",
    recruitmentType: recruitmentType as RecruitmentTypeEnum,
    startAt: "2026-12-22T00:00:00.000Z",
    pickupStudents: [{ ...pickup, recruitmentType: "usual" as RecruitmentTypeEnum }],
    nonPickupStudentsByTier: {
      tier1: [exampleStudent("guide-example-1", 1)],
      tier2: [exampleStudent("guide-example-2", 2)],
      tier3: [pickup, exampleStudent("guide-example-3", 3)],
    },
  };
}

const perThousand = (rate: number) => Math.round(rate * GUIDE_RATE_SAMPLE_PULLS);
const toGroup = (tone: GuideRateTone, label: string, rate: number): GuideRateGroup => ({
  tone,
  label,
  count: perThousand(rate),
  percent: Math.round(rate * 1000) / 10,
});

/**
 * Who comes out of 1,000 pulls on average, from the simulator's default rate table: the pickup student, the other ★3, ★2
 * and ★1. A 페스 recruitment doubles the ★3 share but not one pickup student's rate; its other ★3 students split into
 * those only a 페스 offers and the rest (`GUIDE_FES_OTHER_FES_TIER3_RATE`). Stacks and the ten-pull's ★2 guarantee are not
 * counted.
 */
const rateGroupMessages = defineMessages({
  ko: { pickup: "픽업 학생", fesTier3: "다른 페스 ★3", remainingTier3: "그 밖의 ★3", otherTier3: "다른 ★3" },
  en: { pickup: "Pick-Up Student", fesTier3: "Other Fest ★3", remainingTier3: "Remaining ★3", otherTier3: "Other ★3" },
});

export function getGuideRateGroups(
  kind: GuideRateKind,
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): GuideRateGroup[] {
  const t = rateGroupMessages[language];
  const table = createDefaultRecruitmentRateTable(
    exampleSnapshot(kind === "fes" ? "fes" : "usual"),
    EXAMPLE_PICKUP_UID,
  );
  const slot = table.normalSlot;
  const pickupRate = table.pickupRates[EXAMPLE_PICKUP_UID] ?? DEFAULT_PICKUP_STUDENT_RATE_BY_TIER.tier3;
  const otherTier3 = slot.tier3 - pickupRate;
  if (kind === "fes") {
    return [
      toGroup("pickup", t.pickup, pickupRate),
      toGroup("fesTier3", t.fesTier3, GUIDE_FES_OTHER_FES_TIER3_RATE),
      toGroup("tier3", t.remainingTier3, otherTier3 - GUIDE_FES_OTHER_FES_TIER3_RATE),
      toGroup("tier2", "★2", slot.tier2),
      toGroup("tier1", "★1", slot.tier1),
    ];
  }
  return [
    toGroup("pickup", t.pickup, pickupRate),
    toGroup("tier3", t.otherTier3, otherTier3),
    toGroup("tier2", "★2", slot.tier2),
    toGroup("tier1", "★1", slot.tier1),
  ];
}

let needOdds: RecruitmentOdds | null = null;

/** The odds of the one pickup student within n pulls, from stack 0 (what the simulator calculates for one pickup target). */
export function getGuideNeedOdds(): RecruitmentOdds {
  if (!needOdds) {
    const odds = calculateRecruitmentOdds({
      snapshot: exampleSnapshot("usual"),
      ruleSet: "call_charge_v1",
      targets: [EXAMPLE_PICKUP_UID],
    });
    if (!odds) throw new Error("the guide's example recruitment has a target but no odds");
    needOdds = odds;
  }
  return needOdds;
}

/** The pulls the guide's chart ends at: the stack at which the pickup student is certain. */
export function getGuideNeedAxisMax(): number {
  return getOddsAxisMax(getGuideNeedOdds());
}

export type GuideRecruitmentNeed = {
  pulls: number;
  /** P(the pickup student is recruited within `pulls` pulls) from stack 0. */
  probability: number;
  /** Whether the pickup student is certain by then, rather than only very likely. */
  certain: boolean;
  /** Pyroxene paid for `pulls` pulls, the 10-pull tickets that mileage gives (used right away) taken out. */
  pyroxene: number;
  tickets: number;
};

// Below this the remaining chance is a rounding remainder of the sums, not a chance.
const CERTAIN_PROBABILITY = 1 - 1e-9;

export function getGuideRecruitmentNeed(pulls: number): GuideRecruitmentNeed {
  const clamped = Math.min(Math.max(0, Math.round(pulls)), getGuideNeedAxisMax());
  const probability = probabilityWithin(getGuideNeedOdds(), clamped);
  const spending = calculateRecruitmentSpending({ ruleSet: "call_charge_v1", pulls: clamped });
  return {
    pulls: clamped,
    probability,
    certain: probability >= CERTAIN_PROBABILITY,
    pyroxene: spending.pyroxene,
    tickets: spending.tickets,
  };
}

// ---- 스택 이월 example ----

/** The day the carry-over example's recruitments started; the example is a fixed record, not live data. */
export const GUIDE_CARRY_OVER_EXAMPLE_DATE = "2026-12-22";

export type GuideCarryOverStudent = { uid: string; name: string; variant: string | null };
export type GuideCarryOverRecruited = GuideCarryOverStudent & { pulls: number };

export type GuideCarryOverRow = {
  id: "regular" | "limited";
  label: string;
  stackLabel: string;
  /** Pulls of this period without its pickup student coming out, per pickup student. */
  recruited: readonly GuideCarryOverRecruited[];
  /** Where the stack goes on to. A line may name students (미래시's forecast) or only the kind of recruitment. */
  next: readonly { label: string; students: readonly GuideCarryOverStudent[] }[];
};

// The recruitments that started on 2026/12/22 (BAQL) and the forecast of the ones after them (미래시), as of that day.
export const GUIDE_CARRY_OVER_ROWS: readonly GuideCarryOverRow[] = [
  {
    id: "regular",
    label: "통상",
    stackLabel: "모집 스택",
    recruited: [
      { uid: "20061", name: "카스미", variant: "수영복", pulls: 30 },
      { uid: "10097", name: "모에", variant: "수영복", pulls: 20 },
      { uid: "20037", name: "후부키", variant: "수영복", pulls: 10 },
    ],
    next: [
      {
        label: "다음 통상 모집",
        students: [
          { uid: "10151", name: "안나", variant: null },
          { uid: "20062", name: "에리나", variant: null },
        ],
      },
    ],
  },
  {
    id: "limited",
    label: "한정",
    stackLabel: "특별 스택",
    recruited: [
      { uid: "10123", name: "세이아", variant: "수영복", pulls: 50 },
      { uid: "10124", name: "하스미", variant: "수영복", pulls: 30 },
    ],
    next: [
      {
        label: "다음 한정 모집",
        students: [
          { uid: "10153", name: "히후미", variant: "레이싱" },
          { uid: "20063", name: "아즈사", variant: "레이싱" },
        ],
      },
      { label: "다음 페스 모집", students: [] },
      { label: "다음 리콜렉트·앙코르 모집", students: [] },
    ],
  },
];

const carryOverMessages = defineMessages({
  ko: {
    regular: { label: "통상", stackLabel: "모집 스택", next: { standard: "다음 통상 모집" } },
    limited: {
      label: "한정",
      stackLabel: "특별 스택",
      next: { limited: "다음 한정 모집", fest: "다음 페스 모집", recollect: "다음 리콜렉트·앙코르 모집" },
    },
  },
  en: {
    regular: { label: "Standard", stackLabel: "Recruitment Charge", next: { standard: "Next Standard Recruitment" } },
    limited: {
      label: "Limited",
      stackLabel: "Unique Recruitment Charge",
      next: {
        limited: "Next Limited Recruitment",
        fest: "Next Fest Recruitment",
        recollect: "Next Recollection or Encore Recruitment",
      },
    },
  },
});

/** The carry-over example with its labels in the page's language; student names stay as recorded above. */
export function getGuideCarryOverRows(language: SiteLanguage = DEFAULT_SITE_LANGUAGE): GuideCarryOverRow[] {
  return GUIDE_CARRY_OVER_ROWS.map((row) => {
    const t = carryOverMessages[language][row.id];
    return {
      ...row,
      label: t.label,
      stackLabel: t.stackLabel,
      // The languages list a row's recruitments in the order the row does.
      next: Object.values(t.next).map((label, index) => ({ label, students: row.next[index]?.students ?? [] })),
    };
  });
}

/** The stack a row ends with: the pulls of all its pickup students together. */
export function getGuideCarryOverStack(row: GuideCarryOverRow): number {
  return row.recruited.reduce((total, student) => total + student.pulls, 0);
}

// ---- the link to the recruitment simulator ----

export type GuideSimulatorCandidate = {
  uid: string;
  startAt: string;
  endAt: string | null;
  /** Whether the simulator accepts the content (`FutureContent.simulatorAvailable`). */
  simulatorAvailable: boolean;
};

/**
 * The event the guide's simulator link leads to: of the events running now that the simulator accepts, the one that
 * started last. Null when none runs, so the guide leaves the link out.
 */
export function selectGuideSimulatorEventUid(contents: readonly GuideSimulatorCandidate[], now: string): string | null {
  const nowTime = Date.parse(now);
  const running = contents.filter(
    (content) =>
      content.simulatorAvailable &&
      Date.parse(content.startAt) <= nowTime &&
      (content.endAt === null || Date.parse(content.endAt) > nowTime),
  );
  running.sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt) || a.uid.localeCompare(b.uid));
  return running[0]?.uid ?? null;
}

export function guideSimulatorPath(eventUid: string): string {
  return `/events/${eventUid}/recruitment-simulator`;
}
