import { getRaidSeasonIdentityUid } from "@dtrippers/mollulog-sdk";
import type { MinigameConfig } from "~/domain/event-shop";
import type { RecruitmentPeriod } from "~/domain/recruitment-period-notice";
import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";
import { cacheKey, fetchRouteCached } from "~/lib/cache";
import { mapWithConcurrencyLimit } from "~/lib/concurrency";
import { isInstantAfter, normalizeInstant, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import type { Role } from "~/models/content.d";
import { getEventMinigameType } from "~/models/event-content";
import { recruitmentEntryKey, rerunOrder } from "~/domain/recruitment-identity";
import { getRecruitmentGroupsByUidsStrict } from "~/models/recruitment";
import {
  type PageRecruitment,
  type PageShownRecruitment,
  pagePrimaryRecruitmentPeriod,
  pageRecruitmentListsByPeriod,
  readPageRecruitments,
} from "~/models/recruitment-pages.server";
import type { TimelineContent } from "~/models/timeline-content";
import { getTimelineContents } from "~/models/timeline-dates.server";
import { getUpcomingRaidContents, type RaidInfo } from "./raid-content";

export type RecruitmentInfo = {
  recruitmentType: RecruitmentTypeEnum;
  pickup: boolean;
  /** Null for a student named only by name, whose 신규/복각 is not known. */
  rerun: boolean | null;
  since: UtcIsoString;
  until: UtcIsoString | null;
  studentName: string;
  /** The student's uid a favorite takes; null for a student named only by name, which takes no favorite. */
  favoriteKey: string | null;
  /** The list key on screen (`recruitmentEntryKey`); never a favorite or record key. */
  entryKey: string;
  /** The BAQL group a record of this recruitment belongs to; null for a forecast, which takes no record. */
  recruitmentGroupUid: string | null;
  student: {
    uid: string;
    attackType?: Attack;
    defenseType?: Defense;
    role?: Role;
    schaleDbId?: string | null;
  } | null;
};

export type FutureContent = TimelineContent & {
  minigameType: MinigameConfig["minigameType"] | null;
  recruitments: RecruitmentInfo[];
  recruitmentPeriod: RecruitmentPeriod | null;
  raidInfo?: RaidInfo;
  /**
   * The uid of a raid row's season, the same whether BAQL lists its `gl` schedule or not; the season page checks a
   * return from futures against it. Null for a raid row without a season page.
   */
  raidSeasonUid?: string | null;
};

function normalizeInstantValue(value: string | Date | null | undefined): string | null {
  if (value == null) {
    return null;
  }

  return normalizeInstant(value instanceof Date ? value.toISOString() : value);
}

export function normalizeFutureContentDates(content: FutureContent): FutureContent {
  return {
    ...content,
    startAt: normalizeInstantValue(content.startAt) ?? normalizeInstant(content.startAt),
    endAt: normalizeInstantValue(content.endAt),
    featuredUntil: normalizeInstantValue(content.featuredUntil),
    recruitmentPeriod: content.recruitmentPeriod
      ? {
          startAt:
            normalizeInstantValue(content.recruitmentPeriod.startAt) ??
            normalizeInstant(content.recruitmentPeriod.startAt),
          endAt: normalizeInstantValue(content.recruitmentPeriod.endAt),
        }
      : null,
    recruitments: content.recruitments.map((recruitment) => ({
      ...recruitment,
      since: normalizeInstantValue(recruitment.since) ?? normalizeInstant(recruitment.since),
      until: normalizeInstantValue(recruitment.until),
    })),
  };
}

/**
 * A page's recruitments in 미래시's order: within each recruitment period, 신규, then a student named only by name
 * (`rerunOrder`), then 복각 (stable), and within each of these, the students the page's run hands out first, then the period's students in the period's order. The
 * handed-out students belong with the page's first period, whose dates they take; with no period they stand alone.
 * Each period is sorted on its own, so a later period never rises above an earlier one.
 */
export function futureRecruitmentList(
  page: PageRecruitment | undefined,
  studentUids: string[] | null,
): PageShownRecruitment[] {
  const { periods, handedOut } = pageRecruitmentListsByPeriod(page, studentUids);
  const [first = [], ...rest] = periods;
  return [[...handedOut, ...first], ...rest].flatMap((recruitments) =>
    [...recruitments].sort((a, b) => rerunOrder(a.rerun) - rerunOrder(b.rerun)),
  );
}

// Recruitments as 미래시 shows them, in the given order (`futureRecruitmentList`).
export function toRecruitmentInfos(recruitments: readonly PageShownRecruitment[]): RecruitmentInfo[] {
  return recruitments.map((r) => ({
    recruitmentType: r.recruitmentType,
    pickup: r.pickup,
    rerun: r.rerun,
    since: toUtcIso(r.since),
    until: r.until ? toUtcIso(r.until) : null,
    studentName: r.studentName,
    favoriteKey: r.student?.uid ?? null,
    entryKey: recruitmentEntryKey(r),
    recruitmentGroupUid: r.recruitmentGroupUid,
    student: r.student
      ? {
          uid: r.student.uid,
          attackType: r.student.attackType,
          defenseType: r.student.defenseType,
          role: r.student.role as Role | undefined,
          schaleDbId: r.student.schaleDbId,
        }
      : null,
  }));
}

export async function getFutureContents(
  env: Env,
  forceRefresh = false,
  ctx?: ExecutionContext,
): Promise<FutureContent[]> {
  const allEnriched = await fetchRouteCached(
    env,
    ctx,
    // Version 11: a recruitment may be a featured student named only by name (`entryKey`, null `favoriteKey`).
    cacheKey("route", "futures", 11, "all"),
    async () => {
      const [contents, upcomingRaidContents] = await Promise.all([
        getTimelineContents(env, nowUtcIso(), { forceRefresh, ctx }),
        getUpcomingRaidContents(env, { forceRefresh, ctx }),
      ]);
      const upcomingRaidMap = new Map(upcomingRaidContents.map((content) => [content.uid, content]));
      const recruitmentGroupUids = contents
        .map((content) => content.recruitmentGroupUid)
        .filter((uid) => uid !== null) as string[];
      // A content that names a BAQL group BAQL does not have fails the read; a forecast period needs no group.
      const recruitmentGroups = await getRecruitmentGroupsByUidsStrict(env, recruitmentGroupUids, forceRefresh);
      const pages = await readPageRecruitments(
        env,
        contents,
        new Map(recruitmentGroups.map((group) => [group.uid, group])),
        { ctx, forceRefresh },
      );

      // Enrich only when rebuilding the shared route cache, with bounded source lookups.
      return mapWithConcurrencyLimit(contents, 4, async (content) => {
        const page = pages.get(content.uid);
        const recruitmentPeriod = pagePrimaryRecruitmentPeriod(page);

        if (content.contentType === "raid") {
          const raidSchedule = upcomingRaidMap.get(content.uid)?.raidSchedule;
          return {
            ...content,
            minigameType: null,
            recruitments: [],
            recruitmentPeriod,
            raidInfo: upcomingRaidMap.get(content.uid)?.raidInfo,
            raidSeasonUid: raidSchedule ? getRaidSeasonIdentityUid(raidSchedule) : null,
          };
        }

        // Broadcasts and Korean dubbing are entered by hand and never carry an event minigame.
        const minigameType =
          content.contentType === "live" || content.contentType === "ko_voice"
            ? null
            : await getEventMinigameType(env, content, forceRefresh);

        return {
          ...content,
          minigameType,
          recruitments: toRecruitmentInfos(futureRecruitmentList(page, content.recruitmentGroupStudentUids)),
          recruitmentPeriod,
        };
      });
    },
    forceRefresh,
  );

  const now = nowUtcIso();
  return allEnriched
    .map(normalizeFutureContentDates)
    .filter((content) => (content.endAt ? isInstantAfter(content.endAt, now) : isInstantAfter(content.startAt, now)));
}
