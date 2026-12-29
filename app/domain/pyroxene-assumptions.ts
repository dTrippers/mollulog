import type { PyroxenePickupChance } from "~/domain/pyroxene-planner";
import type { PyroxeneScheduleItem } from "~/domain/pyroxene-schedule";
import { PYROXENE_PICKUP_CHANCE_TEXT } from "~/domain/pyroxene-text";
import { getFreeRecruitmentPulls } from "~/domain/pyroxene-timeline";
import { getRecruitmentChargeScope, RECRUITMENT_PERK_TEN_PULL_THRESHOLDS } from "~/domain/recruitment-cost";
import dayjs from "~/lib/dayjs";
import type { SiteLanguage } from "~/lib/site-language";

export const PYROXENE_PICKUP_CHANCE_OPTIONS = [
  {
    label: "평균 (천장 미반영)",
    value: "average",
    description: "픽업 확률대로 뽑았을 때의 평균 횟수로 계산해요.",
  },
  {
    label: "평균",
    value: "average_pity",
    description: "천장에서 픽업을 확정한다고 보고 평균 횟수를 계산해요.",
  },
  {
    label: "천장",
    value: "ceil",
    description: "모든 픽업 학생을 천장에서 얻는다고 보고 계산해요.",
  },
] satisfies { label: string; value: PyroxenePickupChance; description: string }[];

/**
 * "average" ignores the pity and gives an unrealistically low pull count, so it is deprecated: it stays
 * selectable only for someone already using it, and is not offered to anyone else, new users included.
 */
const DEPRECATED_PYROXENE_PICKUP_CHANCES: readonly PyroxenePickupChance[] = ["average"];

/** The basis options to offer, given the bases currently in use (a deprecated one stays only while in use). */
export function getOfferedPickupChanceOptions(
  inUse: readonly (PyroxenePickupChance | null | undefined)[],
  language: SiteLanguage = "ko",
) {
  const offered = PYROXENE_PICKUP_CHANCE_OPTIONS.filter(
    ({ value }) => !DEPRECATED_PYROXENE_PICKUP_CHANCES.includes(value) || inUse.includes(value),
  );
  if (language === "ko") return offered;
  return offered.map(({ value }) => ({ value, ...PYROXENE_PICKUP_CHANCE_TEXT[language][value] }));
}

export type PyroxeneRecruitmentRule =
  | { kind: "none" }
  | { kind: "legacy" }
  | { kind: "rework" }
  | { kind: "mixed"; firstReworkEventName: string };

export type PyroxeneCalculationAssumptions = {
  recruitmentRule: PyroxeneRecruitmentRule;
  pickupChance: PyroxenePickupChance;
  showsRange: boolean;
  recruitmentPerks: boolean;
  freeRecruitment: boolean;
};

export function buildPyroxeneCalculationAssumptions(
  scheduleItems: PyroxeneScheduleItem[],
  pickupChance: PyroxenePickupChance,
  from: Date,
): PyroxeneCalculationAssumptions {
  const displayStart = dayjs(from);
  const targetEvents = scheduleItems.flatMap((item) => {
    const event = item.event;
    if (
      !event?.recruitments.some(
        ({ pickup, student, recruitmentType }) => pickup && student && recruitmentType !== "given",
      ) ||
      !dayjs(event.until).isAfter(displayStart)
    ) {
      return [];
    }
    return [event];
  });

  const reworkEvents = targetEvents
    .filter((event) => (event.recruitmentRuleSet ?? "legacy_points") === "call_charge_v1")
    .sort((left, right) => dayjs(left.since).valueOf() - dayjs(right.since).valueOf());
  const hasLegacyEvent = targetEvents.some(
    (event) => (event.recruitmentRuleSet ?? "legacy_points") === "legacy_points",
  );
  const hasReworkEvent = reworkEvents.length > 0;

  let recruitmentRule: PyroxeneRecruitmentRule;
  if (hasLegacyEvent && hasReworkEvent) {
    recruitmentRule = { kind: "mixed", firstReworkEventName: reworkEvents[0].name };
  } else if (hasReworkEvent) {
    recruitmentRule = { kind: "rework" };
  } else if (hasLegacyEvent) {
    recruitmentRule = { kind: "legacy" };
  } else {
    recruitmentRule = { kind: "none" };
  }

  return {
    recruitmentRule,
    pickupChance,
    showsRange: pickupChance !== "ceil",
    recruitmentPerks: targetEvents.some(
      (event) =>
        event.recruitmentRuleSet === "call_charge_v1" &&
        event.recruitments.some(
          ({ pickup, recruitmentType }) => pickup && getRecruitmentChargeScope(recruitmentType) !== null,
        ),
    ),
    freeRecruitment: targetEvents.some((event) => getFreeRecruitmentPulls(event, displayStart) > 0),
  };
}

export function getPyroxeneRuleLabel(rule: PyroxeneRecruitmentRule, language: SiteLanguage = "ko"): string | null {
  if (rule.kind === "none") return null;
  if (language === "en") return rule.kind === "legacy" ? "Before Recruitment Rework" : "After Recruitment Rework";
  if (language === "ja") return rule.kind === "legacy" ? "募集改定前のルール" : "募集改定を反映";
  return rule.kind === "legacy" ? "모집 개편 전 규칙" : "모집 개편 반영";
}

export { RECRUITMENT_PERK_TEN_PULL_THRESHOLDS };
