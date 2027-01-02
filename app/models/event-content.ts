import { koreanEventRunSchedules } from "@dtrippers/mollulog-sdk";
import type {
  BoxGachaData,
  BoxGachaItem,
  BoxGachaRound,
  MinigameConfig,
  MinigamePayment,
  RewardItem,
  ShopResource,
} from "~/domain/event-shop";
import type { CardGameData } from "~/domain/event-shop/card-game";
import { withTranslatedNames } from "~/domain/event-shop/game-name";
import { graphql } from "~/graphql";
import type {
  EventContentShopContentQuery,
  EventContentsListQuery,
  RecruitmentTypeEnum,
} from "~/graphql/graphql";
import { ResourceTypeEnum, RunTypeEnum } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchLazySourceCached, fetchSourceCached } from "~/lib/cache";
import { compareInstantAsc, nowUtcIso, toUtcIso, type UtcIsoString } from "~/lib/date-time";
import { localizedFieldVariables } from "~/lib/game-text";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";
import {
  getAllRecruitmentGroups,
  getRecruitmentGroupsByUids,
  getRecruitmentGroupsByUidsStrict,
  type RecruitmentGroup,
} from "~/models/recruitment";
import { pageRecruitmentList, readPageRecruitments } from "~/models/recruitment-pages.server";
import { eventCardImageUrl } from "./assets";
import { hasCardGameMissions, transformCardGame, transformCardGameMissions } from "./card-game-content";
import { transformEventLocation } from "./event-location-content";
import { deriveEventLocationModel, eventLocationRewardGroups } from "~/domain/event-shop/event-location";
import type { RunType } from "./timeline-content";
import { getEventScheduleRows } from "./timeline-content.server";
import { getTimelineContent, getTimelineContents } from "./timeline-dates.server";

const EVENT_CONTENTS_LIST_CACHE_KEY = cacheKey("source", "event-content", 2, "list");
const EVENT_STATIC_CONTENT_TTL = 7 * 24 * 60 * 60;
// An upcoming event is often listed in BAQL before its shop or minigame is entered. Keeping that empty snapshot for
// the static TTL would hide data entered later for a week, so an empty snapshot stays fresh only briefly.
const EVENT_UNREGISTERED_CONTENT_TTL = 10 * 60;

export function toRunTypeEnum(runType: RunType): RunTypeEnum {
  if (runType === "rerun") return RunTypeEnum.Rerun;
  if (runType === "permanent") return RunTypeEnum.Permanent;
  return RunTypeEnum.First;
}

//
// Get Event Metadata (from PostgreSQL timeline_contents)
//
export async function getEventMetadata(env: Env, timelineUid: string, ctx?: ExecutionContext) {
  const content = await getTimelineContent(env, timelineUid, { ctx });
  if (!content) {
    return null;
  }

  return {
    uid: content.uid,
    name: content.name,
    contentType: content.contentType,
    runType: content.runType,
    since: content.startAt,
    until: content.endAt,
    contentUid: content.contentUid,
    shopContentUid: content.shopContentUid,
    recruitmentGroupUid: content.recruitmentGroupUid,
    isSpoiler: content.isSpoiler,
    shopAvailable:
      content.shopContentUid != null ||
      (content.contentType === "event" && content.contentUid != null && content.runType !== "permanent"),
  };
}

export type EventShopMetadata = NonNullable<Awaited<ReturnType<typeof getEventMetadata>>>;
type EventMetadata = EventShopMetadata;

export type ShopAvailableEvent = {
  uid: string;
  name: string;
  since: UtcIsoString;
  until: UtcIsoString | null;
  isSpoiler: boolean;
  recruitments?: { student: { uid: string; name: string } | null; pickup: boolean; recruitmentType?: RecruitmentTypeEnum }[];
};

const eventContentScheduleQuery = graphql(`
  query EventContentSchedule($eventUid: String!) {
    eventContent(uid: $eventUid) {
      schedules {
        region
        runType
        startAt
        endAt
      }
    }
  }
`);

type EventContentSchedule = {
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
};

/** One of BAQL's `gl` schedules of an event, as the source cache keeps it. */
type CachedGlEventSchedule = {
  region: "gl";
  runType: string;
  startAt: string;
  endAt: string | null;
};

/** BAQL's `gl` schedules of an event (none for an event BAQL does not have), source cached. */
export async function getEventContentGlSchedules(
  env: Env,
  eventUid: string,
  forceRefresh = false,
): Promise<CachedGlEventSchedule[]> {
  return fetchLazySourceCached<CachedGlEventSchedule[]>(
    env,
    cacheKey("source", "event-content-schedule", 3, cacheQuery({ eventUid, region: "gl" })),
    async () => {
      const { data, error } = await runQuery(eventContentScheduleQuery, { eventUid });
      if (error) throw error;
      if (!data) throw new Error("Failed to fetch event content schedule.");
      if (!data.eventContent) return [];

      return data.eventContent.schedules
        .filter((schedule) => schedule.region === "gl")
        .map((schedule) => ({
          region: "gl" as const,
          runType: schedule.runType,
          startAt: toUtcIso(schedule.startAt),
          endAt: schedule.endAt ? toUtcIso(schedule.endAt) : null,
        }));
    },
    EVENT_STATIC_CONTENT_TTL,
    forceRefresh,
  );
}

/**
 * The Korean-server schedule of one run of an event, as `timelineUid`'s page shows it (`koreanEventRunSchedules` of
 * `@dtrippers/mollulog-sdk`): BAQL's `gl` schedule when there is one, otherwise the forecast of `timelineUid`'s own
 * row, which names the event as its `content_uid` or `shop_content_uid`. Null when neither exists.
 */
export async function getEventContentSchedule(
  env: Env,
  eventUid: string,
  runType: RunType,
  timelineUid: string,
  { forceRefresh = false, ctx }: { forceRefresh?: boolean; ctx?: ExecutionContext } = {},
): Promise<EventContentSchedule | null> {
  const [glSchedules, rows] = await Promise.all([
    getEventContentGlSchedules(env, eventUid, forceRefresh),
    getEventScheduleRows(env, [eventUid], { ctx }),
  ]);
  const schedules = koreanEventRunSchedules(eventUid, runType, glSchedules, rows);
  const schedule =
    schedules.find((item) => item.kind === "confirmed") ??
    schedules.find((item) => item.kind === "forecast" && item.timelineContentUid === timelineUid);
  if (!schedule) {
    return null;
  }
  const { startAt, endAt } = schedule.kind === "confirmed" ? schedule.schedule : schedule;
  return {
    startAt: toUtcIso(startAt),
    endAt: endAt ? toUtcIso(endAt) : null,
  };
}

