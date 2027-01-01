import type { TimelineSourceType } from "~/domain/pyroxene-planner";
import type { RecruitmentRuleSet } from "~/domain/recruitment-cost";
import type { RecruitmentTypeEnum } from "~/graphql/graphql";
import type { UtcIsoString } from "~/lib/date-time";
import dayjs from "~/lib/dayjs";
import type { RaidType } from "~/models/content.d";
import type { PyroxeneTimelineItem, PyroxeneTimelineRepeatType } from "~/models/pyroxene-planner";
import type { PickupResources, Timeline } from "./pyroxene-timeline";

export type PyroxeneScheduleContent =
  | {
      kind: "event";
      uid: string;
      name: string;
      imageUrl?: string | null;
      since: UtcIsoString;
      until: UtcIsoString;
      rewardAt?: UtcIsoString;
      earnablePyroxene: number | null;
      tags: string[];
      recruitmentRuleSet?: RecruitmentRuleSet;
      recruitments: {
        recruitmentType: RecruitmentTypeEnum;
        pickup: boolean;
        rerun: boolean;
        until: UtcIsoString | null;
        student: {
          uid: string;
          imageUid?: string | null;
          name: string;
          initialTier: number | null;
          acquisitionType?: string | null;
        } | null;
        // Set when this content merges recruitments from multiple events sharing one
        // recruitment group; identifies which event this particular recruitment belongs to,
        // since favorites are stored per-event rather than per-group.
        sourceContentUid?: string;
      }[];
      recruitmentPool?: {
        tier2Count: number;
        tier3Count: number;
      };
    }
  | {
      kind: "raid";
      uid: string;
      name: string;
      imageUrl?: string | null;
      type: RaidType;
      seasonIndex?: number | null;
      since: UtcIsoString;
      until: UtcIsoString;
    };

export type PyroxeneScheduleFavoriteStudent = {
  contentUid: string;
  studentUid: string;
};

export type PyroxeneScheduleItem = {
  event?: {
    uid: string;
    name: string;
    imageUrl?: string | null;
    since: UtcIsoString | Date;
    until: UtcIsoString | Date;
    rewardAt?: UtcIsoString | Date;
    earnablePyroxene: number | null;
    tags: string[];
    recruitmentRuleSet?: RecruitmentRuleSet;
    recruitments: {
      recruitmentType: RecruitmentTypeEnum;
      pickup: boolean;
      rerun: boolean;
      until: UtcIsoString | null;
      student: {
        uid: string;
        imageUid?: string | null;
        name: string;
        initialTier: number | null;
        acquisitionType?: string | null;
      } | null;
      favorited: boolean;
      sourceContentUid?: string;
    }[];
    recruitmentPool?: {
      tier2Count: number;
      tier3Count: number;
    };
  };
  raid?: {
    uid: string;
    type: RaidType;
    seasonIndex?: number | null;
    name: string;
    imageUrl?: string | null;
    since: UtcIsoString | Date;
    until: UtcIsoString | Date;
  };

  onetimeGain?: {
    uid?: string;
    source: TimelineSourceType;
    date: Date;
    description: string;
    pyroxeneDelta?: number;
    oneTimeTicketDelta?: number;
    tenTimeTicketDelta?: number;
    autoRepurchase?: boolean;
  };
  repeatedGain?: {
    uid?: string;
    source: TimelineSourceType;
    date: Date;
    description: string;
    pyroxeneDelta?: number;
    oneTimeTicketDelta?: number;
    tenTimeTicketDelta?: number;
    repeatType?: PyroxeneTimelineRepeatType;
    repeatIntervalDays?: number;
    repeatCount?: number;
    autoRepurchase?: boolean;
  };
};

export type PyroxeneCollectedSourceCandidate = {
  sourceKey: string;
  title: string;
  description?: string;
};

export function buildPyroxeneDisplayTimeline(
  timeline: Timeline,
  scheduleItems: PyroxeneScheduleItem[],
  displayStartDate: Date,
  initialResources: PickupResources,
): Timeline {
  const timelineEventUids = new Set(
    timeline.flatMap((entry) => (entry.source.type === "event" && entry.source.event ? [entry.source.event.uid] : [])),
  );
  const displayStart = dayjs(displayStartDate);
  const missingEvents = scheduleItems.flatMap((item) => {
    const event = item.event;
    if (
      !event ||
      timelineEventUids.has(event.uid) ||
      !event.recruitments.some(({ pickup, student }) => pickup && student) ||
      !dayjs(event.until).isAfter(displayStart)
    ) {
      return [];
    }

    const date = dayjs(event.since);
    let resources = initialResources;
    for (const entry of timeline) {
      if (entry.date.isAfter(date)) break;
      resources = entry.accumulatedResources;
    }
    return [
      {
        date,
        source: { type: "event" as const, event },
        accumulatedResources: resources,
        resourceDelta: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 },
      },
    ];
  });

  return [...timeline, ...missingEvents].sort((a, b) => a.date.valueOf() - b.date.valueOf());
}

type PyroxeneScheduleEventRecruitment = Extract<PyroxeneScheduleContent, { kind: "event" }>["recruitments"][number];

function favoritedStudentKey(contentUid: string, studentUid: string): string {
  return `${contentUid}:${studentUid}`;
}

