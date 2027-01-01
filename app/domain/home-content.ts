import type { TimelineContent } from "~/domain/timeline-content";
import type { Defense, Terrain } from "~/graphql/graphql";
import { compareInstantAsc, isInstantAfter, type UtcIsoString } from "~/lib/date-time";
import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";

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

export function selectHomeCampaigns(
  campaigns: HomeCampaign[],
  now: UtcIsoString,
  language: SiteLanguage = "ko",
): HomeCampaignSelection {
  const ongoingCampaigns = campaigns
    .filter(({ startAt, endAt }) => !isInstantAfter(startAt, now) && isInstantAfter(endAt, now))
    .sort((a, b) => compareInstantAsc(a.endAt, b.endAt));

  const campaignSummaries: HomeCampaignSummary[] = [];
  for (const campaign of ongoingCampaigns) {
    const categories = campaign.category.map((category) => gameTerms[language].campaignCategory[category]);
    if (categories.length === 0 || categories.some((category) => !category)) {
      return { status: "error" };
    }

    campaignSummaries.push({
      uid: campaign.uid,
      categoryLabel: categories.join(language === "en" ? " / " : language === "ja" ? "・" : " · "),
      multiplier: campaign.multiplier,
      endAt: campaign.endAt,
    });
  }

  return { status: "success", campaigns: campaignSummaries };
}

/** A BAQL joint firing drill with its schedules in every region. */
export type BaqlJointFiringDrill = {
  uid: string;
  /**
   * The Korean-server season number. Null for a drill BAQL imported from a started JP season that the Korean server has
   * not announced: the number is entered with the GL schedule from the Korean notice.
   */
  season: number | null;
  drillType: string;
  /** Null for a drill BAQL created from a notice that does not state it, until the client gives it. */
  terrain: Terrain | null;
  /** Null for a drill BAQL created from a notice that does not state it, until the client gives it. */
  defenseType: Defense | null;
  schedules: {
    region: string;
    startAt: UtcIsoString;
    endAt: UtcIsoString | null;
  }[];
};

/**
 * A MolluLog `joint_firing_drill` timeline row: a Korean-server drill schedule, naming its BAQL drill by `content_uid`,
 * with its title (`name_i18n`, such as "55차: 사격시험").
 */
export type JointFiringDrillRow = Pick<TimelineContent, "uid" | "contentUid" | "startAt" | "endAt" | "nameI18n">;

type HomeJointFiringDrillSchedule = {
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
  row: JointFiringDrillRow | null;
};

/**
 * A drill with its Korean-server schedules (`koreanJointFiringDrills`). A schedule of an announced drill is BAQL's `gl`
 * schedule and has no `row`; a schedule of a forecast drill is the MolluLog row that dates it.
 */
export type HomeLinkedJointFiringDrill = {
  unlinked?: false;
  /** BAQL's Korean season number; null when BAQL has none. */
  season: number | null;
  drillType: string;
  /** BAQL's terrain; null when BAQL does not know it yet. */
  terrain: Terrain | null;
  /** BAQL's defense type; null when BAQL does not know it yet. */
  defenseType: Defense | null;
  schedules: HomeJointFiringDrillSchedule[];
};

/** A MolluLog row that names no BAQL drill, dated by the row: the home tile has nothing to show for it. */
export type HomeUnlinkedJointFiringDrill = {
  unlinked: true;
  schedules: (HomeJointFiringDrillSchedule & { row: JointFiringDrillRow })[];
};

export type HomeJointFiringDrill = HomeLinkedJointFiringDrill | HomeUnlinkedJointFiringDrill;

/**
 * The Korean server's drills: each BAQL drill with its `gl` schedules when BAQL has any (the Korean server announced
 * it), otherwise with the dates of the MolluLog rows that name it (forecasts), each schedule carrying its row. The
 * season, type, terrain and defense type are BAQL's. A row that names no BAQL drill (a null or unknown `content_uid`)
 * stays in `drills` as an unlinked drill with its row's dates, so that the selection fails only when it picks that row,
 * and is listed in `unlinkedRows` for the caller to log.
 */
export function koreanJointFiringDrills(
  drills: readonly BaqlJointFiringDrill[],
  rows: readonly JointFiringDrillRow[],
): { drills: HomeJointFiringDrill[]; unlinkedRows: JointFiringDrillRow[] } {
  const drillUids = new Set(drills.map((drill) => drill.uid));
  const unlinkedRows = rows.filter((row) => row.contentUid === null || !drillUids.has(row.contentUid));
  const linked = drills.flatMap((drill): HomeJointFiringDrill[] => {
    const glSchedules = drill.schedules.filter(({ region }) => region === "gl");
    const schedules =
      glSchedules.length > 0
        ? glSchedules.map(({ startAt, endAt }) => ({ startAt, endAt, row: null }))
        : rows
            .filter((row) => row.contentUid === drill.uid)
            .map((row) => ({ startAt: row.startAt, endAt: row.endAt, row }));
    if (schedules.length === 0) return [];
    return [
      {
        season: drill.season,
        drillType: drill.drillType,
        terrain: drill.terrain,
        defenseType: drill.defenseType,
        schedules,
      },
    ];
  });
  const unlinked = unlinkedRows.map(
    (row): HomeJointFiringDrill => ({ unlinked: true, schedules: [{ startAt: row.startAt, endAt: row.endAt, row }] }),
  );
  return { drills: [...linked, ...unlinked], unlinkedRows };
}