export async function getShopAvailableEvents(env: Env, ctx?: ExecutionContext): Promise<ShopAvailableEvent[]> {
  const contents = await getTimelineContents(env, nowUtcIso(), { ctx });
  const shopContents = contents.filter(
    (content) =>
      content.shopContentUid != null ||
      (content.contentType === "event" && content.contentUid != null && content.runType !== "permanent"),
  );
  const groups = await getRecruitmentGroupsByUidsStrict(
    env,
    shopContents.flatMap(({ recruitmentGroupUid }) => recruitmentGroupUid ? [recruitmentGroupUid] : []),
  );
  // The page's BAQL groups and the featured students of its forecast periods, and the students its run hands out.
  const pages = await readPageRecruitments(env, shopContents, new Map(groups.map((group) => [group.uid, group])), { ctx });

  return shopContents
    .map((content) => {
      const page = pages.get(content.uid);
      const shown = page && (page.periods.length > 0 || page.handedOut.length > 0);
      return {
        uid: content.uid,
        name: content.name,
        since: content.startAt,
        until: content.endAt,
        isSpoiler: content.isSpoiler,
        ...(shown ? {
          recruitments: pageRecruitmentList(page, content.recruitmentGroupStudentUids)
            .filter(({ pickup, student }) => pickup && student)
            .map(({ pickup, recruitmentType, student, studentName }) => ({
              pickup,
              recruitmentType,
              student: student ? { uid: student.uid, name: student.name || studentName } : null,
            })),
        } : {}),
      };
    })
    .sort((a, b) => compareInstantAsc(a.since, b.since));
}

//
// Get Event List
//
const eventContentsListQuery = graphql(`
  query EventContentsList {
    eventContents {
      uid
      name
      schedules {
        region
        runType
        startAt
        endAt
      }
    }
  }
`);

export async function getEventContentsList(
  env: Env,
  forceRefresh = false,
): Promise<EventContentsListQuery["eventContents"]> {
  return fetchSourceCached(
    env,
    EVENT_CONTENTS_LIST_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(eventContentsListQuery, {});
      if (error || !data) {
        throw error ?? new Error("failed to fetch event contents");
      }

      return data.eventContents;
    },
    forceRefresh,
  );
}

export function syncEventContentsList(env: Env, forceRefresh = true): Promise<EventContentsListQuery["eventContents"]> {
  return getEventContentsList(env, forceRefresh);
}

//
// Get Recruitment Groups (plural)
//
export type RecruitmentGroupsResult = RecruitmentGroup[];

export async function getRecruitmentGroups(
  env: Env,
  opts: { endAfter?: Date; uids?: string[] } = {},
): Promise<RecruitmentGroupsResult> {
  if (opts.uids) {
    let groups = await getRecruitmentGroupsByUids(env, opts.uids);
    if (opts.endAfter) {
      const endAfterTime = opts.endAfter.getTime();
      groups = groups.filter((group) => !group.endAt || new Date(group.endAt).getTime() >= endAfterTime);
    }
    return groups;
  }

  if (opts.endAfter) {
    const endAfterTime = opts.endAfter.getTime();
    const groups = await getAllRecruitmentGroups(env);
    return groups.filter((group) => !group.endAt || new Date(group.endAt).getTime() >= endAfterTime);
  }

  return getAllRecruitmentGroups(env);
}

//
// Get Event Shop Content (stages, shopResources, eventRewardBonus)
//
const eventContentShopContentQuery = graphql(`
  query EventContentShopContent($eventUid: String!, $runType: RunTypeEnum!, $translated: Boolean!, $languages: [Language!]!) {
    eventContent(uid: $eventUid) {
      stages(runType: $runType) {
        uid stageNumber stageIndex stageType enterCostAmount
        rewards {
          amount probability tag
          resource {
            __typename uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity
            ... on Item { category }
            ... on Emblem { imageUrl(lang: ko) }
          }
        }
      }
      shopResources(runType: $runType) {
        uid resourceAmount shopAmount
        resource {
          type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity
          ... on Emblem { imageUrl(lang: ko) }
          ... on Furniture { interactionStudents { uid name localizedName(languages: $languages) @include(if: $translated) { value } } }
        }
        paymentResource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } }
        purchaseTiers {
          tierIndex
          startQuantity
          quantity
          unitPrice
          paymentResource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } }
        }
      }
      bonuses(runType: $runType) {
        percentage
        resource { uid name localizedName(languages: $languages) @include(if: $translated) { value } }
        student { uid name localizedName(languages: $languages) @include(if: $translated) { value } role }
      }
      missions(runType: $runType) {
        uid displayOrder
        condition { type count parameters }
        reward { amount resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Item { category } ... on Emblem { imageUrl(lang: ko) } } }
      }
      stageTotalRewards(runType: $runType) {
        requiredAmount
        items { amount resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
      }
      minigameConfigs(runType: $runType) {
        minigameType
        payment { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
        payments { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
        roadPuzzle {
          instantClearRound
          maps {
            uid name
            deck { straight longCurve shortCurve }
            tiles { x y z type rotation }
            fixedRails { x y z entranceIndex exitIndex rotation }
          }
          railSetReward { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
          rounds {
            round isLoop mapUids
            rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
            additionalRewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
          }
        }
        treasureHunt {
          loopRound
          rounds {
            round
            boardWidth
            boardHeight
            cellCost { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
            openCellRewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
            treasures {
              uid
              width
              height
              count
              rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
            }
          }
        }
        cardFlip {
          slotCount
          flipCosts {
            flip
            payments { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
          }
          drawRules {
            model
            initialGroup
            maxDrawCount
            advanceOnRarities
            resetOnShuffle
            withReplacement
          }
          cards {
            uid
            cardGroupUid
            name(lang: ko) localizedName(languages: $languages) @include(if: $translated) { value }
            rarity
            slots { slot weight }
            rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
          }
        }
        janken {
          challengeMultipleUnlockScore
          multipleMax
          stages {
            uid stageType stageNumber previousStageUid
            entryCost { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
            rewards { amount probability tag resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
          }
          scoreRewards {
            tier score
            rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
          }
          equipmentUpgrade {
            maxTier
            costResource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } }
            tierCosts { tier quantity }
          }
          equipments { uid unlockStageUid tiers { tier attackPower hitPoint } }
        }
        boxGacha {
          loopRound
          rounds {
            round
            drawCost { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
            drawCount
            items {
              groupId displayOrder count isPrize
              rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
            }
          }
        }
        cardGame {
          entryCost { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
          perkCostResource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } }
          perks { uid name(lang: ko) localizedName(languages: $languages) @include(if: $translated) { value } description(lang: ko) localizedDescription(languages: $languages) @include(if: $translated) { value } cost requiredPerkUids shopOrder }
          startingStrikers { uid name(lang: ko) localizedName(languages: $languages) @include(if: $translated) { value } maxHealth exCost }
          startingDeck { uid name(lang: ko) localizedName(languages: $languages) @include(if: $translated) { value } cost copies }
          floors { floor mapCount nodesPerPath }
          rewardTiers {
            minPoint
            rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Item { category } ... on Emblem { imageUrl(lang: ko) } } }
          }
        }
        eventLocation {
          runCost { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } } }
          zones {
            uid rank rankUpPoints
            rewardTiers {
              minRank
              rewards {
                quantity probability
                resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } }
              }
            }
          }
        }
        rewardGroups {
          condition { type value values divisor remainders }
          payments {
            quantityMin
            quantityExpected
            quantityMax
            quantityVariable
            resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } ... on Emblem { imageUrl(lang: ko) } }
          }
          rewards { quantity resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
        }
      }
    }
  }
`);

