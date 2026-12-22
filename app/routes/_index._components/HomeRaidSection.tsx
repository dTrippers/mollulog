import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { ShieldCheckIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { RaidSummary } from "~/components/v2/features/futures/FutureTimeline";
import { RaidBossBackdrop } from "~/components/v2/features/raid-records/RaidRecordBits";
import { TrailingIconText } from "~/components/v2/primitives/TrailingIconText";
import { getHomeOngoingChip, getHomeUpcomingChip, type HomeTimeChip as HomeTimeChipValue } from "~/domain/home-portal";
import { raidTypeToParam } from "~/domain/raid";
import type { UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { raidTypeLocale } from "~/locales/ko";
import type { HomeRaidSlot, HomeRaidSlots, HomeSourceResult } from "~/views/home";
import type { TimelineRaidContent } from "~/views/raid-content";
import {
  HomeFailure,
  HomeSection,
  HomeTile,
  HomeTileEmpty,
  HomeTileLabelRow,
  homeCompactTileName,
} from "./HomePrimitives";

function raidChip(content: TimelineRaidContent, now: UtcIsoString, timeZone: string): HomeTimeChipValue {
  if (content.endAt && new Date(content.startAt) <= new Date(now)) {
    return getHomeOngoingChip(content.endAt, now, timeZone);
  }
  return getHomeUpcomingChip(content.startAt, now, timeZone);
}

// The boss image is the tile's background, as on the raid record pages: it fills the right side and fades toward the text.
// A boss without an image yet goes without a background.
function RaidTile({ content, now, timeZone }: { content: TimelineRaidContent; now: UtcIsoString; timeZone: string }) {
  const schedule = content.raidSchedule;
  if (!schedule) {
    return null;
  }
  const seasonLabel = `${raidTypeLocale[schedule.raidType as keyof typeof raidTypeLocale]} #${schedule.seasonIndex}`;
  return (
    <Link
      to={`/raids/${raidTypeToParam(schedule.raidType)}/${schedule.seasonIndex}`}
      className="relative flex min-w-0 flex-1 overflow-hidden rounded-lg bg-v2-surface hover:bg-v2-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <RaidBossBackdrop bossUid={schedule.raidBoss.uid} />
      <div className="relative flex min-h-24 min-w-0 flex-1 flex-col justify-center gap-1 px-3.5 py-3 md:p-4">
        <HomeTileLabelRow label={seasonLabel} chip={raidChip(content, now, timeZone)} />
        {/* A boss BAQL has no name for in any language shows no name line. */}
        {schedule.raidBoss.name === null ? null : (
          <p className={cn("text-base leading-6 font-semibold break-keep text-v2-fg", homeCompactTileName)}>
            <TrailingIconText text={schedule.raidBoss.name}>
              <ChevronRightIcon
                aria-hidden="true"
                className="ml-0.5 inline-block size-4 align-middle text-v2-fg-tertiary"
              />
            </TrailingIconText>
          </p>
        )}
        <RaidSummary raid={schedule} />
      </div>
    </Link>
  );
}

const slotIcon = <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />;

function RaidSlotColumn({
  label,
  slot,
  now,
  timeZone,
  onRetry,
}: {
  label: string;
  slot: HomeRaidSlot | null;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  if (slot === null) {
    return (
      <HomeTile
        className="flex-1"
        label={label}
        icon={slotIcon}
        status={<HomeFailure className="mt-1" message="일정을 불러오지 못했어요" onRetry={onRetry} />}
      />
    );
  }
  if (slot.ongoing.length > 0) {
    return (
      <>
        {slot.ongoing.map((content) => (
          <RaidTile key={content.uid} content={content} now={now} timeZone={timeZone} />
        ))}
      </>
    );
  }
  if (slot.upcoming) {
    return <RaidTile content={slot.upcoming} now={now} timeZone={timeZone} />;
  }
  return (
    <HomeTile
      className="flex-1"
      label={label}
      icon={slotIcon}
      status={
        <>
          <HomeTileEmpty>예정된 시즌이 없어요</HomeTileEmpty>
          <Link
            to="/futures"
            className="mt-0.5 inline-flex w-fit items-center gap-0.5 text-xs text-v2-fg-secondary hover:text-v2-fg v2-interaction-transition"
          >
            미래시에서 보기
            <ChevronRightIcon aria-hidden="true" className="size-3.5 shrink-0" />
          </Link>
        </>
      }
    />
  );
}

export function HomeRaidSection({
  raids,
  now,
  timeZone,
  onRetry,
}: {
  raids: HomeSourceResult<HomeRaidSlots>;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const total = raids.status === "success" ? raids.data.total : null;
  const unlimit = raids.status === "success" ? raids.data.unlimit : null;
  return (
    <HomeSection id="home-raids" title="레이드">
      <div className="grid gap-2 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <RaidSlotColumn label="총력전·대결전" slot={total} now={now} timeZone={timeZone} onRetry={onRetry} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <RaidSlotColumn label="제약해제결전" slot={unlimit} now={now} timeZone={timeZone} onRetry={onRetry} />
        </div>
      </div>
    </HomeSection>
  );
}
