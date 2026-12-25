import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { DefenseTypeLabel, RaidBossBackdrop } from "~/components/v2/features/raid-records/RaidRecordBits";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Select } from "~/components/v2/primitives/Select";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  RAID_PORTAL_DEFENSE_TYPES,
  type RaidPortalRaidType,
  type RaidPortalSeason,
  raidPortalSeasonState,
} from "~/domain/raid-portal";
import { formatInstant } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { bossLabel, SeasonMetaLine, SeasonTimeChip, seasonName, seasonPath } from "./raid-portal-parts";

const messages = defineMessages({
  ko: {
    all: "전체",
    type: "종류",
    boss: "보스",
    allBosses: "보스 전체",
    terrain: "지형",
    allTerrains: "지형 전체",
    defenseType: "방어 타입",
    allDefenses: "방어 전체",
    seasonCount: (count: number) => `${count.toLocaleString("ko-KR")}개 시즌`,
    reset: "필터 초기화",
    empty: "조건에 맞는 시즌이 없어요",
    current: "진행 중·예정",
    year: (year: string) => `${year}년`,
    morePast: (rest: number) => `이전 시즌 더 보기 (${rest.toLocaleString("ko-KR")})`,
    allSeasons: "전체 시즌",
  },
  en: {
    all: "All",
    type: "Type",
    boss: "Boss",
    allBosses: "All Bosses",
    terrain: "Terrain",
    allTerrains: "All Terrains",
    defenseType: "Defense Type",
    allDefenses: "All Defenses",
    seasonCount: (count: number) => (count === 1 ? "1 season" : `${count.toLocaleString("en-US")} seasons`),
    reset: "Reset filters",
    empty: "No seasons match these filters.",
    current: "Ongoing and Upcoming",
    year: (year: string) => year,
    morePast: (rest: number) => `Show more past seasons (${rest.toLocaleString("en-US")})`,
    allSeasons: "All Seasons",
  },
});

const TYPES: RaidPortalRaidType[] = ["total_assault", "elimination"];
const TERRAINS = ["indoor", "outdoor", "street"] as const;

const PHONE_PAGE_SIZE = 12;
const DESKTOP_PAGE_SIZE = 24;
const PHONE_MAX_WIDTH = 640;