const eventContentMinigameTypeQuery = graphql(`
  query EventContentMinigameType($eventUid: String!, $runType: RunTypeEnum!) {
    eventContent(uid: $eventUid) {
      minigameConfigs(runType: $runType) {
        minigameType
      }
      stages(runType: $runType) {
        uid
      }
      shopResources(runType: $runType) {
        uid
      }
      missions(runType: $runType) {
        condition { type }
      }
    }
  }
`);

type CachedEventMinigameType = {
  minigameType: MinigameConfig["minigameType"] | null;
  /** Whether BAQL had any stage, shop item, or minigame for the run when this was cached. */
  registered: boolean;
  /** The run has card game missions but no card game configuration yet, which BAQL enters later. */
  awaitingCardGame: boolean;
};

type EventContentData = NonNullable<EventContentShopContentQuery["eventContent"]>;
type EventStageRewardResource = NonNullable<EventContentData["stages"][number]["rewards"][number]["resource"]>;

function transformStages(stages: NonNullable<EventContentData>["stages"]) {
  const stageDifficulty: Record<string, number> = { story: 0, stage: 1 };
  return stages.map((stage) => ({
    uid: stage.uid,
    entryAp: stage.enterCostAmount,
    index: stage.stageNumber,
    difficulty: stageDifficulty[stage.stageType] ?? 2,
    rewards: stage.rewards.map((reward) => ({
      amount: reward.amount,
      rewardRequirement: reward.tag === "Event" ? null : reward.tag || null,
      chance: reward.probability || null,
      item: reward.resource
        ? {
            uid: reward.resource.uid,
            name: reward.resource.name,
            category: "category" in reward.resource ? (reward.resource as { category: string }).category : "",
            rarity: reward.resource.rarity,
            resourceType: getStageRewardResourceType(reward.resource.__typename),
            imageUrl: getEmblemImageUrl(reward.resource),
          }
        : null,
    })),
  }));
}

function getStageRewardResourceType(resourceType: EventStageRewardResource["__typename"]): ResourceTypeEnum {
  switch (resourceType) {
    case "Currency":
      return ResourceTypeEnum.Currency;
    case "Emblem":
      return ResourceTypeEnum.Emblem;
    case "Equipment":
      return ResourceTypeEnum.Equipment;
    case "Furniture":
      return ResourceTypeEnum.Furniture;
    case "Item":
      return ResourceTypeEnum.Item;
    default:
      throw new Error("Unsupported event stage reward resource type");
  }
}

function hasShopResourceAndPaymentResource(
  resource: NonNullable<EventContentData>["shopResources"][number],
): resource is NonNullable<EventContentData>["shopResources"][number] & {
  resource: NonNullable<NonNullable<EventContentData>["shopResources"][number]["resource"]>;
  paymentResource: NonNullable<NonNullable<EventContentData>["shopResources"][number]["paymentResource"]>;
} {
  return resource.resource !== null && resource.paymentResource !== null;
}

function getEmblemImageUrl(resource: object): string | null | undefined {
  if (!("imageUrl" in resource)) return undefined;
  const { imageUrl } = resource;
  return typeof imageUrl === "string" || imageUrl === null ? imageUrl : undefined;
}

function transformShopResources(shopResources: NonNullable<EventContentData>["shopResources"]): ShopResource[] {
  return shopResources.filter(hasShopResourceAndPaymentResource).map((r) => ({
    uid: r.uid,
    resourceAmount: r.resourceAmount,
    purchaseTiers: r.purchaseTiers.flatMap((tier) =>
      tier.paymentResource
        ? [
            {
              tierIndex: tier.tierIndex,
              startQuantity: tier.startQuantity,
              quantity: tier.quantity,
              unitPrice: tier.unitPrice,
              paymentResource: {
                type: tier.paymentResource.type,
                uid: tier.paymentResource.uid,
                name: tier.paymentResource.name,
                imageUrl: getEmblemImageUrl(tier.paymentResource),
              },
            },
          ]
        : [],
    ),
    shopAmount: r.shopAmount,
    resource: {
      type: r.resource.type,
      uid: r.resource.uid,
      name: r.resource.name,
      rarity: r.resource.rarity,
      imageUrl: getEmblemImageUrl(r.resource),
      interactionStudents: getShopFurnitureInteractionStudents(r.resource),
    },
    paymentResource: {
      type: r.paymentResource.type,
      uid: r.paymentResource.uid,
      name: r.paymentResource.name,
      imageUrl: getEmblemImageUrl(r.paymentResource),
    },
  }));
}

function getShopFurnitureInteractionStudents(
  resource: NonNullable<NonNullable<EventContentData>["shopResources"][number]["resource"]>,
): ShopResource["resource"]["interactionStudents"] {
  if (resource.type !== ResourceTypeEnum.Furniture) return undefined;
  if (!("interactionStudents" in resource)) {
    throw new Error("BAQL shop furniture response is missing interaction students");
  }
  return resource.interactionStudents.map(({ uid, name }) => ({ uid, name: name.trim() }));
}

function transformBonuses(bonuses: NonNullable<EventContentData>["bonuses"]) {
  const bonusByResource = new Map<
    string,
    {
      uid: string;
      name: string;
      rewardBonuses: { student: { uid: string; name: string; role: string }; ratio: string }[];
    }
  >();
  for (const bonus of bonuses) {
    if (!bonus.resource || !bonus.student) continue;
    const { uid, name } = bonus.resource;
    if (!bonusByResource.has(uid)) {
      bonusByResource.set(uid, { uid, name, rewardBonuses: [] });
    }
    bonusByResource.get(uid)?.rewardBonuses.push({
      student: { uid: bonus.student.uid, name: bonus.student.name, role: bonus.student.role },
      ratio: bonus.percentage,
    });
  }
  return [...bonusByResource.values()];
}

