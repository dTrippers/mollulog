import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchLazySourceCached } from "~/lib/cache";
import { toGameText } from "~/lib/game-text";
import { getEventMetadata, toRunTypeEnum } from "~/models/event-content";

const englishEventShopNamesQuery = graphql(`
  query EnglishEventShopNames($eventUid: String!, $runType: RunTypeEnum!) {
    eventContent(uid: $eventUid) {
      stages(runType: $runType) {
        rewards { resource { uid localizedName(languages: [en, ja]) { language value } } }
      }
      shopResources(runType: $runType) {
        resource { uid localizedName(languages: [en, ja]) { language value } }
        paymentResource { uid localizedName(languages: [en, ja]) { language value } }
        purchaseTiers { paymentResource { uid localizedName(languages: [en, ja]) { language value } } }
      }
      bonuses(runType: $runType) {
        resource { uid localizedName(languages: [en, ja]) { language value } }
      }
    }
  }
`);

const FRESH_TTL_SECONDS = 60 * 60;

/**
 * The English names of the resources of one event shop, by resource UID, in Japanese where the game has no English one.
 * A resource with neither is left out.
 */
export async function getEnglishEventShopResourceNames(
  env: Env,
  timelineUid: string,
  ctx?: ExecutionContext,
): Promise<Map<string, string>> {
  const metadata = await getEventMetadata(env, timelineUid, ctx);
  const contentUid = metadata?.shopContentUid ?? metadata?.contentUid;
  if (!metadata || !contentUid) return new Map();
  const { runType } = metadata;

  const entries = await fetchLazySourceCached(
    env,
    cacheKey("source", "event-shop-name", 1, cacheQuery({ contentUid, runType })),
    async () => {
      const { data, error } = await runQuery(englishEventShopNamesQuery, {
        eventUid: contentUid,
        runType: toRunTypeEnum(runType),
      });
      if (error || !data) throw error ?? new Error("Failed to fetch event shop names.");
      const content = data.eventContent;
      if (!content) return [];
      const resources = [
        ...content.stages.flatMap((stage) => stage.rewards.map(({ resource }) => resource)),
        ...content.shopResources.flatMap(({ resource, paymentResource, purchaseTiers }) => [
          resource,
          paymentResource,
          ...purchaseTiers.map((tier) => tier.paymentResource),
        ]),
        ...content.bonuses.map(({ resource }) => resource),
      ];
      return resources.flatMap((resource): [string, string][] => {
        const name = toGameText(resource?.localizedName, "en");
        if (!resource || !name) return [];
        return [[resource.uid, typeof name === "string" ? name : name.value]];
      });
    },
    FRESH_TTL_SECONDS,
  );
  return new Map(entries);
}
