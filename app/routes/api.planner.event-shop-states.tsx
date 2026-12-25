import { type ActionFunctionArgs, data } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { MinigameConfig } from "~/domain/event-shop";
import { createDefaultEventShopState, type EventShopState } from "~/domain/event-shop-state";
import { buildEventShopStateIdentity } from "~/domain/event-shop-state-key";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import type { SiteLanguage } from "~/lib/site-language";
import { getEnglishEventShopResourceNames } from "~/models/english-event-shop-names";
import { getEventMetadata, getEventShopContent } from "~/models/event-content";
import { getEventShopStates } from "~/models/event-shop-state";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getTimelineContent } from "~/models/timeline-dates.server";
import { loadPlannerNamer, type PlannerNamer } from "~/views/planner-namer";

type RequestedEvent = {
  timelineUid: string;
  shopStateUid: string;
};

export type EventShopStateLookupRow =
  | {
      timelineUid: string;
      shopStateUid: string;
      status: "available";
      eventName: string;
      state: EventShopState | null;
      defaultState: EventShopState | null;
      displayCatalog: EventShopPlanDisplayCatalog | null;
    }
  | {
      timelineUid: string;
      shopStateUid: string;
      status: "unavailable";
      eventName?: string;
    };

export type EventShopStateLookupResponse = {
  success: boolean;
  error?: string;
  requestId?: string;
  states: EventShopStateLookupRow[];
};