type ServerCondition = NonNullable<EventContentData>["minigameConfigs"][number]["rewardGroups"][number]["condition"];
type ServerTreasureHunt = NonNullable<EventContentData>["minigameConfigs"][number]["treasureHunt"];
type ServerCardFlip = NonNullable<EventContentData>["minigameConfigs"][number]["cardFlip"];
type ServerRoadPuzzle = NonNullable<EventContentData>["minigameConfigs"][number]["roadPuzzle"];
type ServerJanken = NonNullable<EventContentData>["minigameConfigs"][number]["janken"];
type ServerBoxGacha = NonNullable<EventContentData>["minigameConfigs"][number]["boxGacha"];

// Configs imported before BAQL carried box details return null: the composition is then unavailable, not invalid.
function transformBoxGacha(boxGacha: ServerBoxGacha): BoxGachaData {
  if (!boxGacha) return { status: "unavailable" };
  const invalid = { status: "invalid" } as const;
  if (!Array.isArray(boxGacha.rounds) || boxGacha.rounds.length === 0) return invalid;

  const rounds: BoxGachaRound[] = [];
  for (const round of boxGacha.rounds) {
    const { drawCost } = round;
    if (!Number.isSafeInteger(round.round) || round.round < 1) return invalid;
    if (!drawCost.resource || !(drawCost.quantity > 0)) return invalid;
    if (!Array.isArray(round.items) || round.items.length === 0) return invalid;
    if (round.items.some((item) => !Number.isSafeInteger(item.count) || item.count < 1)) return invalid;
    if (round.items.reduce((sum, item) => sum + item.count, 0) !== round.drawCount) return invalid;

    const items: BoxGachaItem[] = [];
    for (const item of round.items) {
      if (item.rewards.length === 0) return invalid;
      const rewards: RewardItem[] = [];
      for (const reward of item.rewards) {
        if (!reward.resource || !(reward.quantity > 0)) return invalid;
        rewards.push({
          resourceType: reward.resource.type,
          resourceUid: reward.resource.uid,
          resourceName: reward.resource.name,
          imageUrl: getEmblemImageUrl(reward.resource),
          quantity: reward.quantity,
          rarity: reward.resource.rarity ?? undefined,
        });
      }
      items.push({ groupId: item.groupId, displayOrder: item.displayOrder, count: item.count, isPrize: item.isPrize, rewards });
    }
    rounds.push({
      round: round.round,
      drawCost: {
        resourceType: drawCost.resource.type,
        resourceUid: drawCost.resource.uid,
        resourceName: drawCost.resource.name,
        imageUrl: getEmblemImageUrl(drawCost.resource),
        quantity: drawCost.quantity,
      },
      drawCount: round.drawCount,
      items,
    });
  }

  const roundNumbers = new Set(rounds.map(({ round }) => round));
  if (roundNumbers.size !== rounds.length) return invalid;
  const { loopRound } = boxGacha;
  if (loopRound !== null && !roundNumbers.has(loopRound)) return invalid;
  return { status: "available", loopRound, rounds };
}

function transformJanken(janken: ServerJanken): MinigameConfig["janken"] {
  if (!janken) return { status: "unavailable" };
  const invalid = { status: "invalid" } as const;
  if (
    !Array.isArray(janken.stages) || !Array.isArray(janken.scoreRewards) ||
    !janken.equipmentUpgrade || !Array.isArray(janken.equipmentUpgrade.tierCosts) ||
    !Array.isArray(janken.equipments) ||
    !Number.isSafeInteger(janken.multipleMax) || janken.multipleMax < 1 ||
    !Number.isSafeInteger(janken.challengeMultipleUnlockScore) || janken.challengeMultipleUnlockScore < 0 ||
    janken.stages.length === 0 || janken.scoreRewards.length === 0 ||
    !Number.isSafeInteger(janken.equipmentUpgrade.maxTier) || janken.equipmentUpgrade.maxTier < 1 ||
    janken.equipments.length === 0
  ) return invalid;
  if (janken.scoreRewards.some((tier) =>
    !tier || !Array.isArray(tier.rewards) || tier.rewards.some((reward) =>
      !reward?.resource || !Number.isFinite(reward.quantity) || reward.quantity < 0,
    ),
  )) return invalid;
  if (janken.equipments.some((equipment) =>
    !equipment || typeof equipment.uid !== "string" || !equipment.uid.trim() || !Array.isArray(equipment.tiers) || equipment.tiers.some((tier) =>
      !tier || !Number.isSafeInteger(tier.tier) || tier.tier < 1 ||
      !Number.isFinite(tier.attackPower) || !Number.isFinite(tier.hitPoint),
    ),
  )) return invalid;
  const stageUids = new Set<string>();
  const stages = janken.stages.map((stage) => {
    if (!stage || typeof stage.uid !== "string" || !stage.uid.trim() || stageUids.has(stage.uid) || !Number.isSafeInteger(stage.stageNumber) || stage.stageNumber < 1 || !["story", "normal", "challenge"].includes(stage.stageType) || !Array.isArray(stage.rewards) || !stage.entryCost) return null;
    stageUids.add(stage.uid);
    const cost = stage.entryCost;
    if (!cost.resource || typeof cost.resource.uid !== "string" || !cost.resource.uid.trim() || !Number.isSafeInteger(cost.quantity) || cost.quantity < 0) return null;
    const rewards = stage.rewards.map((reward) => {
      if (!reward?.resource || typeof reward.resource.uid !== "string" || !reward.resource.uid.trim() || !Number.isSafeInteger(reward.amount) || reward.amount < 0 || !Number.isFinite(reward.probability) || reward.probability < 0 || reward.probability > 1 || !["default", "first_clear", "three_star"].includes(reward.tag)) return null;
      return {
        resourceType: reward.resource.type,
        resourceUid: reward.resource.uid,
        resourceName: reward.resource.name,
        imageUrl: getEmblemImageUrl(reward.resource),
        quantity: reward.amount,
        probability: reward.probability,
        tag: reward.tag as "default" | "first_clear" | "three_star",
      };
    });
    if (rewards.some((reward) => reward === null)) return null;
    return {
      uid: stage.uid,
      stageType: stage.stageType as "story" | "normal" | "challenge",
      stageNumber: stage.stageNumber,
      previousStageUid: stage.previousStageUid,
      entryCost: { resourceType: cost.resource.type, resourceUid: cost.resource.uid, resourceName: cost.resource.name, imageUrl: getEmblemImageUrl(cost.resource), quantity: cost.quantity },
      rewards: rewards as NonNullable<(typeof rewards)[number]>[],
    };
  });
  if (stages.some((stage) => stage === null)) return invalid;
  if (stages.some((stage) => stage?.previousStageUid && !stageUids.has(stage.previousStageUid))) return invalid;
  const stageByUid = new Map(stages.flatMap((stage) => stage ? [[stage.uid, stage] as const] : []));
  for (const stage of stages) {
    const seen = new Set<string>();
    let current = stage;
    while (current?.previousStageUid) {
      if (seen.has(current.uid)) return invalid;
      seen.add(current.uid);
      current = stageByUid.get(current.previousStageUid) ?? null;
    }
  }
  const scoreRewards = janken.scoreRewards.map((tier) => ({
    tier: tier.tier,
    score: tier.score,
    rewards: tier.rewards.flatMap((reward) => reward.resource ? [{
      resourceType: reward.resource.type,
      resourceUid: reward.resource.uid,
      resourceName: reward.resource.name,
      imageUrl: getEmblemImageUrl(reward.resource),
      quantity: reward.quantity,
      rarity: reward.resource.rarity ?? undefined,
    }] : []),
  }));
  if (scoreRewards.some((tier, index) => tier.rewards.length !== janken.scoreRewards[index].rewards.length)) return invalid;
  if (scoreRewards.some((tier, index) => !Number.isSafeInteger(tier.tier) || tier.tier < 1 || !Number.isSafeInteger(tier.score) || tier.score < 0 || (index > 0 && (tier.tier <= scoreRewards[index - 1].tier || tier.score <= scoreRewards[index - 1].score)))) return invalid;
  const { equipmentUpgrade } = janken;
  if (!equipmentUpgrade.costResource || typeof equipmentUpgrade.costResource.uid !== "string" || !equipmentUpgrade.costResource.uid.trim() || equipmentUpgrade.tierCosts.some((cost) => !Number.isSafeInteger(cost.tier) || cost.tier < 2 || cost.tier > equipmentUpgrade.maxTier || !Number.isSafeInteger(cost.quantity) || cost.quantity < 0) || equipmentUpgrade.tierCosts.length !== equipmentUpgrade.maxTier - 1 || new Set(equipmentUpgrade.tierCosts.map(({ tier }) => tier)).size !== equipmentUpgrade.tierCosts.length || equipmentUpgrade.tierCosts.some((cost, index) => cost.tier !== index + 2)) return invalid;
  const costResource = equipmentUpgrade.costResource;
  return {
    status: "available",
    challengeMultipleUnlockScore: janken.challengeMultipleUnlockScore,
    multipleMax: janken.multipleMax,
    stages: stages as NonNullable<(typeof stages)[number]>[],
    scoreRewards,
    equipmentUpgrade: {
      maxTier: equipmentUpgrade.maxTier,
      costResource: costResource ? { resourceType: costResource.type, resourceUid: costResource.uid, resourceName: costResource.name, imageUrl: getEmblemImageUrl(costResource), quantity: 1 } : null,
      tierCosts: equipmentUpgrade.tierCosts.map(({ tier, quantity }) => ({ tier, quantity })),
    },
    equipments: janken.equipments.map(({ uid, unlockStageUid, tiers }) => ({ uid, unlockStageUid, tiers: tiers.map(({ tier, attackPower, hitPoint }) => ({ tier, attackPower, hitPoint })) })),
  };
}

