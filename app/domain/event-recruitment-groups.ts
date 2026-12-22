import { isPickupUnavailableRecruitment } from "~/domain/recruitment-notice";
import { formatInstantDateKey } from "~/lib/date-time";

// How a timeline content's page lays out its recruitment list. This runs in the browser, which never runs
// @dtrippers/mollulog-sdk, so it is a copy of the sdk's `pageRecruitmentDisplay` (what other projects compute as the page);
// `test/app/domain/event-recruitment-groups.test.ts` checks that the two agree.

type EventRecruitmentLike = { pickup: boolean; recruitmentType: string; since: string; until: string | null };

/** Recruitments of the same dates, with the dates of the first. */
export type EventRecruitmentDateGroup<R extends EventRecruitmentLike> = {
  since: R["since"];
  until: R["until"];
  recruitments: R[];
};

/**
 * `recruitments` (a page's list) as the page lays them out for a reader in `timeZone`: the pickup and handed-out
 * (`given`) recruitments, featured students before handed-out ones, in groups of the same start and end date, by start
 * (`dateGroups`); and the recruitments that cannot be picked up, in the list's order (`pickupUnavailable`).
 */
export function groupEventRecruitments<R extends EventRecruitmentLike>(
  recruitments: readonly R[],
  timeZone: string,
): { dateGroups: EventRecruitmentDateGroup<R>[]; pickupUnavailable: R[] } {
  const pickup = recruitments.filter((recruitment) => recruitment.pickup || recruitment.recruitmentType === "given");
  const ordered = [
    ...pickup.filter((recruitment) => recruitment.recruitmentType !== "given"),
    ...pickup.filter((recruitment) => recruitment.recruitmentType === "given"),
  ];
  const groups = new Map<string, EventRecruitmentDateGroup<R>>();
  for (const recruitment of ordered) {
    const key = `${formatInstantDateKey(recruitment.since, timeZone)}-${
      recruitment.until ? formatInstantDateKey(recruitment.until, timeZone) : "null"
    }`;
    const group = groups.get(key);
    if (group) group.recruitments.push(recruitment);
    else groups.set(key, { since: recruitment.since, until: recruitment.until, recruitments: [recruitment] });
  }
  return {
    dateGroups: [...groups.values()].sort((a, b) => a.since.localeCompare(b.since)),
    pickupUnavailable: recruitments.filter(isPickupUnavailableRecruitment),
  };
}
