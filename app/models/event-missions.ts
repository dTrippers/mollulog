import type { RewardItem } from "~/domain/event-shop";
import type { EventMission, EventMissionContent, EventMissionKind, EventMissionText } from "~/domain/event-missions";
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { graphql } from "~/graphql";
import type { EventMissionsQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchLazySourceCached } from "~/lib/cache";
import { localizedFieldVariables } from "~/lib/game-text";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";
import { type EventShopMetadata, toRunTypeEnum } from "./event-content";

const EVENT_MISSIONS_TTL = 7 * 24 * 60 * 60;
// BAQL fills in an event's missions and their sentences after the event itself, so a run without them is read again soon.
const INCOMPLETE_EVENT_MISSIONS_TTL = 60 * 60;

const eventMissionsQuery = graphql(`
  query EventMissions($eventUid: String!, $runType: RunTypeEnum!, $translated: Boolean!, $languages: [Language!]!) {
    eventContent(uid: $eventUid) {
      stages(runType: $runType) { uid stageType stageNumber }
      missions(runType: $runType) {
        uid displayOrder category resetType
        condition { parameters }
        description(lang: ko) @skip(if: $translated) { template parameters { id text } }
        localizedDescription(languages: $languages) @include(if: $translated) { language value { template parameters { id text } } }
        reward { amount resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
      }
      stageTotalRewards(runType: $runType) {
        requiredAmount
        items { amount resource { type uid name localizedName(languages: $languages) @include(if: $translated) { value } rarity ... on Emblem { imageUrl(lang: ko) } } }
      }
    }
  }
`);

type ServerContent = NonNullable<EventMissionsQuery["eventContent"]>;
type ServerMission = ServerContent["missions"][number];
type ServerStage = ServerContent["stages"][number];
type ServerResource = ServerMission["reward"]["resource"];

// The game writes the three kinds of stages in English in its mission sentences, in every language.
const STAGE_KIND_NAMES: Record<string, string> = { story: "Story", stage: "Quest", challenge: "Challenge" };

const isNumber = (text: string) => /^[\d,]+$/.test(text);

function missionKind({ category, resetType }: Pick<ServerMission, "category" | "resetType">): EventMissionKind {
  if (resetType === "daily") return "daily";
  return category === "minigameEvent" ? "minigame" : "event";
}

// The sentence of a mission for one stage names the stage by the event's name and a number, which reads the same for a
// quest and a challenge. The condition carries the stage's uid, so the kind of the stage takes the place of the event's
// name. A sentence of any other form stays as the game data has it.
function withStageKind(
  text: EventMissionText,
  parameters: readonly string[],
  stages: ReadonlyMap<string, ServerStage>,
): EventMissionText {
  const named = parameters.flatMap((uid) => stages.get(uid) ?? []);
  const names = text.parameters.filter((parameter) => !isNumber(parameter.text));
  const kind = named.length === 1 ? STAGE_KIND_NAMES[named[0].stageType] : undefined;
  if (!kind || names.length !== 1 || !text.parameters.some((parameter) => parameter.text === named[0].stageNumber)) {
    return text;
  }
  return {
    ...text,
    parameters: text.parameters.map((parameter) => (parameter === names[0] ? { ...parameter, text: kind } : parameter)),
  };
}

function missionText(mission: ServerMission, language: SiteLanguage): EventMissionText | null {
  const localized = mission.localizedDescription;
  const description = isTranslatedLanguage(language) ? localized?.value : mission.description;
  if (!description?.template.trim()) return null;
  return {
    template: description.template,
    parameters: description.parameters.map(({ id, text }) => ({ id, text })),
    ...(localized && localized.language !== language ? { language: localized.language } : {}),
  };
}

function rewardItem(resource: ServerResource, quantity: number, language: SiteLanguage): RewardItem {
  return {
    resourceType: resource.type,
    resourceUid: resource.uid,
    resourceName: isTranslatedLanguage(language)
      ? resource.localizedName?.value || NAME_UNAVAILABLE[language]
      : resource.name,
    quantity,
    rarity: resource.rarity,
    ...("imageUrl" in resource ? { imageUrl: resource.imageUrl } : {}),
  };
}

const KIND_ORDER: readonly EventMissionKind[] = ["daily", "event", "minigame"];

export function transformEventMissions(content: ServerContent, language: SiteLanguage): EventMissionContent {
  const stages = new Map(content.stages.map((stage) => [stage.uid, stage]));
  const missions = content.missions.map((mission): EventMission => {
    const text = missionText(mission, language);
    return {
      uid: mission.uid,
      kind: missionKind(mission),
      number: mission.displayOrder,
      text: text && withStageKind(text, mission.condition.parameters, stages),
      reward: rewardItem(mission.reward.resource, mission.reward.amount, language),
    };
  });
  return {
    missions: missions.sort(
      (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.number - b.number,
    ),
    pointRewards: content.stageTotalRewards
      .map(({ requiredAmount, items }) => ({
        requiredAmount,
        rewards: items.map(({ amount, resource }) => {
          if (!resource) throw new Error(`The event point reward at ${requiredAmount} points misses its resource.`);
          return rewardItem(resource, amount, language);
        }),
      }))
      .sort((a, b) => a.requiredAmount - b.requiredAmount),
  };
}

/** The missions and the event point rewards of a page's run. null for an event without game data. */
export async function getEventMissionContent(
  env: Env,
  metadata: Pick<EventShopMetadata, "contentUid" | "shopContentUid" | "runType">,
  language: SiteLanguage = "ko",
): Promise<EventMissionContent | null> {
  const contentUid = metadata.shopContentUid ?? metadata.contentUid;
  if (!contentUid) return null;
  const { runType } = metadata;
  return fetchLazySourceCached(
    env,
    cacheKey(
      "source",
      "event-missions",
      1,
      cacheQuery({ contentUid, runType, ...(isTranslatedLanguage(language) ? { language } : {}) }),
    ),
    async () => {
      const { data, error } = await runQuery(eventMissionsQuery, {
        eventUid: contentUid,
        runType: toRunTypeEnum(runType),
        ...localizedFieldVariables(language),
      });
      if (error) throw error;
      if (!data) throw new Error("Failed to fetch event missions.");
      return data.eventContent ? transformEventMissions(data.eventContent, language) : null;
    },
    (content) =>
      content === null || content.missions.length === 0 || content.missions.some(({ text }) => text === null)
        ? INCOMPLETE_EVENT_MISSIONS_TTL
        : EVENT_MISSIONS_TTL,
  );
}

export type EventMissionAvailability = "available" | "no-data" | "unavailable";

/** Whether the missions screen has anything to show for a page. Reads the content the screen itself shows in `language`. */
export async function getEventMissionAvailability(
  env: Env,
  metadata: Pick<EventShopMetadata, "contentUid" | "shopContentUid" | "runType">,
  language: SiteLanguage = "ko",
): Promise<EventMissionAvailability> {
  try {
    const content = await getEventMissionContent(env, metadata, language);
    return content && (content.missions.length > 0 || content.pointRewards.length > 0) ? "available" : "no-data";
  } catch {
    return "unavailable";
  }
}