function transformRoadPuzzleRewards(rewards: NonNullable<ServerRoadPuzzle>["railSetReward"]): RewardItem[] {
  return rewards.map((reward) => {
    if (!reward.resource) throw new Error("Road puzzle reward is missing its resource.");
    return {
      resourceType: reward.resource.type,
      resourceUid: reward.resource.uid,
      resourceName: reward.resource.name,
      imageUrl: getEmblemImageUrl(reward.resource),
      quantity: reward.quantity,
      rarity:
        "rarity" in reward.resource && typeof reward.resource.rarity === "number" ? reward.resource.rarity : undefined,
    };
  });
}

function transformRoadPuzzle(roadPuzzle: ServerRoadPuzzle): MinigameConfig["roadPuzzle"] {
  if (!roadPuzzle) return null;
  if (roadPuzzle.maps.length === 0 || roadPuzzle.rounds.length === 0) {
    throw new Error("Road puzzle configuration is missing maps or rounds.");
  }
  if (!Number.isSafeInteger(roadPuzzle.instantClearRound) || roadPuzzle.instantClearRound < 0) {
    throw new Error("Road puzzle instant clear round is invalid.");
  }

  const mapsByUid = new Set<string>();
  const maps = roadPuzzle.maps.map((map) => {
    if (!map.uid.trim() || mapsByUid.has(map.uid)) throw new Error("Road puzzle map UID is missing or duplicated.");
    mapsByUid.add(map.uid);
    const deck = { straight: map.deck.straight, longCurve: map.deck.longCurve, shortCurve: map.deck.shortCurve };
    if (Object.values(deck).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
      throw new Error(`Road puzzle map ${map.uid} has an invalid deck.`);
    }
    const tileCoordinates = new Set<string>();
    const tileTypes = new Map<string, number>();
    for (const tile of map.tiles) {
      const key = `${tile.x},${tile.y},${tile.z}`;
      if (
        tile.x + tile.y + tile.z !== 0 ||
        tileCoordinates.has(key) ||
        !Number.isSafeInteger(tile.type) ||
        tile.type < 1 ||
        tile.type > 5 ||
        !Number.isSafeInteger(tile.rotation)
      ) {
        throw new Error(`Road puzzle map ${map.uid} has invalid terrain.`);
      }
      tileCoordinates.add(key);
      tileTypes.set(key, tile.type);
    }
    const fixedRailCoordinates = new Set<string>();
    for (const rail of map.fixedRails) {
      const key = `${rail.x},${rail.y},${rail.z}`;
      if (
        !tileCoordinates.has(key) ||
        fixedRailCoordinates.has(key) ||
        !Number.isSafeInteger(rail.entranceIndex) ||
        rail.entranceIndex < 0 ||
        rail.entranceIndex > 5 ||
        !Number.isSafeInteger(rail.exitIndex) ||
        rail.exitIndex < 0 ||
        rail.exitIndex > 5 ||
        rail.entranceIndex === rail.exitIndex ||
        !Number.isSafeInteger(rail.rotation)
      ) {
        throw new Error(`Road puzzle map ${map.uid} has invalid fixed rails.`);
      }
      fixedRailCoordinates.add(key);
    }
    const fixedTypes = [...tileTypes.values()];
    if (
      fixedTypes.filter((type) => type === 1).length !== 1 ||
      fixedTypes.filter((type) => type === 2).length !== 1 ||
      fixedTypes.filter((type) => type === 3).length === 0
    ) {
      throw new Error(`Road puzzle map ${map.uid} has invalid station terrain.`);
    }
    for (const [key, type] of tileTypes) {
      if ((type === 1 || type === 2 || type === 3) !== fixedRailCoordinates.has(key)) {
        throw new Error(`Road puzzle map ${map.uid} is missing or has an unexpected fixed rail.`);
      }
    }
    return {
      uid: map.uid,
      name: map.name,
      deck,
      tiles: map.tiles.map(({ x, y, z, type, rotation }) => ({ x, y, z, type, rotation })),
      fixedRails: map.fixedRails.map(({ x, y, z, entranceIndex, exitIndex, rotation }) => ({
        x,
        y,
        z,
        entranceIndex,
        exitIndex,
        rotation,
      })),
    };
  });

  const seenRounds = new Set<number>();
  const rounds = roadPuzzle.rounds.map((round) => {
    if (
      !Number.isSafeInteger(round.round) ||
      round.round < 1 ||
      seenRounds.has(round.round) ||
      round.mapUids.length === 0
    ) {
      throw new Error("Road puzzle round configuration is invalid.");
    }
    seenRounds.add(round.round);
    if (round.mapUids.some((uid) => !mapsByUid.has(uid))) {
      throw new Error(`Road puzzle round ${round.round} references a missing map.`);
    }
    return {
      round: round.round,
      isLoop: round.isLoop,
      mapUids: [...round.mapUids],
      rewards: transformRoadPuzzleRewards(round.rewards),
      additionalRewards: transformRoadPuzzleRewards(round.additionalRewards),
    };
  });

  return {
    instantClearRound: roadPuzzle.instantClearRound,
    railSetReward: transformRoadPuzzleRewards(roadPuzzle.railSetReward),
    rounds: rounds.sort((left, right) => left.round - right.round),
    maps: maps.sort((left, right) => Number(left.uid) - Number(right.uid)),
  };
}