function isFavoritedRecruitment(
  entryUid: string,
  recruitment: Pick<PyroxeneScheduleEventRecruitment, "student" | "sourceContentUid">,
  favoritedStudentKeys: ReadonlySet<string>,
): boolean {
  return (
    recruitment.student !== null &&
    favoritedStudentKeys.has(favoritedStudentKey(recruitment.sourceContentUid ?? entryUid, recruitment.student.uid))
  );
}

/** The pickups of a schedule entry that the account has as 관심 학생, matched the way the schedule marks them. */
export function getFavoritedPickupRecruitments<
  T extends Pick<PyroxeneScheduleEventRecruitment, "pickup" | "student" | "sourceContentUid">,
>(
  entry: { uid: string; recruitments: readonly T[] },
  favoritedStudents: readonly PyroxeneScheduleFavoriteStudent[],
): T[] {
  const favoritedStudentKeys = new Set(
    favoritedStudents.map(({ contentUid, studentUid }) => favoritedStudentKey(contentUid, studentUid)),
  );
  return entry.recruitments.filter(
    (recruitment) => recruitment.pickup && isFavoritedRecruitment(entry.uid, recruitment, favoritedStudentKeys),
  );
}

export function buildPyroxeneScheduleItems(
  contents: PyroxeneScheduleContent[],
  favoritedStudents: PyroxeneScheduleFavoriteStudent[],
  timelineItems: PyroxeneTimelineItem[],
): PyroxeneScheduleItem[] {
  const favoritedStudentKeys = new Set(
    favoritedStudents.map(({ contentUid, studentUid }) => favoritedStudentKey(contentUid, studentUid)),
  );
  const items: PyroxeneScheduleItem[] = contents.map((content) => {
    if (content.kind === "event") {
      return {
        event: {
          uid: content.uid,
          name: content.name,
          imageUrl: content.imageUrl ?? null,
          since: content.since,
          until: content.until,
          rewardAt: content.rewardAt,
          earnablePyroxene: content.earnablePyroxene ?? null,
          tags: content.tags,
          recruitmentRuleSet: content.recruitmentRuleSet,
          recruitmentPool: content.recruitmentPool,
          recruitments: content.recruitments.map((recruitment) => ({
            ...recruitment,
            favorited: isFavoritedRecruitment(content.uid, recruitment, favoritedStudentKeys),
          })),
        },
      };
    }

    return {
      raid: {
        uid: content.uid,
        name: content.name,
        imageUrl: content.imageUrl ?? null,
        type: content.type,
        seasonIndex: content.seasonIndex,
        since: content.since,
        until: content.until,
      },
    };
  });

  for (const item of timelineItems) {
    appendTimelineScheduleItem(items, item);
  }

  return items;
}

function appendTimelineScheduleItem(items: PyroxeneScheduleItem[], item: PyroxeneTimelineItem) {
  if (item.source === "buy") {
    if (item.repeatType === "monthly_first") {
      items.push({
        repeatedGain: {
          uid: item.uid,
          source: "buy",
          description: item.description,
          date: new Date(item.eventAt),
          pyroxeneDelta: item.pyroxeneDelta,
          repeatType: item.repeatType,
          repeatCount: item.repeatCount ?? undefined,
        },
      });
      return;
    }

    items.push({
      onetimeGain: {
        uid: item.uid,
        source: "buy",
        description: item.description,
        date: new Date(item.eventAt),
        pyroxeneDelta: item.pyroxeneDelta,
      },
    });
    return;
  }

  if (item.source === "package_onetime" || item.source === "package_ap") {
    if (item.autoRepurchase && item.repeatIntervalDays) {
      items.push({
        repeatedGain: {
          uid: item.uid,
          source: item.source,
          description: item.description,
          date: new Date(item.eventAt),
          pyroxeneDelta: item.pyroxeneDelta,
          repeatType: item.repeatType,
          repeatIntervalDays: item.repeatIntervalDays,
          repeatCount: item.repeatCount ?? undefined,
          autoRepurchase: item.autoRepurchase,
        },
      });
      return;
    }

    items.push({
      onetimeGain: {
        uid: item.uid,
        source: item.source,
        description: item.description,
        date: new Date(item.eventAt),
        pyroxeneDelta: item.pyroxeneDelta,
        autoRepurchase: item.autoRepurchase,
      },
    });
    return;
  }

  if (item.source === "package_daily") {
    items.push({
      repeatedGain: {
        uid: item.uid,
        source: "package_daily",
        description: item.description,
        date: new Date(item.eventAt),
        pyroxeneDelta: item.pyroxeneDelta,
        repeatType: item.repeatType,
        repeatIntervalDays: item.repeatIntervalDays ?? 0,
        repeatCount: item.repeatCount ?? undefined,
        autoRepurchase: item.autoRepurchase,
      },
    });
    return;
  }

  if (item.source === "attendance") {
    items.push({
      repeatedGain: {
        uid: item.uid,
        source: "attendance",
        description: item.description,
        date: new Date(item.eventAt),
        pyroxeneDelta: item.pyroxeneDelta,
        repeatType: item.repeatType,
        repeatIntervalDays: item.repeatIntervalDays ?? 0,
      },
    });
    return;
  }

  items.push({
    onetimeGain: {
      uid: item.uid,
      source: item.source,
      description: item.description,
      date: new Date(item.eventAt),
      pyroxeneDelta: item.pyroxeneDelta,
      oneTimeTicketDelta: item.oneTimeTicketDelta,
      tenTimeTicketDelta: item.tenTimeTicketDelta,
    },
  });
}
