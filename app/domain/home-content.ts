import type { TimelineContent } from "~/domain/timeline-content";
import type { Defense, Terrain } from "~/graphql/graphql";
import { compareInstantAsc, isInstantAfter, type UtcIsoString } from "~/lib/date-time";
import { campaignCategoryLocale, drillTypeLocale } from "~/locales/ko";

export type HomeCampaign = {
  uid: string;
  category: string[];
  multiplier: number;
  startAt: UtcIsoString;
  endAt: UtcIsoString;
};

export type HomeCampaignSummary = {
  uid: string;
  categoryLabel: string;
  multiplier: number;
  endAt: UtcIsoString;
};

export type HomeCampaignSelection = { status: "success"; campaigns: HomeCampaignSummary[] } | { status: "error" };

export function selectHomeCampaigns(campaigns: HomeCampaign[], now: UtcIsoString): HomeCampaignSelection {
  const ongoingCampaigns = campaigns
    .filter(({ startAt, endAt }) => !isInstantAfter(startAt, now) && isInstantAfter(endAt, now))
    .sort((a, b) => compareInstantAsc(a.endAt, b.endAt));

  const campaignSummaries: HomeCampaignSummary[] = [];
  for (const campaign of ongoingCampaigns) {
    const categories = campaign.category.map((category) => campaignCategoryLocale[category]);
    if (categories.length === 0 || categories.some((category) => !category)) {
      return { status: "error" };
    }

    campaignSummaries.push({
      uid: campaign.uid,
      categoryLabel: categories.join(" · "),
      multiplier: campaign.multiplier,
      endAt: campaign.endAt,
    });
  }

  return { status: "success", campaigns: campaignSummaries };
}

/** A BAQL joint firing drill with its schedules in every region. */
export type BaqlJointFiringDrill = {
  uid: string;
  season: number;
  drillType: string;
  terrain: Terrain;
  defenseType: Defense;
  schedules: {
    region: string;
    startAt: UtcIsoString;
    endAt: UtcIsoString | null;
  }[];
};

/** A MolluLog `joint_firing_drill` timeline row: a Korean-server drill schedule, naming its BAQL drill by `content_uid`. */
export type JointFiringDrillRow = Pick<TimelineContent, "uid" | "contentUid" | "startAt" | "endAt">;

/** A drill with its Korean-server schedules (`koreanJointFiringDrills`). */
export type HomeJointFiringDrill = {
  season: number;
  drillType: string;
  terrain: Terrain;
  defenseType: Defense;
  schedules: {
    startAt: UtcIsoString;
    endAt: UtcIsoString | null;
  }[];
};

/**
 * The Korean server's drills: each BAQL drill with its `gl` schedules when BAQL has any (the Korean server announced
 * it), otherwise with the dates of the MolluLog rows that name it (forecasts). The type, terrain and defense type are
 * BAQL's. A row that names no BAQL drill, or none at all, throws: its drill cannot be shown.
 */
export function koreanJointFiringDrills(
  drills: readonly BaqlJointFiringDrill[],
  rows: readonly JointFiringDrillRow[],
): HomeJointFiringDrill[] {
  const drillUids = new Set(drills.map((drill) => drill.uid));
  for (const row of rows) {
    if (row.contentUid === null || !drillUids.has(row.contentUid)) {
      throw new Error(`joint firing drill row ${row.uid} names no BAQL drill: ${row.contentUid ?? "null"}`);
    }
  }
  return drills.flatMap((drill) => {
    const glSchedules = drill.schedules.filter(({ region }) => region === "gl");
    const schedules =
      glSchedules.length > 0
        ? glSchedules.map(({ startAt, endAt }) => ({ startAt, endAt }))
        : rows.filter((row) => row.contentUid === drill.uid).map(({ startAt, endAt }) => ({ startAt, endAt }));
    if (schedules.length === 0) return [];
    return [{ season: drill.season, drillType: drill.drillType, terrain: drill.terrain, defenseType: drill.defenseType, schedules }];
  });
}

export type HomeJointFiringDrillSelection =
  | {
      kind: "ongoing";
      season: number;
      drillTypeLabel: string;
      terrain: Terrain;
      defenseType: Defense;
      endAt: UtcIsoString;
    }
  | {
      kind: "upcoming";
      season: number;
      drillTypeLabel: string;
      terrain: Terrain;
      defenseType: Defense;
      startAt: UtcIsoString;
    }
  | { kind: "none" }
  | { kind: "error" };

export function selectHomeJointFiringDrill(
  drills: HomeJointFiringDrill[],
  now: UtcIsoString,
): HomeJointFiringDrillSelection {
  const glSchedules = drills.flatMap((drill) =>
    drill.schedules
      .map((schedule) => ({
        ...schedule,
        season: drill.season,
        drillType: drill.drillType,
        terrain: drill.terrain,
        defenseType: drill.defenseType,
      })),
  );

  const ongoing = glSchedules
    .filter(({ startAt, endAt }) => !isInstantAfter(startAt, now) && (!endAt || isInstantAfter(endAt, now)))
    .sort((a, b) => {
      if (!a.endAt) return b.endAt ? 1 : 0;
      if (!b.endAt) return -1;
      return compareInstantAsc(a.endAt, b.endAt);
    });

  if (ongoing.length > 0) {
    const schedule = ongoing[0];
    const drillTypeLabel = drillTypeLocale[schedule.drillType];
    if (!schedule.endAt || !drillTypeLabel) {
      return { kind: "error" };
    }
    return {
      kind: "ongoing",
      season: schedule.season,
      drillTypeLabel,
      terrain: schedule.terrain,
      defenseType: schedule.defenseType,
      endAt: schedule.endAt,
    };
  }

  const upcoming = glSchedules
    .filter(({ startAt }) => isInstantAfter(startAt, now))
    .sort((a, b) => compareInstantAsc(a.startAt, b.startAt));
  if (upcoming.length === 0) {
    return { kind: "none" };
  }

  const schedule = upcoming[0];
  const drillTypeLabel = drillTypeLocale[schedule.drillType];
  if (!drillTypeLabel) {
    return { kind: "error" };
  }
  return {
    kind: "upcoming",
    season: schedule.season,
    drillTypeLabel,
    terrain: schedule.terrain,
    defenseType: schedule.defenseType,
    startAt: schedule.startAt,
  };
}

export function selectHomeMainStory(content: TimelineContent | null, now: UtcIsoString) {
  return content && !isInstantAfter(content.startAt, now) ? content : null;
}
