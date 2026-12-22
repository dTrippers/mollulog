import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { raidTypeFromParam } from "~/domain/raid";
import { routeError } from "~/lib/http-errors";
import { getRaidDefenseTypeSetByQuery } from "~/models/raid";
import { getKoreanRaidScheduleByTypeAndSeason } from "~/models/raid-season.server";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

export const loader = async ({ context, params, request }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const raidType = params.raidType ? raidTypeFromParam(params.raidType) : null;
  const seasonIndex = Number.parseInt(params.seasonIndex ?? "", 10);
  if (!raidType || Number.isNaN(seasonIndex)) {
    throw routeError(404, "raid.not_found", "레이드 정보를 찾을 수 없어요.");
  }
  const raid = await getKoreanRaidScheduleByTypeAndSeason(context.cloudflare.env, raidType, seasonIndex);
  if (!raid) throw routeError(404, "raid.not_found", "레이드 정보를 찾을 수 없어요.");

  const currentSearchParams = new URL(request.url).searchParams;
  const defenseTypeSet = getRaidDefenseTypeSetByQuery(
    raid.defenseTypeSets,
    currentSearchParams.get("defenseTypeSet"),
    currentSearchParams.get("defenseType"),
  );
  const timelineSearchParams = new URLSearchParams({
    bossUid: raid.raidBoss.uid,
    terrain: raid.terrain,
  });
  if (defenseTypeSet?.primaryDefenseType) {
    timelineSearchParams.set("defenseType", defenseTypeSet.primaryDefenseType);
  }
  const difficulty = currentSearchParams.get("difficulty");
  if (difficulty) timelineSearchParams.set("difficulty", difficulty);

  return redirect(`/timelines?${timelineSearchParams.toString()}`);
};

export default function LegacyRaidWalkthroughTimelineRedirect() {
  return null;
}
