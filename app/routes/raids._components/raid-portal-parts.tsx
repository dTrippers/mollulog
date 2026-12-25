import { ClockIcon } from "@heroicons/react/16/solid";
import { DefenseTypeLabel } from "~/components/v2/features/raid-records/RaidRecordBits";
import { formatRaidSeasonPeriod } from "~/components/v2/features/raid-records/raid-record-format";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { getHomeOngoingChip, getHomeUpcomingChip } from "~/domain/home-portal";
import { raidTypeToParam } from "~/domain/raid";
import { type RaidPortalSeason, raidPortalSeasonState } from "~/domain/raid-portal";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatInstant } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { defenseTypeLocale } from "~/locales/ko";
import { bossImageUrl } from "~/models/assets";
import { formatHomeTimeChip } from "~/routes/_index._components/home-format";

const messages = defineMessages({
  ko: { unknownBoss: "보스 정보 확인 불가", forecast: "예상" },
  en: { unknownBoss: "Unknown boss", forecast: "Est." },
});

type KnownDefense = keyof typeof defenseTypeLocale;

export function isKnownDefense(defenseType: string): defenseType is KnownDefense {
  return defenseType in defenseTypeLocale;
}

// Spelled out so Tailwind sees every class.
export const DEFENSE_FILL_CLASS: Record<string, string> = {
  light: "bg-v2-attr-red",
  heavy: "bg-v2-attr-yellow",
  special: "bg-v2-attr-blue",
  elastic: "bg-v2-attr-purple",
  composite: "bg-v2-attr-green",
  normal: "bg-v2-attr-grey",
};

export function seasonPath(season: Pick<RaidPortalSeason, "raidType" | "seasonIndex">) {
  return `/raids/${raidTypeToParam(season.raidType)}/${season.seasonIndex}`;
}

// The guides list under the season's boss and terrain, and its armor when the season has one.
export function seasonGuidesPath(season: Pick<RaidPortalSeason, "bossUid" | "terrain" | "defenses">) {
  const params = new URLSearchParams({ bossUid: season.bossUid });
  if (season.terrain) params.set("terrain", season.terrain);
  const defenseTypes = [...new Set(season.defenses.map(({ defenseType }) => defenseType))];
  if (defenseTypes.length === 1) params.set("defenseType", defenseTypes[0]);
  return `/timelines?${params.toString()}`;
}

export function seasonName(season: Pick<RaidPortalSeason, "raidType" | "seasonIndex">, language: SiteLanguage) {
  return `${gameTerms[language].raidType[season.raidType]} #${season.seasonIndex}`;
}

export function bossLabel(season: Pick<RaidPortalSeason, "bossName">, language: SiteLanguage) {
  return season.bossName ?? messages[language].unknownBoss;
}

// "12/15", the season's start in the display time zone.
export function formatMonthDay(instant: string, timeZone: string) {
  return formatInstant(instant, { timeZone, format: "M/D" });
}

// The season's time: what is left of a running one, how far an upcoming one is, or a past one's period. A forecast
// season's start is marked 예상, as its date may still move.
export function SeasonTimeChip({ season, now, timeZone }: { season: RaidPortalSeason; now: string; timeZone: string }) {
  const language = useSiteLanguage();
  const state = raidPortalSeasonState(season, now);
  if (state === "ongoing" && season.endAt) {
    const chip = formatHomeTimeChip(getHomeOngoingChip(season.endAt, now, timeZone), language);
    return (
      <span
        className={cn(
          "inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-v2-inset px-2 text-xs font-medium whitespace-nowrap tabular-nums",
          chip.urgent ? "text-v2-warning" : "text-v2-fg",
        )}
      >
        {chip.urgent ? <ClockIcon className="size-3.5" aria-hidden="true" /> : <LiveDot />}
        <span className="sr-only">{chip.srPrefix}</span>
        {chip.text}
      </span>
    );
  }
  if (state === "upcoming") {
    const chip = formatHomeTimeChip(getHomeUpcomingChip(season.startAt, now, timeZone), language);
    return (
      <span className="inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-v2-inset px-2 text-xs font-medium whitespace-nowrap text-v2-fg-secondary tabular-nums">
        <span className="sr-only">{chip.srPrefix}</span>
        {chip.text}
        {season.isForecast ? (
          <span className="font-normal text-v2-fg-tertiary">{messages[language].forecast}</span>
        ) : null}
      </span>
    );
  }
  return (
    <span className="shrink-0 text-xs whitespace-nowrap text-v2-fg-tertiary tabular-nums">
      {formatRaidSeasonPeriod(season.startAt, season.endAt, timeZone)}
    </span>
  );
}

