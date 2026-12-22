import type { BaqlJointFiringDrill, HomeCampaign } from "~/domain/home-content";
import { graphql } from "~/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchLazySourceCached, ROUTE_CACHE_FRESH_TTL } from "~/lib/cache";
import { toUtcIso } from "~/lib/date-time";

const HOME_CAMPAIGNS_CACHE_KEY = cacheKey("source", "home-campaigns", 2, "region=gl");
const HOME_JOINT_FIRING_DRILLS_CACHE_KEY = cacheKey("source", "home-joint-firing-drills", 3, "all");

const homeCampaignsQuery = graphql(`
  query HomeCampaigns($region: String!, $endAfter: ISO8601DateTime) {
    campaigns(region: $region, endAfter: $endAfter) {
      uid
      category
      multiplier
      startAt
      endAt
    }
  }
`);

const homeJointFiringDrillsQuery = graphql(`
  query HomeJointFiringDrills {
    jointFiringDrills {
      uid
      season
      drillType
      terrain
      defenseType
      schedules {
        region
        startAt
        endAt
      }
    }
  }
`);

export function getHomeCampaigns(env: Env, forceRefresh = false) {
  return fetchLazySourceCached(
    env,
    HOME_CAMPAIGNS_CACHE_KEY,
    async (): Promise<HomeCampaign[]> => {
      const { data, error } = await runQuery(homeCampaignsQuery, {
        region: "gl",
        endAfter: new Date(),
      });
      if (error || !data) {
        throw error ?? new Error("failed to fetch home campaigns");
      }

      return data.campaigns.map((campaign) => ({
        uid: campaign.uid,
        category: campaign.category,
        multiplier: campaign.multiplier,
        startAt: toUtcIso(campaign.startAt),
        endAt: toUtcIso(campaign.endAt),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}

/**
 * Every BAQL drill with its schedules in every region, read whole: a drill the Korean server has not announced has no
 * `gl` schedule, and its JP schedule has long ended, so no date filter keeps it.
 */
export function getHomeJointFiringDrills(env: Env, forceRefresh = false) {
  return fetchLazySourceCached(
    env,
    HOME_JOINT_FIRING_DRILLS_CACHE_KEY,
    async (): Promise<BaqlJointFiringDrill[]> => {
      const { data, error } = await runQuery(homeJointFiringDrillsQuery, {});
      if (error || !data) {
        throw error ?? new Error("failed to fetch home joint firing drills");
      }

      return data.jointFiringDrills.map((drill) => ({
        uid: drill.uid,
        season: drill.season,
        drillType: drill.drillType,
        terrain: drill.terrain,
        defenseType: drill.defenseType,
        schedules: drill.schedules.map((schedule) => ({
          region: schedule.region,
          startAt: toUtcIso(schedule.startAt),
          endAt: schedule.endAt ? toUtcIso(schedule.endAt) : null,
        })),
      }));
    },
    ROUTE_CACHE_FRESH_TTL,
    forceRefresh,
  );
}