/**
 * The fields of a selected drill: BAQL's season (null only for a forecast), and for a forecast the MolluLog row that
 * dates the selected schedule (`forecastRow`); null for an announced drill.
 */
type HomeJointFiringDrillFields = {
  season: number | null;
  forecastRow: JointFiringDrillRow | null;
  drillTypeLabel: string;
  /** Null when BAQL does not know it yet: the tile leaves it out. */
  terrain: Terrain | null;
  /** Null when BAQL does not know it yet: the tile leaves it out. */
  defenseType: Defense | null;
};

export type HomeJointFiringDrillSelection =
  | ({ kind: "ongoing"; endAt: UtcIsoString } & HomeJointFiringDrillFields)
  | ({ kind: "upcoming"; startAt: UtcIsoString } & HomeJointFiringDrillFields)
  | { kind: "none" }
  | { kind: "error" };

/**
 * The drill the home tile shows: the ongoing schedule that ends first, else the next upcoming one. A schedule without an
 * end while it runs, a type without a label, an announced drill (BAQL's GL schedule) without a season, and a row that
 * names no BAQL drill (`unlinked`) are data errors (`error`).
 */
export function selectHomeJointFiringDrill(
  drills: HomeJointFiringDrill[],
  now: UtcIsoString,
  language: SiteLanguage = "ko",
): HomeJointFiringDrillSelection {
  const glSchedules = drills.flatMap((drill) =>
    drill.schedules.map((schedule) => ({ ...schedule, drill: drill.unlinked ? null : drill })),
  );
  const fields = (schedule: (typeof glSchedules)[number]): HomeJointFiringDrillFields | null => {
    if (schedule.drill === null) return null;
    const { season, drillType, terrain, defenseType } = schedule.drill;
    const drillTypeLabel = gameTerms[language].drillType[drillType];
    if (!drillTypeLabel || (schedule.row === null && season === null)) return null;
    return { season, forecastRow: schedule.row, drillTypeLabel, terrain, defenseType };
  };

  const ongoing = glSchedules
    .filter(({ startAt, endAt }) => !isInstantAfter(startAt, now) && (!endAt || isInstantAfter(endAt, now)))
    .sort((a, b) => {
      if (!a.endAt) return b.endAt ? 1 : 0;
      if (!b.endAt) return -1;
      return compareInstantAsc(a.endAt, b.endAt);
    });

  if (ongoing.length > 0) {
    const schedule = ongoing[0];
    const selected = fields(schedule);
    if (!schedule.endAt || !selected) {
      return { kind: "error" };
    }
    return { kind: "ongoing", ...selected, endAt: schedule.endAt };
  }

  const upcoming = glSchedules
    .filter(({ startAt }) => isInstantAfter(startAt, now))
    .sort((a, b) => compareInstantAsc(a.startAt, b.startAt));
  if (upcoming.length === 0) {
    return { kind: "none" };
  }

  const schedule = upcoming[0];
  const selected = fields(schedule);
  if (!selected) {
    return { kind: "error" };
  }
  return { kind: "upcoming", ...selected, startAt: schedule.startAt };
}

/** A drill's season; a forecast's is read from the start of its Korean title ("55차: …") when BAQL has none yet. */
function drillSeason(selection: Extract<HomeJointFiringDrillSelection, { kind: "ongoing" | "upcoming" }>): number {
  return selection.season ?? Number(/^(\d+)차/.exec(selection.forecastRow?.nameI18n.ko ?? "")?.[1] ?? Number.NaN);
}

/**
 * The name the home tile gives a selected drill (decision 1.1.62): a forecast drill by its MolluLog row's Korean title
 * as stored (`name_i18n.ko`, such as "55차: 사격시험"), whether or not BAQL has its season; an announced drill by BAQL's
 * season and type ("55차 사격시험"). Null when there is no name to show: a forecast row without a Korean title, or an
 * announced drill without a season (which the selection already reports as an error).
 *
 * The English site takes the row's English title when an operator wrote one. Without it, it names the drill by season and
 * type. The Japanese site always names it so.
 */
export function homeJointFiringDrillName(
  selection: Extract<HomeJointFiringDrillSelection, { kind: "ongoing" | "upcoming" }>,
  language: SiteLanguage = "ko",
): string | null {
  if (language === "en") {
    const written = selection.forecastRow?.nameI18n.en?.trim();
    if (written) return written;
    const season = drillSeason(selection);
    const type = `${selection.drillTypeLabel} Drill`;
    return Number.isNaN(season) ? type : `#${season}: ${type}`;
  }
  if (language === "ja") {
    const season = drillSeason(selection);
    const type = `${selection.drillTypeLabel}演習`;
    return Number.isNaN(season) ? type : `第${season}回 ${type}`;
  }
  if (selection.forecastRow !== null) return selection.forecastRow.nameI18n.ko || null;
  return selection.season === null ? null : `${selection.season}차 ${selection.drillTypeLabel}시험`;
}

export function selectHomeMainStory<Story extends TimelineContent>(content: Story | null, now: UtcIsoString) {
  return content && !isInstantAfter(content.startAt, now) ? content : null;
}