// Twelve past seasons on a phone and twenty-four from 640px; the phone count until the first measurement.
function usePageSize() {
  const [pageSize, setPageSize] = useState(PHONE_PAGE_SIZE);
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${PHONE_MAX_WIDTH}px)`);
    const apply = () => setPageSize(query.matches ? DESKTOP_PAGE_SIZE : PHONE_PAGE_SIZE);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return pageSize;
}

type DirectoryFilter = {
  raidType: RaidPortalRaidType | null;
  bossUid: string;
  terrain: string | null;
  defenseType: string | null;
};

const EMPTY_FILTER: DirectoryFilter = { raidType: null, bossUid: "", terrain: null, defenseType: null };

function SeasonTile({ season, now }: { season: RaidPortalSeason; now: string }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const live = raidPortalSeasonState(season, now) === "ongoing";
  return (
    <li className="min-w-0">
      <Link
        to={seasonPath(season)}
        className={cn(
          "relative flex min-h-19 flex-col justify-center gap-0.5 overflow-hidden rounded-lg bg-v2-surface px-3.5 py-2.5 hover:bg-v2-inset v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <RaidBossBackdrop bossUid={season.bossUid} />
        {live ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-v2-live" /> : null}
        <span className="relative flex items-center justify-between gap-2">
          <span className="text-xs whitespace-nowrap text-v2-fg-tertiary tabular-nums">
            {seasonName(season, language)}
          </span>
          <SeasonTimeChip season={season} now={now} timeZone={timeZone} />
        </span>
        <span className="relative flex min-w-0 items-center gap-0.5 text-[0.9375rem] leading-snug font-semibold text-v2-fg">
          <span lang={season.bossNameLanguage} className="truncate">
            {bossLabel(season, language)}
          </span>
          <ChevronRightIcon className="size-3.5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        </span>
        <SeasonMetaLine season={season} className="relative" />
      </Link>
    </li>
  );
}

function TileGroup({
  label,
  total,
  seasons,
  now,
}: {
  label: string;
  total: number;
  seasons: RaidPortalSeason[];
  now: string;
}) {
  return (
    <div>
      <h3 className="mb-1.5 flex items-baseline gap-1.5 text-xs font-semibold text-v2-fg-tertiary">
        {label}
        <span className="font-normal tabular-nums">{total}</span>
      </h3>
      <ul className="grid grid-cols-1 gap-1.5 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3 @min-[87.5rem]:grid-cols-4">
        {seasons.map((season) => (
          <SeasonTile key={season.key} season={season} now={now} />
        ))}
      </ul>
    </div>
  );
}

// Every 총력전 and 대결전 season, the running and upcoming ones first, then the past ones by year.
export default function RaidPortalSeasonDirectory({ seasons, now }: { seasons: RaidPortalSeason[]; now: string }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const terms = gameTerms[language];
  const pageSize = usePageSize();
  const typeOptions: { value: "all" | RaidPortalRaidType; label: string }[] = [
    { value: "all", label: t.all },
    ...TYPES.map((value) => ({ value, label: terms.raidType[value] })),
  ];
  const [filter, setFilter] = useState<DirectoryFilter>(EMPTY_FILTER);
  const [extraPages, setExtraPages] = useState(0);

  const bossOptions = useMemo(() => {
    const bosses = new Map<string, { name: string; count: number }>();
    for (const season of seasons) {
      const entry = bosses.get(season.bossUid) ?? { name: bossLabel(season, language), count: 0 };
      entry.count += 1;
      bosses.set(season.bossUid, entry);
    }
    return [
      { value: "", label: t.allBosses },
      ...[...bosses]
        .sort(([, a], [, b]) => a.name.localeCompare(b.name, language))
        .map(([uid, { name, count }]) => ({ value: uid, label: `${name} (${count})` })),
    ];
  }, [seasons, language, t]);

  const update = (patch: Partial<DirectoryFilter>) => {
    setFilter((current) => ({ ...current, ...patch }));
    setExtraPages(0);
  };

  const filtered = seasons.filter(
    (season) =>
      (!filter.raidType || season.raidType === filter.raidType) &&
      (!filter.bossUid || season.bossUid === filter.bossUid) &&
      (!filter.terrain || season.terrain === filter.terrain) &&
      (!filter.defenseType || season.defenses.some(({ defenseType }) => defenseType === filter.defenseType)),
  );
  const active =
    filter.raidType !== null || filter.bossUid !== "" || filter.terrain !== null || filter.defenseType !== null;
  const current = filtered
    .filter((season) => raidPortalSeasonState(season, now) !== "ended")
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const past = filtered
    .filter((season) => raidPortalSeasonState(season, now) === "ended")
    .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  const limit = pageSize * (extraPages + 1);
  const shownPast = past.slice(0, limit);
  const totalByYear = new Map<string, number>();
  for (const season of past) {
    const year = formatInstant(season.startAt, { timeZone, format: "YYYY" });
    totalByYear.set(year, (totalByYear.get(year) ?? 0) + 1);
  }
  const shownByYear = new Map<string, RaidPortalSeason[]>();
  for (const season of shownPast) {
    const year = formatInstant(season.startAt, { timeZone, format: "YYYY" });
    shownByYear.set(year, [...(shownByYear.get(year) ?? []), season]);
  }
  const rest = past.length - shownPast.length;

  return (
    <section aria-labelledby="raid-portal-directory-title" className="@container">
      <h2 id="raid-portal-directory-title" className="mb-2.5 text-base font-semibold text-v2-fg">
        {t.allSeasons}
      </h2>
      <div className="mb-3 flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <SegmentedControl
          label={t.type}
          options={typeOptions}
          value={filter.raidType ?? "all"}
          onChange={(value) => update({ raidType: value === "all" ? null : value })}
        />
        <Select
          label={t.boss}
          value={filter.bossUid}
          options={bossOptions}
          onChange={(bossUid) => update({ bossUid })}
        />
        <fieldset aria-label={t.terrain} className="m-0 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0">
          <ToggleChip pressed={filter.terrain === null} onPressedChange={() => update({ terrain: null })}>
            {t.allTerrains}
          </ToggleChip>
          {TERRAINS.map((terrain) => (
            <ToggleChip
              key={terrain}
              pressed={filter.terrain === terrain}
              onPressedChange={(pressed) => update({ terrain: pressed ? terrain : null })}
            >
              {terms.terrain[terrain]}
            </ToggleChip>
          ))}
        </fieldset>
        <fieldset aria-label={t.defenseType} className="m-0 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0">
          <ToggleChip pressed={filter.defenseType === null} onPressedChange={() => update({ defenseType: null })}>
            {t.allDefenses}
          </ToggleChip>
          {RAID_PORTAL_DEFENSE_TYPES.map((defenseType) => (
            <ToggleChip
              key={defenseType}
              pressed={filter.defenseType === defenseType}
              onPressedChange={(pressed) => update({ defenseType: pressed ? defenseType : null })}
            >
              <DefenseTypeLabel defenseType={defenseType} />
            </ToggleChip>
          ))}
        </fieldset>
      </div>

      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-v2-fg-tertiary">
        <span className="tabular-nums" aria-live="polite">
          {t.seasonCount(filtered.length)}
        </span>
        {active ? (
          <button
            type="button"
            onClick={() => update(EMPTY_FILTER)}
            className={v2ButtonClassName({ variant: "link", size: "sm", className: "min-h-0" })}
          >
            {t.reset}
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg bg-v2-surface px-3 py-6 text-center text-[0.8125rem] text-v2-fg-tertiary">{t.empty}</p>
      ) : (
        <div className="grid gap-4">
          {current.length > 0 ? (
            <TileGroup label={t.current} total={current.length} seasons={current} now={now} />
          ) : null}
          {[...shownByYear].map(([year, items]) => (
            <TileGroup
              key={year}
              label={t.year(year)}
              total={totalByYear.get(year) ?? items.length}
              seasons={items}
              now={now}
            />
          ))}
        </div>
      )}

      {rest > 0 ? (
        <button
          type="button"
          onClick={() => setExtraPages((value) => value + 1)}
          className={v2ButtonClassName({
            variant: "secondary",
            className: "mt-2 w-full text-v2-fg-secondary tabular-nums",
          })}
        >
          {t.morePast(rest)}
        </button>
      ) : null}
    </section>
  );
}
