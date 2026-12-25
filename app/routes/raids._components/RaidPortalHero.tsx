import { ChartBarIcon, ChevronRightIcon, PlayIcon, QueueListIcon, UserGroupIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { DefenseTypeLabel, RaidBossBackdrop } from "~/components/v2/features/raid-records/RaidRecordBits";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { gameTerms } from "~/locales";
import {
  formatClearShare,
  PLATINUM_CLEAR_LEVELS,
  platinumClearShares,
  type RaidPortalBattle,
  type RaidPortalSeason,
  raidPortalSeasonState,
} from "~/domain/raid-portal";
import { cn } from "~/lib/utils";
import type { RaidPortalStudent, RaidPortalVideos } from "~/views/raid-portal";
import RaidPortalVideoCard from "./RaidPortalVideoCard";
import {
  bossLabel,
  CLEAR_LEVEL_FILL_CLASS,
  ClearLevelSwatch,
  isKnownDefense,
  SeasonMetaLine,
  SeasonTimeChip,
  seasonGuidesPath,
  seasonName,
  seasonPath,
} from "./raid-portal-parts";

const messages = defineMessages({
  ko: {
    clearTitle: "플래티넘 클리어 난이도",
    currentSeason: "진행 중인 시즌",
    nextSeason: "다음 시즌",
    seasonPages: "시즌 페이지",
    stats: "통계",
    teams: "편성",
    videos: "영상",
    guides: "공략",
    strategyVideos: "공략 영상",
    viewAll: "전체 보기",
    videosFailed: "공략 영상을 불러오지 못했어요",
    noVideos: "편성 정보가 있는 공략 영상이 없어요",
  },
  en: {
    clearTitle: "Platinum Clear Difficulty",
    currentSeason: "Current Season",
    nextSeason: "Next Season",
    seasonPages: "Season pages",
    stats: "Stats",
    teams: "Teams",
    videos: "Videos",
    guides: "Strategies",
    strategyVideos: "Strategy Videos",
    viewAll: "View all",
    videosFailed: "Couldn't load strategy videos.",
    noVideos: "No strategy videos with team details yet.",
  },
});

// Each armor's platinum clears split by difficulty, hardest first.
function HeroClearBars({ season, battles }: { season: RaidPortalSeason; battles: RaidPortalBattle[] }) {
  const language = useSiteLanguage();
  const rows = season.defenses.flatMap(({ defenseType }) => {
    const battle = battles.find((item) => item.defenseType === defenseType);
    const shares = battle ? platinumClearShares([battle]) : null;
    return shares && isKnownDefense(defenseType) ? [{ defenseType, shares: shares.shares }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <div className="grid max-w-md gap-1.5">
      <p className="text-xs text-v2-fg-tertiary">{messages[language].clearTitle}</p>
      {rows.map(({ defenseType, shares }) => (
        <div key={defenseType} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-2 text-xs">
          {isKnownDefense(defenseType) ? (
            <DefenseTypeLabel defenseType={defenseType} className="text-v2-fg-secondary" />
          ) : null}
          <div>
            <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-v2-inset">
              {[...PLATINUM_CLEAR_LEVELS]
                .reverse()
                .map((level) =>
                  shares[level] > 0 ? (
                    <span
                      key={level}
                      className={cn("block h-full", CLEAR_LEVEL_FILL_CLASS[level])}
                      style={{ width: `${shares[level] * 100}%` }}
                    />
                  ) : null,
                )}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[0.6875rem] text-v2-fg-tertiary">
              {PLATINUM_CLEAR_LEVELS.filter((level) => shares[level] > 0).map((level) => (
                <span key={level} className="inline-flex items-center gap-1">
                  <ClearLevelSwatch level={level} />
                  {gameTerms[language].difficulty[level]}
                  <span className="tabular-nums">{formatClearShare(shares[level])}</span>
                </span>
              ))}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

const QUICK_LINK_ICON_CLASS = "size-4";

function HeroCard({ season, battles, now }: { season: RaidPortalSeason; battles: RaidPortalBattle[]; now: string }) {
  const timeZone = useDisplayTimeZone();
  const language = useSiteLanguage();
  const t = messages[language];
  const live = raidPortalSeasonState(season, now) === "ongoing";
  const path = seasonPath(season);
  return (
    <div className="relative flex min-h-50 min-w-0 flex-col gap-3 overflow-hidden rounded-lg bg-v2-surface p-4 @min-[48rem]:p-5">
      <RaidBossBackdrop bossUid={season.bossUid} className="w-[70%] opacity-70" />
      <div className="relative flex items-center justify-between gap-2">
        <span className="text-xs text-v2-fg-tertiary">{live ? t.currentSeason : t.nextSeason}</span>
        <SeasonTimeChip season={season} now={now} timeZone={timeZone} />
      </div>
      <div className="relative">
        <h3 className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[1.375rem] leading-tight font-bold text-v2-fg">
          <span lang={season.bossNameLanguage}>{bossLabel(season, language)}</span>
          <span className="text-sm font-medium text-v2-fg-secondary tabular-nums">{seasonName(season, language)}</span>
        </h3>
        <SeasonMetaLine season={season} className="mt-1.5" />
      </div>
      <div className="relative">
        <HeroClearBars season={season} battles={battles} />
      </div>
      <nav aria-label={t.seasonPages} className="relative mt-auto flex flex-wrap gap-1.5">
        <Link to={path} className={v2ButtonClassName({ variant: "primary" })}>
          <ChartBarIcon className={QUICK_LINK_ICON_CLASS} aria-hidden="true" />
          {t.stats}
        </Link>
        <Link to={`${path}/ranks`} className={v2ButtonClassName({ variant: "secondary" })}>
          <UserGroupIcon className={QUICK_LINK_ICON_CLASS} aria-hidden="true" />
          {t.teams}
        </Link>
        <Link to={`${path}/videos`} className={v2ButtonClassName({ variant: "secondary" })}>
          <PlayIcon className={QUICK_LINK_ICON_CLASS} aria-hidden="true" />
          {t.videos}
        </Link>
        <Link to={seasonGuidesPath(season)} className={v2ButtonClassName({ variant: "secondary" })}>
          <QueueListIcon className={QUICK_LINK_ICON_CLASS} aria-hidden="true" />
          {t.guides}
        </Link>
      </nav>
    </div>
  );
}

function HeroVideos({
  season,
  videos,
  students,
}: {
  season: RaidPortalSeason;
  videos: RaidPortalVideos;
  students: Record<string, RaidPortalStudent>;
}) {
  const t = messages[useSiteLanguage()];
  const hasVideos = videos.videos.length > 0;
  return (
    <div className="min-w-0 rounded-lg bg-v2-surface px-4 pt-3.5 pb-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-v2-fg">{t.strategyVideos}</h3>
        {hasVideos ? (
          <Link
            to={`${seasonPath(season)}/videos`}
            className={v2ButtonClassName({ variant: "link", size: "sm", className: "min-h-0 gap-0.5" })}
          >
            {t.viewAll}
            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {hasVideos ? (
        <ul className="relative grid snap-x snap-mandatory auto-cols-[78%] grid-flow-col gap-2.5 overflow-x-auto pb-1 @min-[40rem]:auto-cols-[44%] @min-[68rem]:grid-flow-row @min-[68rem]:grid-cols-4 @min-[68rem]:overflow-visible">
          {videos.videos.map((video) => (
            <li key={video.youtubeId} className="min-w-0 snap-start">
              <RaidPortalVideoCard video={video} students={students} raidType={season.raidType} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-v2-fg-tertiary">
          {videos.status === "error" ? t.videosFailed : t.noVideos}
        </p>
      )}
    </div>
  );
}

// The season the page leads with, beside its recent videos with parties.
export default function RaidPortalHero({
  season,
  battles,
  videos,
  students,
  now,
}: {
  season: RaidPortalSeason;
  battles: RaidPortalBattle[];
  videos: RaidPortalVideos;
  students: Record<string, RaidPortalStudent>;
  now: string;
}) {
  const t = messages[useSiteLanguage()];
  const hasVideos = videos.videos.length > 0;
  const live = raidPortalSeasonState(season, now) === "ongoing";
  return (
    <section aria-label={live ? t.currentSeason : t.nextSeason} className="@container">
      <div
        className={cn("grid grid-cols-1 gap-3", hasVideos && "@min-[68rem]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}
      >
        <HeroCard season={season} battles={battles} now={now} />
        <HeroVideos season={season} videos={videos} students={students} />
      </div>
    </section>
  );
}
