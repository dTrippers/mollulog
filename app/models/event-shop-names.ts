import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, cacheQuery, fetchLazySourceCached } from "~/lib/cache";
import { GAME_TEXT_LANGUAGES, toGameText } from "~/lib/game-text";
import { getEventMetadata, toRunTypeEnum } from "~/models/event-content";
import type { TranslatedLanguage } from "~/lib/site-language";

const translatedEventShopNamesQuery = graphql(`
  query TranslatedEventShopNames($eventUid: String!, $runType: RunTypeEnum!, $languages: [Language!]!) {
    eventContent(uid: $eventUid) {
      stages(runType: $runType) {
        rewards { resource { uid localizedName(languages: $languages) { language value } } }
      }
      shopResources(runType: $runType) {
        resource { uid localizedName(languages: $languages) { language value } }
        paymentResource { uid localizedName(languages: $languages) { language value } }
        purchaseTiers { paymentResource { uid localizedName(languages: $languages) { language value } } }
      }
      bonuses(runType: $runType) {
        resource { uid localizedName(languages: $languages) { language value } }
      }
    }
  }
`);

const FRESH_TTL_SECONDS = 60 * 60;

/**
 * The names of the resources of one event shop on a translated site, by resource UID, in Japanese where the game has no
 * text in its language. A resource with neither is left out.
 */
export async function getTranslatedEventShopResourceNames(
  env: Env, language: TranslatedLanguage,
  timelineUid: string,
  ctx?: ExecutionContext,
): Promise<Map<string, string>> {
  const metadata = await getEventMetadata(env, timelineUid, ctx);
  const contentUid = metadata?.shopContentUid ?? metadata?.contentUid;
  if (!metadata || !contentUid) return new Map();
  const { runType } = metadata;

  const entries = await fetchLazySourceCached(
    env,
    cacheKey("source", "event-shop-name", 1, cacheQuery({ contentUid, runType, ...(language === "en" ? {} : { language }) })),
    async () => {
      const { data, error } = await runQuery(translatedEventShopNamesQuery, {
        eventUid: contentUid,
        runType: toRunTypeEnum(runType),
        languages: GAME_TEXT_LANGUAGES[language],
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
        const name = toGameText(resource?.localizedName, language);
        if (!resource || !name) return [];
        return [[resource.uid, typeof name === "string" ? name : name.value]];
      });
    },
    FRESH_TTL_SECONDS,
  );
  return new Map(entries);
}
