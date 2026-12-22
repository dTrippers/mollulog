import { data, type LoaderFunctionArgs } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  parseRaidFormationSort,
  parseRaidFormationVideoCursor,
  type RaidFormationVideosData,
  raidFormationVideoCursor,
} from "~/domain/raid-formation";
import { WALKTHROUGH_TIMELINE_DIFFICULTIES, WALKTHROUGH_TIMELINE_TERRAINS } from "~/domain/walkthrough-timeline";
import { getRaidFormationVideos } from "~/models/raid-video-formations.server";
import { cardVideo, getTierCheck, TACTIC_VIDEOS_MORE_VIDEOS } from "~/views/tactic-videos.server";

// The next videos of one formation card on the 공략/택틱 영상 page, under the page's filters and sort.
export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const params = new URL(request.url).searchParams;
  const boss = params.get("boss");
  const defenseType = params.get("defenseType");
  const key = params.get("key");
  // The card's own terrain, apart from the page's terrain filter; empty for the card of videos of unknown terrain.
  const formationTerrain = params.get("formationTerrain");
  // Where the card's shown videos end, as the page or the previous request gave it.
  const after = parseRaidFormationVideoCursor(params.get("after"));
  if (!boss || !defenseType || !key || formationTerrain === null || !after) {
    throw data("Bad request", { status: 400 });
  }
  const pick = <T extends string>(values: readonly T[], name: string) =>
    values.find((value) => value === params.get(name)) ?? null;
  const formation = { boss, terrain: formationTerrain || null, defenseType, key };
  // The videos are the same for every viewer; whether the Sensei's students can clear each is worked out here.
  const sensei = await getActiveSensei(env, request, ctx);
  const [videosByFormation, canClear] = await Promise.all([
    getRaidFormationVideos(
      env,
      {
        boss,
        defenseType,
        terrain: pick(WALKTHROUGH_TIMELINE_TERRAINS, "terrain"),
        difficulty: pick(WALKTHROUGH_TIMELINE_DIFFICULTIES, "difficulty"),
        autoOnly: params.get("auto") === "1",
      },
      {
        formations: [formation],
        sort: parseRaidFormationSort(params.get("sort")),
        after,
        limit: TACTIC_VIDEOS_MORE_VIDEOS,
      },
      { ctx },
    ),
    getTierCheck(env, sensei),
  ]);
  // The page's formation ids carry the boss as formations group it, which may differ from the asked uid.
  const page = [...videosByFormation.values()][0];
  return {
    videos: (page?.videos ?? []).map((video) => cardVideo(video, canClear)),
    nextCursor: page?.next ? raidFormationVideoCursor(page.next) : null,
  } satisfies RaidFormationVideosData;
};