function resolveRounds(condition: ServerCondition): MinigameConfig["rewardGroups"][number]["rounds"] {
  if (condition.type === "exact" && condition.values) {
    return condition.values;
  }
  if (condition.type === "gte" && condition.value != null) {
    return { gte: condition.value };
  }
  if (condition.type === "values" && condition.values) {
    return condition.values;
  }
  if (condition.type === "modulo" && condition.divisor != null && condition.remainders) {
    return { divisor: condition.divisor, remainders: condition.remainders };
  }
  return "subsequent";
}

function transformTreasureRewardItems(
  rewards: NonNullable<ServerTreasureHunt>["rounds"][number]["openCellRewards"],
): RewardItem[] {
  return rewards.map((reward) => {
    if (!reward.resource) {
      throw new Error("Treasure hunt reward is missing its resource.");
    }
    return {
      resourceType: reward.resource.type,
      resourceUid: reward.resource.uid,
      resourceName: reward.resource.name,
      imageUrl: getEmblemImageUrl(reward.resource),
      quantity: reward.quantity,
      rarity: reward.resource.rarity ?? undefined,
    };
  });
}

function transformTreasureHunt(treasureHunt: ServerTreasureHunt | null): MinigameConfig["treasureHunt"] {
  if (!treasureHunt) {
    return null;
  }

  if (!Number.isSafeInteger(treasureHunt.loopRound) || treasureHunt.loopRound < 1) {
    throw new Error("Treasure hunt loop round is invalid.");
  }
  if (!Array.isArray(treasureHunt.rounds)) {
    throw new Error("Treasure hunt rounds are missing.");
  }
  if (treasureHunt.rounds.length < treasureHunt.loopRound) {
    throw new Error("Treasure hunt round configuration is incomplete.");
  }
  const configuredRounds = new Set(treasureHunt.rounds.map((round) => round.round));
  for (let round = 1; round <= treasureHunt.loopRound; round += 1) {
    if (!configuredRounds.has(round)) {
      throw new Error(`Treasure hunt round ${round} is missing its configuration.`);
    }
  }

  return {
    loopRound: treasureHunt.loopRound,
    rounds: treasureHunt.rounds.map((round) => {
      if (!round.cellCost.resource) {
        throw new Error("Treasure hunt cell cost is missing its resource.");
      }
      if (round.openCellRewards.length === 0) {
        throw new Error("Treasure hunt round is missing open-cell rewards.");
      }
      if (round.treasures.length === 0) {
        throw new Error("Treasure hunt round is missing treasures.");
      }

      return {
        round: round.round,
        boardWidth: round.boardWidth,
        boardHeight: round.boardHeight,
        cellCost: {
          resourceType: round.cellCost.resource.type,
          resourceUid: round.cellCost.resource.uid,
          resourceName: round.cellCost.resource.name,
          imageUrl: getEmblemImageUrl(round.cellCost.resource),
          quantity: round.cellCost.quantity,
        },
        openCellRewards: transformTreasureRewardItems(round.openCellRewards),
        treasures: round.treasures.map((treasure) => ({
          uid: treasure.uid,
          width: treasure.width,
          height: treasure.height,
          count: treasure.count,
          rewards: transformTreasureRewardItems(treasure.rewards),
        })),
      };
    }),
  };
}

