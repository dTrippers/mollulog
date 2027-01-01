import type { ApPlannerState } from "~/domain/ap-planner";
import type { EventShopState } from "~/domain/event-shop-state";
import { buildEventShopStateIdentity } from "~/domain/event-shop-state-key";
import { getJankenStudentGrowthUid, type JankenDefaultProgress } from "~/domain/event-shop/janken";
import type { PlannerStateDocumentV1 } from "~/domain/planner-state";
import type { PyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { nowUtcIso } from "~/lib/date-time";
import { defaultPyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import {
  buildRecruitmentOwnedSnapshot,
  EMPTY_RECRUITMENT_STACKS,
  type RecruitmentOwnedSnapshot,
  type RecruitmentStacks,
} from "~/domain/pyroxene-recruitment-goal";
import { findRecruitmentGroupCompletionEntry } from "~/domain/pyroxene-recruitment-group-entry";
import type { ShopAvailableEvent } from "~/models/event-content";
import {
  getEventContentSchedule,
  getEventMetadata,
  getEventShopContent,
  getShopAvailableEvents,
} from "~/models/event-content";
import { getEventShopStates } from "~/models/event-shop-state";
import { getUserFavoritedStudents } from "~/models/favorite-students";
import { getPlannerState } from "~/models/planner-state";
import type { PyroxeneEventData, PyroxeneTimelineItem } from "~/models/pyroxene-planner";
import { getPyroxeneUserState } from "~/models/pyroxene-planner";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getAllStudents } from "~/models/student";
import { getUserResourceInventoryMapByItemUids } from "~/models/user-resource-inventory";
import type { RecruitmentGroup } from "~/models/recruitment";
import { getRecruitmentGroupsByUids } from "~/models/recruitment";
import { getRecruitmentResultsByRecruitmentGroupUids } from "~/models/recruitment-result.server";
import type { TimelineContent } from "~/models/timeline-content.server";
import { getTimelineContentDatesByContentUid, getTimelineContents } from "~/models/timeline-dates.server";
import type { PyroxenePlannerContent } from "~/views/pyroxene";
import { getPyroxenePlannerContents } from "~/views/pyroxene";
import { KOREAN_PLANNER_NAMER, type PlannerNamer } from "~/views/planner-namer";

type SourceStatus = "available" | "unavailable";

export type IntegratedPlannerRecruitmentGroup = Pick<RecruitmentGroup, "uid" | "startAt" | "endAt">;

export type IntegratedPlannerAccountState = {
  latestResources: {
    pyroxene: number;
    oneTimeTicket: number;
    tenTimeTicket: number;
    inputAt: string | null;
    recruitmentStacks: RecruitmentStacks;
  };
  timelineItems: PyroxeneTimelineItem[];
  options: PyroxenePlannerOptions;
  eventData: PyroxeneEventData[];
  collectedSourceKeys: string[];
  favoritedStudents: { contentUid: string; studentUid: string }[];
  recruitedStudentUids: string[] | null;
  recruitedStudentTiers: Record<string, number> | null;
  // Owned tiers and held eleph of the favorited pickup students; null when either source is unavailable.
  recruitmentOwnedSnapshot: RecruitmentOwnedSnapshot | null;
  jankenProgress: PlannerStateDocumentV1["jankenProgress"];
  cardGameProgress: NonNullable<PlannerStateDocumentV1["cardGameProgress"]>;
  eventLocationProgress: NonNullable<PlannerStateDocumentV1["eventLocationProgress"]>;
  recruitmentCompletions: { eventUid: string; recruitmentGroupUid: string }[];
  apPlanner: ApPlannerState | null;
};

type EventShopContent = NonNullable<Awaited<ReturnType<typeof getEventShopContent>>>;

type ExplicitShopDates = {
  startAt: string | null;
  endAt: string | null;
};

function resolveExplicitShopDates(
  shopSchedule: Awaited<ReturnType<typeof getEventContentSchedule>>,
  canonicalShopDates: Awaited<ReturnType<typeof getTimelineContentDatesByContentUid>>,
): ExplicitShopDates {
  if (shopSchedule?.startAt && shopSchedule.endAt) {
    return { startAt: shopSchedule.startAt, endAt: shopSchedule.endAt };
  }
  if (canonicalShopDates?.startAt && canonicalShopDates.endAt) {
    return { startAt: canonicalShopDates.startAt, endAt: canonicalShopDates.endAt };
  }
  return { startAt: null, endAt: null };
}

export type IntegratedPlannerShopEvent = {
  status: SourceStatus;
  timelineUid: string;
  name: string;
  shopStateUid: string | null;
  startAt: string | null;
  endAt: string | null;
  content: EventShopContent | null;
  accountState: EventShopState | null;
  accountStateStatus: SourceStatus;
  jankenStudentGrowthUid: string | null;
  jankenDefaultProgress: JankenDefaultProgress | null;
};

export type IntegratedPlannerTimelineEvent = Pick<
  TimelineContent,
  | "uid"
  | "name"
  | "startAt"
  | "endAt"
  | "endless"
  | "imageUrl"
  | "imageBlurhash"
  | "runType"
  | "contentType"
  | "contentUid"
  | "shopContentUid"
  | "tags"
>;

export type IntegratedPlannerData = {
  pyroxeneSchedules: PyroxenePlannerContent[];
  pyroxeneSchedulesStatus: SourceStatus;
  timelineEvents: IntegratedPlannerTimelineEvent[];
  timelineEventsStatus: SourceStatus;
  recruitmentGroups: IntegratedPlannerRecruitmentGroup[];
  recruitmentGroupsStatus: SourceStatus;
  accountState: IntegratedPlannerAccountState | null;
  accountStateStatus: SourceStatus;
  shopEvents: IntegratedPlannerShopEvent[];
  shopEventsStatus: SourceStatus;
};

export async function getIntegratedPlannerData(
  env: Env,
  userId: number | null,
  ctx?: ExecutionContext,
  // The names of the page's language. Without it the data carries Korean names.
  namer: PlannerNamer = KOREAN_PLANNER_NAMER,
): Promise<IntegratedPlannerData> {
  const [pyroxeneSchedulesResult, timelineEventsResult, shopAvailableEventsResult] = await Promise.allSettled([
    getPyroxenePlannerContents(env, false, ctx, namer),
    getTimelineContents(env, nowUtcIso(), { ctx }),
    getShopAvailableEvents(env, ctx),
  ]);

  const pyroxeneSchedules = pyroxeneSchedulesResult.status === "fulfilled" ? pyroxeneSchedulesResult.value : [];
  const pyroxeneSchedulesStatus: SourceStatus =
    pyroxeneSchedulesResult.status === "fulfilled" ? "available" : "unavailable";
  const timelineEventsStatus: SourceStatus = timelineEventsResult.status === "fulfilled" ? "available" : "unavailable";
  const timelineEvents: IntegratedPlannerTimelineEvent[] =
    timelineEventsResult.status === "fulfilled"
      ? timelineEventsResult.value
          .filter(
            (content) =>
              content.contentType === "event" ||
              content.contentType === "main_story" ||
              content.contentType === "pickup",
          )
          .map((content) => ({ ...content, name: namer.content(content) }))
          .map(
            ({
              uid,
              name,
              startAt,
              endAt,
              endless,
              imageUrl,
              imageBlurhash,
              runType,
              contentType,
              contentUid,
              shopContentUid,
              tags,
            }) => ({
              uid,
              name,
              startAt,
              endAt,
              endless,
              imageUrl,
              imageBlurhash,
              runType,
              contentType,
              contentUid,
              shopContentUid,
              tags,
            }),
          )
      : [];

  let recruitmentGroups: IntegratedPlannerRecruitmentGroup[] = [];
  let recruitmentGroupsStatus: SourceStatus = "available";
  if (pyroxeneSchedulesStatus === "available") {
    const recruitmentGroupUids = [
      ...new Set(
        pyroxeneSchedules.flatMap((content) =>
          content.kind === "event" && content.recruitmentGroupUid && content.recruitments.length > 0
            ? [content.recruitmentGroupUid]
            : [],
        ),
      ),
    ];
    try {
      const groups = await getRecruitmentGroupsByUids(env, recruitmentGroupUids, false);
      recruitmentGroups = groups.map(({ uid, startAt, endAt }) => ({ uid, startAt, endAt }));
    } catch {
      recruitmentGroupsStatus = "unavailable";
    }
  } else {
    recruitmentGroupsStatus = "unavailable";
  }

  // A shop's event takes the name of its row, which every shop event has among the current rows.
  const eventNamesByUid = new Map(
    (timelineEventsResult.status === "fulfilled" ? timelineEventsResult.value : []).map((content) => [
      content.uid,
      namer.content(content),
    ]),
  );
  const [accountStateResult, shopEventsResult] = await Promise.all([
    userId === null ? Promise.resolve(null) : loadAccountState(env, userId, pyroxeneSchedules, ctx),
    shopAvailableEventsResult.status === "fulfilled"
      ? loadShopEvents(
          env,
          shopAvailableEventsResult.value.map((event) => ({
            ...event,
            name: eventNamesByUid.get(event.uid) ?? event.name,
          })),
          userId,
          ctx,
        )
      : Promise.resolve(null),
  ]);

  const shopEvents = await addJankenDefaultProgress(
    env,
    shopEventsResult?.events ?? [],
    userId,
    accountStateResult?.state ?? null,
  );

  return {
    pyroxeneSchedules,
    pyroxeneSchedulesStatus,
    timelineEvents,
    timelineEventsStatus,
    recruitmentGroups,
    recruitmentGroupsStatus,
    accountState: accountStateResult?.state ?? null,
    accountStateStatus: userId === null ? "available" : (accountStateResult?.status ?? "unavailable"),
    shopEvents,
    shopEventsStatus:
      shopAvailableEventsResult.status === "fulfilled" && shopEventsResult ? "available" : "unavailable",
  };
}

async function loadAccountState(
  env: Env,
  userId: number,
  schedules: PyroxenePlannerContent[],
  ctx?: ExecutionContext,
): Promise<{ status: SourceStatus; state: IntegratedPlannerAccountState | null }> {
  try {
    const groupUids = schedules.flatMap((content) =>
      content.kind === "event" && content.recruitmentGroupUid ? [content.recruitmentGroupUid] : [],
    );
    const readAt = new Date().toISOString();
    const favoritesPromise = getUserFavoritedStudents(env, userId, undefined, { ctx });
    const [pyroxeneState, plannerState, favorites, recruitmentResults, recruitedStudents, favoriteHeldEleph] =
      await Promise.all([
        getPyroxeneUserState(env, userId, { ctx }),
        getPlannerState(env, userId, { ctx }),
        favoritesPromise,
        getRecruitmentResultsByRecruitmentGroupUids(env, userId, groupUids),
        getRecruitedStudents(env, userId).catch(() => null),
        favoritesPromise
          .then((items) => getUserResourceInventoryMapByItemUids(env, userId, items.map(({ studentId }) => studentId)))
          .catch(() => null),
      ]);
    const recruitedStudentTiers = recruitedStudents
      ? Object.fromEntries(recruitedStudents.map(({ studentUid, tier }) => [studentUid, tier]))
      : null;
    const recruitmentCompletions = recruitmentResults.flatMap((result) => {
      if (!result.completedAt) return [];
      const content = findRecruitmentGroupCompletionEntry(schedules, result.recruitmentGroupUid);
      return content?.kind === "event"
        ? [{ eventUid: content.uid, recruitmentGroupUid: result.recruitmentGroupUid }]
        : [];
    });

    return {
      status: "available",
      state: {
        latestResources: {
          pyroxene: pyroxeneState.latestResources?.pyroxene ?? 0,
          oneTimeTicket: pyroxeneState.latestResources?.oneTimeTicket ?? 0,
          tenTimeTicket: pyroxeneState.latestResources?.tenTimeTicket ?? 0,
          inputAt: pyroxeneState.latestResources?.inputAt ?? null,
          recruitmentStacks: pyroxeneState.latestResources?.recruitmentStacks ?? EMPTY_RECRUITMENT_STACKS,
        },
        timelineItems: pyroxeneState.timelineItems,
        options: pyroxeneState.options ?? defaultPyroxenePlannerOptions,
        eventData: pyroxeneState.eventData,
        collectedSourceKeys: [...pyroxeneState.collectedSourceKeys],
        favoritedStudents: favorites.map(({ contentId, studentId }) => ({
          contentUid: contentId,
          studentUid: studentId,
        })),
        recruitedStudentUids: recruitedStudents?.map(({ studentUid }) => studentUid) ?? null,
        recruitedStudentTiers,
        recruitmentOwnedSnapshot: buildRecruitmentOwnedSnapshot(
          readAt,
          favorites.map(({ studentId }) => studentId),
          recruitedStudentTiers,
          favoriteHeldEleph,
        ),
        jankenProgress: plannerState.jankenProgress,
        cardGameProgress: plannerState.cardGameProgress ?? {},
        eventLocationProgress: plannerState.eventLocationProgress ?? {},
        recruitmentCompletions,
        apPlanner: plannerState.ap,
      },
    };
  } catch {
    return { status: "unavailable", state: null };
  }
}

async function addJankenDefaultProgress(
  env: Env,
  events: IntegratedPlannerShopEvent[],
  userId: number | null,
  accountState: IntegratedPlannerAccountState | null,
): Promise<IntegratedPlannerShopEvent[]> {
  const hasJanken = events.some(
    ({ content }) =>
      content?.minigameConfig?.minigameType === "janken" && content.minigameConfig.janken?.status === "available",
  );
  if (!hasJanken) return events;

  let students: Awaited<ReturnType<typeof getAllStudents>>;
  try {
    students = await getAllStudents(env, true);
  } catch {
    return events.map((event) => ({ ...event, jankenStudentGrowthUid: null, jankenDefaultProgress: null }));
  }

  const growthUids = events.flatMap(({ content }) => {
    const config = content?.minigameConfig;
    if (config?.minigameType !== "janken" || config.janken?.status !== "available") return [];
    const uid = getJankenStudentGrowthUid(config.janken, students.map(({ uid: studentUid }) => studentUid));
    return uid ? [uid] : [];
  });
  let inventory: Record<string, number> = {};
  let inventoryAvailable = true;
  if (userId !== null && growthUids.length > 0) {
    try {
      inventory = await getUserResourceInventoryMapByItemUids(env, userId, growthUids);
    } catch {
      inventoryAvailable = false;
    }
  }

  return events.map((event) => {
    const config = event.content?.minigameConfig;
    if (config?.minigameType !== "janken" || config.janken?.status !== "available") {
      return { ...event, jankenStudentGrowthUid: null, jankenDefaultProgress: null };
    }
    const studentUid = getJankenStudentGrowthUid(config.janken, students.map(({ uid }) => uid));
    const student = students.find(({ uid }) => uid === studentUid);
    if (userId !== null && (!accountState?.recruitedStudentTiers || !inventoryAvailable)) {
      return { ...event, jankenStudentGrowthUid: studentUid, jankenDefaultProgress: null };
    }
    return {
      ...event,
      jankenStudentGrowthUid: studentUid,
      jankenDefaultProgress: {
        currentTier:
          userId === null
            ? (student?.initialTier ?? 1)
            : (accountState?.recruitedStudentTiers?.[studentUid ?? ""] ?? student?.initialTier ?? 1),
        heldEleph: userId === null || !studentUid ? 0 : (inventory[studentUid] ?? 0),
      },
    };
  });
}

async function loadShopEvents(
  env: Env,
  events: ShopAvailableEvent[],
  userId: number | null,
  ctx?: ExecutionContext,
): Promise<{ events: IntegratedPlannerShopEvent[] }> {
  const resolvedEvents = await Promise.all(
    events.map(async (event) => {
      try {
        const metadata = await getEventMetadata(env, event.uid, ctx);
        if (!metadata) return { event, identity: null, startAt: null, endAt: null, content: null };

        const content = await getEventShopContent(env, event.uid, false, ctx);
        if (!content || content.shopResources.length === 0) {
          return { event, identity: null, startAt: null, endAt: null, content: null };
        }

        const canonicalShopDates = metadata.shopContentUid
          ? await getTimelineContentDatesByContentUid(env, metadata.shopContentUid, { ctx })
          : null;
        const shopSchedule = metadata.shopContentUid
          ? await getEventContentSchedule(env, metadata.shopContentUid, metadata.runType, metadata.uid, { ctx })
          : null;
        const { startAt, endAt } = resolveExplicitShopDates(shopSchedule, canonicalShopDates);
        const identity = buildEventShopStateIdentity({
          timelineUid: event.uid,
          shopContentUid: metadata.shopContentUid,
        });

        return { event, identity, startAt, endAt, content };
      } catch {
        return { event, identity: null, startAt: null, endAt: null, content: null };
      }
    }),
  );

  const accountStateUids =
    userId === null
      ? []
      : [
          ...new Set(
            resolvedEvents.flatMap(({ identity }) =>
              identity
                ? [identity.shopStateUid, ...(identity.fallbackStateUid ? [identity.fallbackStateUid] : [])]
                : [],
            ),
          ),
        ];
  let accountStates: Record<string, EventShopState> = {};
  let accountStateReadFailed = false;
  if (userId !== null && accountStateUids.length > 0) {
    try {
      accountStates = await getEventShopStates(env, userId, accountStateUids, { ctx });
    } catch {
      accountStateReadFailed = true;
    }
  }

  return {
    events: resolvedEvents.map(({ event, identity, startAt, endAt, content }) => {
      if (!identity || !content) return unavailableShopEvent(event);

      const accountStateStatus: SourceStatus = userId !== null && accountStateReadFailed ? "unavailable" : "available";
      const accountState =
        userId === null || accountStateReadFailed
          ? null
          : (accountStates[identity.shopStateUid] ??
            (identity.fallbackStateUid ? (accountStates[identity.fallbackStateUid] ?? null) : null));

      return {
        status: "available",
        timelineUid: event.uid,
        name: event.name,
        shopStateUid: identity.shopStateUid,
        startAt,
        endAt,
        content,
        accountState,
        accountStateStatus,
        jankenStudentGrowthUid: null,
        jankenDefaultProgress: null,
      };
    }),
  };
}

function unavailableShopEvent(event: ShopAvailableEvent): IntegratedPlannerShopEvent {
  return {
    status: "unavailable",
    timelineUid: event.uid,
    name: event.name,
    shopStateUid: null,
    startAt: null,
    endAt: null,
    content: null,
    accountState: null,
    accountStateStatus: "unavailable",
    jankenStudentGrowthUid: null,
    jankenDefaultProgress: null,
  };
}