export type EventShopPlanDisplayCatalog = {
  shopItemNamesByUid: Record<string, string>;
  resourceNamesByUid: Record<string, string>;
  bonusResourceNamesByUid: Record<string, string>;
  /** Every currency with bonus students, also one without a name. */
  bonusResourceUids: string[];
  /** English only: a failed read of the names, so an entry without a name is not taken for one the game does not name. */
  namesUnavailable?: boolean;
  stageLabelsByUid: Record<string, string>;
  sweepStageUids: string[];
  studentNamesByUid: Record<string, string>;
  hasMinigame: boolean;
  minigameType?: MinigameConfig["minigameType"] | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUid(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 512;
}

function parseRequestedEvents(value: unknown): RequestedEvent[] | null {
  if (!isRecord(value) || !Array.isArray(value.events) || value.events.length > 500) return null;
  const events: RequestedEvent[] = [];
  for (const item of value.events) {
    if (!isRecord(item) || !isUid(item.timelineUid) || !isUid(item.shopStateUid)) return null;
    events.push({ timelineUid: item.timelineUid, shopStateUid: item.shopStateUid });
  }
  return events;
}

function addName(target: Record<string, string>, uid: string, name: string | null | undefined) {
  const normalizedName = name?.trim();
  if (normalizedName && target[uid] === undefined) target[uid] = normalizedName;
}

const messages = defineMessages({
  ko: {
    unreadable: "요청 내용을 읽지 못했어요",
    signInRequired: "로그인이 필요해요",
    checkRequest: "상점 계획 요청을 확인해주세요",
    story: "스토리",
    quest: "퀘스트",
    challenge: "챌린지",
    stage: (kind: string) => `${kind} 스테이지`,
    numberedStage: (kind: string, index: string) => `${kind} ${index}`,
  },
  en: {
    unreadable: "Couldn't read the request",
    signInRequired: "Please sign in",
    checkRequest: "Check the shop plan request",
    story: "Story",
    quest: "Quest",
    challenge: "Challenge",
    stage: (kind: string) => `${kind} stage`,
    numberedStage: (kind: string, index: string) => `${kind} ${index}`,
  },
});

/** The names of a catalog in the language of the page. A null resource name leaves the screen to say so. */
type CatalogNaming = {
  language: SiteLanguage;
  resource: (resourceUid: string, koreanName: string | null | undefined) => string | null | undefined;
  student: (studentUid: string, koreanName: string) => string;
};

function getEventShopPlanDisplayCatalog(
  content: NonNullable<Awaited<ReturnType<typeof getEventShopContent>>>,
  naming: CatalogNaming,
): EventShopPlanDisplayCatalog {
  const t = messages[naming.language];
  const addResourceName = (
    target: Record<string, string>,
    key: string,
    resourceUid: string,
    koreanName: string | null | undefined,
  ) => addName(target, key, naming.resource(resourceUid, koreanName));
  const shopItemNamesByUid: Record<string, string> = {};
  const resourceNamesByUid: Record<string, string> = {};
  const bonusResourceNamesByUid: Record<string, string> = {};
  const stageLabelsByUid: Record<string, string> = {};
  const studentNamesByUid: Record<string, string> = {};

  for (const resource of content.shopResources) {
    addResourceName(shopItemNamesByUid, resource.uid, resource.resource.uid, resource.resource.name);
    addResourceName(resourceNamesByUid, resource.resource.uid, resource.resource.uid, resource.resource.name);
    addResourceName(
      resourceNamesByUid,
      resource.paymentResource.uid,
      resource.paymentResource.uid,
      resource.paymentResource.name,
    );
    for (const tier of resource.purchaseTiers) {
      const { uid, name } = tier.paymentResource;
      addResourceName(resourceNamesByUid, uid, uid, name);
    }
  }

  for (const stage of content.stages) {
    const kind = stage.difficulty === 0 ? t.story : stage.difficulty === 1 ? t.quest : t.challenge;
    stageLabelsByUid[stage.uid] = stage.index.trim() ? t.numberedStage(kind, stage.index) : t.stage(kind);
    for (const reward of stage.rewards) {
      if (reward.item) addResourceName(resourceNamesByUid, reward.item.uid, reward.item.uid, reward.item.name);
    }
  }

  for (const bonus of content.eventRewardBonus) {
    addResourceName(bonusResourceNamesByUid, bonus.uid, bonus.uid, bonus.name);
    addResourceName(resourceNamesByUid, bonus.uid, bonus.uid, bonus.name);
    for (const { student } of bonus.rewardBonuses) {
      addName(studentNamesByUid, student.uid, naming.student(student.uid, student.name));
    }
  }

  const minigame = content.minigameConfig;
  if (minigame) {
    if (minigame.minigameType === "treasure_hunt") {
      for (const round of minigame.treasureHunt?.rounds ?? []) {
        const { resourceUid, resourceName } = round.cellCost;
        addResourceName(resourceNamesByUid, resourceUid, resourceUid, resourceName);
        for (const reward of [...round.openCellRewards, ...round.treasures.flatMap((treasure) => treasure.rewards)]) {
          addResourceName(resourceNamesByUid, reward.resourceUid, reward.resourceUid, reward.resourceName);
        }
      }
    } else {
      const payments = [
        minigame.payment,
        ...minigame.payments,
        ...minigame.rewardGroups.flatMap((group) => group.payments),
      ];
      for (const payment of payments) {
        addResourceName(resourceNamesByUid, payment.resourceUid, payment.resourceUid, payment.resourceName);
      }
      for (const reward of minigame.rewardGroups.flatMap((group) => group.rewards)) {
        addResourceName(resourceNamesByUid, reward.resourceUid, reward.resourceUid, reward.resourceName);
      }
      if (minigame.minigameType === "road_puzzle") {
        for (const reward of minigame.roadPuzzle?.rounds.flatMap((round) => round.rewards) ?? []) {
          addResourceName(resourceNamesByUid, reward.resourceUid, reward.resourceUid, reward.resourceName);
        }
      }
    }
  }

  return {
    shopItemNamesByUid,
    resourceNamesByUid,
    bonusResourceNamesByUid,
    bonusResourceUids: [...new Set(content.eventRewardBonus.map(({ uid }) => uid))],
    stageLabelsByUid,
    sweepStageUids: content.stages.filter(({ difficulty }) => difficulty === 1).map(({ uid }) => uid),
    studentNamesByUid,
    hasMinigame: minigame !== null,
    minigameType: minigame?.minigameType ?? null,
  };
}

async function englishEventName(
  env: Env,
  timelineUid: string,
  namer: PlannerNamer,
  ctx: ExecutionContext,
  onError: (error: unknown) => void,
): Promise<string> {
  try {
    const content = await getTimelineContent(env, timelineUid, { ctx });
    return content ? namer.content(content) : NAME_UNAVAILABLE;
  } catch (error) {
    onError(error);
    return NAME_UNAVAILABLE;
  }
}

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data<EventShopStateLookupResponse>(
      { success: false, error: messages.ko.unreadable, states: [] },
      { status: 400 },
    );
  }
  // The page asks in its own language; the address of this API has none.
  const language: SiteLanguage = isRecord(body) && body.language === "en" ? "en" : "ko";
  const t = messages[language];
  const requestId =
    isRecord(body) && typeof body.requestId === "string" && body.requestId.length <= 128 ? body.requestId : undefined;
  const user = await getActiveSensei(env, request);
  if (!user) {
    return data<EventShopStateLookupResponse>(
      { success: false, error: t.signInRequired, ...(requestId ? { requestId } : {}), states: [] },
      { status: 401 },
    );
  }
  const events = parseRequestedEvents(body);
  if (!events) {
    return data<EventShopStateLookupResponse>(
      { success: false, error: t.checkRequest, ...(requestId ? { requestId } : {}), states: [] },
      { status: 400 },
    );
  }

  let recruitedStudentUids: string[] | null = null;
  if (events.length > 0) {
    try {
      recruitedStudentUids = (await getRecruitedStudents(env, user.id)).map(({ studentUid }) => studentUid);
    } catch {
      recruitedStudentUids = null;
    }
  }

  const logger = getLogger(env, ctx, { route: "api.planner.event-shop-states" });
  const onNameError = (error: unknown) => logger.error("Failed to read planner names", error);
  const { namer, namesUnavailable: plannerNamesUnavailable } = await loadPlannerNamer(env, language, onNameError);

  const identities = await Promise.all(
    events.map(async (event) => {
      try {
        const metadata = await getEventMetadata(env, event.timelineUid, ctx);
        if (!metadata) return { event, status: "unavailable" as const };
        const identity = buildEventShopStateIdentity({
          timelineUid: event.timelineUid,
          shopContentUid: metadata.shopContentUid,
        });
        if (identity.shopStateUid !== event.shopStateUid) return { event, status: "unavailable" as const };
        let displayCatalog: EventShopPlanDisplayCatalog | null = null;
        let defaultState: EventShopState | null = null;
        try {
          const shopContent = await getEventShopContent(env, event.timelineUid, false, ctx);
          if (shopContent) {
            let resource: CatalogNaming["resource"] = (_, koreanName) => koreanName;
            let namesUnavailable = plannerNamesUnavailable;
            if (language === "en") {
              const names = await getEnglishEventShopResourceNames(env, event.timelineUid, ctx).catch((error) => {
                onNameError(error);
                namesUnavailable = true;
                return new Map<string, string>();
              });
              resource = (resourceUid) => names.get(resourceUid);
            }
            displayCatalog = {
              ...getEventShopPlanDisplayCatalog(shopContent, { language, resource, student: namer.student }),
              ...(namesUnavailable ? { namesUnavailable } : {}),
            };
            if (recruitedStudentUids !== null) {
              defaultState = createDefaultEventShopState(shopContent.stages, recruitedStudentUids);
            }
          }
        } catch {
          displayCatalog = null;
          defaultState = null;
        }
        return {
          event,
          status: "available" as const,
          eventName:
            language === "ko" ? metadata.name : await englishEventName(env, event.timelineUid, namer, ctx, onNameError),
          identity,
          displayCatalog,
          defaultState,
        };
      } catch {
        return { event, status: "unavailable" as const };
      }
    }),
  );

  const validIdentities = identities.filter((item) => item.status === "available");
  const accountUids = [
    ...new Set(
      validIdentities.flatMap(({ identity }) =>
        identity.fallbackStateUid ? [identity.shopStateUid, identity.fallbackStateUid] : [identity.shopStateUid],
      ),
    ),
  ];
  let accountStates: Record<string, EventShopState> = {};
  if (accountUids.length > 0) {
    try {
      accountStates = await getEventShopStates(env, user.id, accountUids, { ctx });
    } catch {
      return {
        success: true,
        ...(requestId ? { requestId } : {}),
        states: identities.map((item) => ({
          timelineUid: item.event.timelineUid,
          shopStateUid: item.event.shopStateUid,
          status: "unavailable" as const,
          ...(item.status === "available" ? { eventName: item.eventName } : {}),
        })),
      } satisfies EventShopStateLookupResponse;
    }
  }

  const states = identities.map((item): EventShopStateLookupRow => {
    if (item.status === "unavailable") {
      return {
        timelineUid: item.event.timelineUid,
        shopStateUid: item.event.shopStateUid,
        status: "unavailable",
      };
    }
    const state =
      accountStates[item.identity.shopStateUid] ??
      (item.identity.fallbackStateUid ? (accountStates[item.identity.fallbackStateUid] ?? null) : null);
    return {
      timelineUid: item.event.timelineUid,
      shopStateUid: item.identity.shopStateUid,
      status: "available",
      eventName: item.eventName,
      state,
      defaultState: item.defaultState,
      displayCatalog: item.displayCatalog,
    };
  });

  return { success: true, ...(requestId ? { requestId } : {}), states } satisfies EventShopStateLookupResponse;
};