function transformCardFlip(cardFlip: ServerCardFlip): MinigameConfig["cardFlip"] {
  if (!cardFlip) {
    return { status: "unavailable" };
  }
  if (!cardFlip.flipCosts || !cardFlip.drawRules) return { status: "invalid" };

  const { drawRules } = cardFlip;
  if (
    drawRules.model !== "low_rarity_count_v1" ||
    drawRules.resetOnShuffle !== true ||
    drawRules.withReplacement !== true ||
    !Number.isSafeInteger(cardFlip.slotCount) ||
    cardFlip.slotCount <= 0 ||
    !Number.isSafeInteger(drawRules.maxDrawCount) ||
    drawRules.maxDrawCount <= 0 ||
    !Number.isSafeInteger(drawRules.initialGroup) ||
    drawRules.initialGroup < 1 ||
    drawRules.initialGroup > cardFlip.slotCount ||
    !Array.isArray(drawRules.advanceOnRarities)
  ) {
    return { status: "invalid" };
  }

  const flipCosts = [...cardFlip.flipCosts].sort((left, right) => left.flip - right.flip);
  if (flipCosts.length !== drawRules.maxDrawCount || flipCosts.some(({ flip }, index) => flip !== index + 1)) {
    return { status: "invalid" };
  }
  const payments: MinigamePayment[][] = [];
  let paymentIdentity: string | null = null;
  for (const flipCost of flipCosts) {
    if (flipCost.payments.length !== 1) return { status: "invalid" };
    const payment = flipCost.payments[0];
    const resource = payment?.resource;
    if (!payment || !resource) return { status: "invalid" };
    const identity = `${resource.type}:${resource.uid}`;
    if (paymentIdentity !== null && identity !== paymentIdentity) return { status: "invalid" };
    paymentIdentity = identity;
    payments.push([
      {
        resourceType: resource.type,
        resourceUid: resource.uid,
        resourceName: resource.name,
        imageUrl: getEmblemImageUrl(resource),
        quantity: payment.quantity,
      },
    ]);
  }
  if (!Array.isArray(cardFlip.cards) || cardFlip.cards.length === 0) return { status: "invalid" };

  const cards = [];
  for (const card of cardFlip.cards) {
    if (card.rarity == null || !Array.isArray(card.rewards) || card.rewards.length === 0) {
      return { status: "invalid" };
    }
    const slots = card.slots.map(({ slot, weight }) => ({ slot, weight }));
    if (
      slots.some(
        ({ slot, weight }) =>
          !Number.isSafeInteger(slot) ||
          slot < 1 ||
          slot > cardFlip.slotCount ||
          !Number.isFinite(weight) ||
          weight < 0,
      ) ||
      new Set(slots.map(({ slot }) => slot)).size !== slots.length
    ) {
      return { status: "invalid" };
    }

    const rewards: RewardItem[] = [];
    for (const { quantity, resource } of card.rewards) {
      if (!resource) return { status: "invalid" };
      rewards.push({
        resourceType: resource.type,
        resourceUid: resource.uid,
        resourceName: resource.name,
        imageUrl: getEmblemImageUrl(resource),
        quantity,
        rarity: resource.rarity ?? undefined,
      });
    }

    cards.push({
      uid: card.uid,
      name: card.name?.trim() || null,
      rarity: card.rarity,
      imageUrl: card.cardGroupUid ? eventCardImageUrl(card.cardGroupUid) : null,
      slots,
      rewards,
    });
  }

  return {
    status: "available",
    slotCount: cardFlip.slotCount,
    flipCosts: flipCosts.map(({ flip }, index) => ({ flip, payments: payments[index] })),
    drawRules: {
      initialGroup: drawRules.initialGroup,
      maxDrawCount: drawRules.maxDrawCount,
      advanceOnRarities: [...drawRules.advanceOnRarities],
    },
    cards,
  };
}

// The card game's missions come with the event run, not with the minigame config.
function withCardGameMissions(
  cardGame: CardGameData,
  missions: NonNullable<EventContentData>["missions"],
): CardGameData {
  return cardGame.status === "available"
    ? { status: "available", config: { ...cardGame.config, missions: transformCardGameMissions(missions) } }
    : cardGame;
}

function transformMinigameConfigs(
  configs: NonNullable<EventContentData>["minigameConfigs"],
  missions: NonNullable<EventContentData>["missions"] = [],
  stageTotalRewards: NonNullable<EventContentData>["stageTotalRewards"] = [],
): MinigameConfig | null {
  if (configs.length === 0) return null;
  const serverConfig = configs[0];
  const transformedCardFlip =
    serverConfig.minigameType === "card_flip" ? transformCardFlip(serverConfig.cardFlip) : undefined;
      const transformedRoadPuzzle =
    serverConfig.minigameType === "road_puzzle" ? transformRoadPuzzle(serverConfig.roadPuzzle) : undefined;
  const transformedJanken = serverConfig.minigameType === "janken" ? transformJanken(serverConfig.janken) : undefined;
  const transformedCardGame =
    serverConfig.minigameType === "card_game"
      ? withCardGameMissions(transformCardGame(serverConfig.cardGame), missions)
      : undefined;
  const transformedEventLocation =
    serverConfig.minigameType === "event_location"
      ? transformEventLocation(serverConfig.eventLocation, missions, stageTotalRewards)
      : undefined;
  const cardFlipPayment =
    transformedCardFlip?.status === "available" ? transformedCardFlip.flipCosts[0]?.payments[0] : null;
  const jankenPaymentResource = transformedJanken?.status === "available" ? transformedJanken.stages[0]?.entryCost : null;
  const cardGameEntryCost = transformedCardGame?.status === "available" ? transformedCardGame.config.entryCost : null;
  const eventLocationRunCost =
    transformedEventLocation?.status === "available" ? transformedEventLocation.config.runCost : null;
  const eventLocationModel =
    transformedEventLocation?.status === "available" ? deriveEventLocationModel(transformedEventLocation.config) : null;
  const paymentResource = cardFlipPayment
    ? {
        type: cardFlipPayment.resourceType,
        uid: cardFlipPayment.resourceUid,
        name: cardFlipPayment.resourceName ?? "재화",
        imageUrl: cardFlipPayment.imageUrl,
      }
    : cardGameEntryCost
      ? {
          type: cardGameEntryCost.resourceType,
          uid: cardGameEntryCost.resourceUid,
          name: cardGameEntryCost.resourceName ?? "재화",
          imageUrl: cardGameEntryCost.imageUrl,
        }
      : eventLocationRunCost
        ? {
            type: eventLocationRunCost.resourceType,
            uid: eventLocationRunCost.resourceUid,
            name: eventLocationRunCost.resourceName ?? "재화",
            imageUrl: eventLocationRunCost.imageUrl,
          }
        : jankenPaymentResource
          ? {
              type: jankenPaymentResource.resourceType,
              uid: jankenPaymentResource.resourceUid,
              name: jankenPaymentResource.resourceName ?? "재화",
              imageUrl: jankenPaymentResource.imageUrl,
            }
          : serverConfig.payment.resource;
  if (!paymentResource) {
    if (serverConfig.minigameType === "road_puzzle") {
      throw new Error("Road puzzle placement payment is missing its resource.");
    }
    return null;
  }

  const payments =
    transformedCardFlip?.status === "available"
      ? transformedCardFlip.flipCosts[0].payments
      : serverConfig.payments.flatMap((payment) =>
          payment.resource
            ? [
                {
                  resourceType: payment.resource.type,
                  resourceUid: payment.resource.uid,
                  resourceName: payment.resource.name,
                  imageUrl: getEmblemImageUrl(payment.resource),
                  quantity: payment.quantity,
                },
              ]
            : [],
        );

  return {
    minigameType: serverConfig.minigameType as MinigameConfig["minigameType"],
    treasureHunt: transformTreasureHunt(serverConfig.treasureHunt),
    cardFlip: transformedCardFlip,
    ...(serverConfig.minigameType === "road_puzzle" ? { roadPuzzle: transformedRoadPuzzle } : {}),
    ...(serverConfig.minigameType === "janken" ? { janken: transformedJanken ?? { status: "unavailable" as const } } : {}),
    ...(serverConfig.minigameType === "box_gacha" ? { boxGacha: transformBoxGacha(serverConfig.boxGacha) } : {}),
    ...(transformedCardGame ? { cardGame: transformedCardGame } : {}),
    ...(transformedEventLocation ? { eventLocation: transformedEventLocation } : {}),
    payment: {
      resourceType: paymentResource.type,
      resourceUid: paymentResource.uid,
      resourceName: paymentResource.name,
      imageUrl: getEmblemImageUrl(paymentResource),
      quantity:
        cardFlipPayment?.quantity ??
        cardGameEntryCost?.quantity ??
        eventLocationRunCost?.quantity ??
        jankenPaymentResource?.quantity ??
        serverConfig.payment.quantity,
    },
    payments,
    rewardGroups: eventLocationModel
      ? eventLocationRewardGroups(eventLocationModel)
      : serverConfig.rewardGroups.map((group) => ({
      rounds: resolveRounds(group.condition),
      payments: group.payments.flatMap((payment) =>
        payment.resource
          ? [
              {
                resourceType: payment.resource.type,
                resourceUid: payment.resource.uid,
                resourceName: payment.resource.name,
                imageUrl: getEmblemImageUrl(payment.resource),
                quantityMin: payment.quantityMin,
                quantityExpected: payment.quantityExpected,
                quantityMax: payment.quantityMax,
                quantityVariable: payment.quantityVariable,
              },
            ]
          : [],
      ),
      rewards: group.rewards.flatMap((r) =>
        r.resource
          ? [
              {
                resourceType: r.resource.type,
                resourceUid: r.resource.uid,
                resourceName: r.resource.name,
                imageUrl: getEmblemImageUrl(r.resource),
                quantity: r.quantity,
                rarity: r.resource.rarity ?? undefined,
              },
            ]
          : [],
      ),
    })),
  };
}