// Terrain, then each armor with its highest difficulty: "실내 ┃특수장갑 루나틱".
export function SeasonMetaLine({
  season,
  withDifficulty = true,
  className,
}: {
  season: Pick<RaidPortalSeason, "terrain" | "defenses">;
  withDifficulty?: boolean;
  className?: string;
}) {
  const terms = gameTerms[useSiteLanguage()];
  const terrain = season.terrain ? (terms.terrain as Record<string, string>)[season.terrain] : null;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-v2-fg-secondary", className)}>
      {terrain ? <span>{terrain}</span> : null}
      {season.defenses.map(({ defenseType, difficulty }) =>
        isKnownDefense(defenseType) ? (
          <span key={`${defenseType}:${difficulty ?? ""}`} className="inline-flex items-center gap-1 whitespace-nowrap">
            <DefenseTypeLabel defenseType={defenseType} />
            {withDifficulty && difficulty ? (
              <span className="text-v2-fg-tertiary">{terms.difficulty[difficulty] ?? difficulty}</span>
            ) : null}
          </span>
        ) : null,
      )}
    </span>
  );
}

// The armors of a season as short colored marks, for headers too narrow for their names. The names are in the header's
// accessible label.
export function DefenseMarks({ defenseTypes, vertical = false }: { defenseTypes: string[]; vertical?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("flex items-center gap-0.5", vertical ? "w-full flex-col" : "h-0.75")}>
      {defenseTypes.map((defenseType) => (
        <span
          key={defenseType}
          className={cn(
            "block rounded-full",
            vertical ? "h-0.75 w-3/4 max-w-2.5" : "h-0.75 w-2",
            DEFENSE_FILL_CLASS[defenseType] ?? "bg-v2-attr-grey",
          )}
        />
      ))}
    </span>
  );
}

// A small crop of the boss image for a column header or a list row. A boss without an image keeps an empty inset frame,
// so the columns stay aligned and no broken image shows.
export function BossThumb({ bossUid, className }: { bossUid: string; className?: string }) {
  const src = bossImageUrl(bossUid);
  const image = useImageFailure(src);
  return (
    <span aria-hidden="true" className={cn("block overflow-hidden rounded-sm bg-v2-inset", className)}>
      {image.failed ? null : (
        <img
          ref={image.ref}
          src={src}
          alt=""
          loading="lazy"
          onError={image.onError}
          className="size-full object-cover object-[50%_30%]"
        />
      )}
    </span>
  );
}

// The fill of each platinum difficulty in the clear bars: the hardest in the accent, the others in steps of the heat
// scale, so the order reads without a legend while the legend still names each one.
export const CLEAR_LEVEL_FILL_CLASS = {
  lunatic: "bg-v2-accent",
  torment: "bg-v2-treasure-heat-4",
  insane: "bg-v2-treasure-heat-2",
} as const;

export function ClearLevelSwatch({ level }: { level: keyof typeof CLEAR_LEVEL_FILL_CLASS }) {
  return (
    <span aria-hidden="true" className={cn("inline-block size-2 shrink-0 rounded-xs", CLEAR_LEVEL_FILL_CLASS[level])} />
  );
}

export function defenseName(defenseType: string, language: SiteLanguage) {
  return isKnownDefense(defenseType) ? gameTerms[language].defenseType[defenseType] : defenseType;
}