export async function getEventShopContent(
  env: Env,
  timelineUid: string,
  forceRefresh = false,
  ctx?: ExecutionContext,
  language: SiteLanguage = "ko",
) {
  const metadata = await getEventMetadata(env, timelineUid, ctx);
  if (!metadata) {
    return null;
  }

  return getEventShopContentForMetadata(env, metadata, forceRefresh, language);
}

/** The names of a translated read are the game data's in that language, or its Japanese ones. */
export async function getEventShopContentForMetadata(
  env: Env,
  metadata: EventMetadata,
  forceRefresh = false,
  language: SiteLanguage = "ko",
) {
  const shopContentUid = metadata.shopContentUid ?? metadata.contentUid;
  if (!shopContentUid) {
    return null;
  }

  const { runType } = metadata;
  const translated = isTranslatedLanguage(language);

  return fetchLazySourceCached(
    env,
    cacheKey(
      "source",
      "event-shop",
      11,
      cacheQuery({ contentUid: shopContentUid, runType, ...(translated ? { language } : {}) }),
    ),
    async () => {
      const { data, error } = await runQuery(eventContentShopContentQuery, {
        eventUid: shopContentUid,
        runType: toRunTypeEnum(runType),
        ...localizedFieldVariables(language),
      });
      if (error) throw error;
      if (!data) throw new Error("Failed to fetch event shop metadata.");
      if (!data.eventContent) return null;

      const content = translated ? withTranslatedNames(data.eventContent, language) : data.eventContent;
      const { stages, shopResources, bonuses, minigameConfigs, missions, stageTotalRewards } = content;
      return {
        stages: transformStages(stages),
        shopResources: transformShopResources(shopResources),
        eventRewardBonus: transformBonuses(bonuses),
        minigameConfig: transformMinigameConfigs(minigameConfigs, missions, stageTotalRewards),
        // BAQL enters the card game's missions before its configuration, so a run with the first and not the second
        // is waiting for the card game, not without one.
        ...(hasCardGameMissions(missions) && !minigameConfigs.some(({ minigameType }) => minigameType === "card_game")
          ? { awaitingCardGame: true as const }
          : {}),
      };
    },
    // The shop screens show "no data" for a missing or itemless shop, so that snapshot must not outlive data entry.
    // BAQL also fills box gacha and card game details after the event itself, so one without them is rechecked as soon.
    (shop) =>
      shop === null || shop.shopResources.length === 0 || shop.minigameConfig?.boxGacha?.status === "unavailable" ||
      shop.minigameConfig?.cardGame?.status === "unavailable" ||
      shop.minigameConfig?.eventLocation?.status === "unavailable" ||
      shop.awaitingCardGame === true
        ? EVENT_UNREGISTERED_CONTENT_TTL
        : EVENT_STATIC_CONTENT_TTL,
    forceRefresh,
    // The hourly refresh of the translated sources must see a failure, so that the next run reads the names again.
    { rejectOnForcedRefresh: translated },
  );
}

/** Gets the cached minigame type using event metadata already loaded by the caller. */
export async function getEventMinigameType(
  env: Env,
  metadata: Pick<EventMetadata, "contentUid" | "shopContentUid" | "runType">,
  forceRefresh = false,
): Promise<MinigameConfig["minigameType"] | null> {
  const contentUid = metadata.shopContentUid ?? metadata.contentUid;
  if (!contentUid) {
    return null;
  }

  const { runType } = metadata;
  const cached = await fetchLazySourceCached<CachedEventMinigameType>(
    env,
    cacheKey("source", "event-minigame-type", 6, cacheQuery({ contentUid, runType })),
    async () => {
      const { data, error } = await runQuery(eventContentMinigameTypeQuery, {
        eventUid: contentUid,
        runType: toRunTypeEnum(runType),
      });
      if (error || !data) {
        throw error ?? new Error("Failed to fetch event minigame type.");
      }

      const content = data.eventContent;
      const minigameType = (content?.minigameConfigs[0]?.minigameType as MinigameConfig["minigameType"] | undefined) ?? null;
      return {
        minigameType,
        registered:
          minigameType !== null || (content !== null && (content.stages.length > 0 || content.shopResources.length > 0)),
        awaitingCardGame: minigameType !== "card_game" && content !== null && hasCardGameMissions(content.missions),
      };
    },
    // Many events have no minigame at all, so only a run with nothing entered yet, or with the card game's missions
    // and not yet its configuration, is rechecked soon.
    ({ registered, awaitingCardGame }) =>
      registered && !awaitingCardGame ? EVENT_STATIC_CONTENT_TTL : EVENT_UNREGISTERED_CONTENT_TTL,
    forceRefresh,
  );
  return cached.minigameType;
}
