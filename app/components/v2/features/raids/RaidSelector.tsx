import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { raidTypeToParam } from "~/domain/raid";
import type { Defense } from "~/graphql/graphql";
import { compareInstantDesc, formatInstant, nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { difficultyLocale, raidTypeLocale, terrainLocale } from "~/locales/ko";
import type { RaidType, Terrain } from "~/models/content.d";
import { v2FocusRing } from "../../layout/styles";
import { Popover } from "../../primitives/Popover";
import { SegmentedControl } from "../../primitives/SegmentedControl";
import { DefenseTypeLabel, RaidBossBackdrop } from "../raid-records/RaidRecordBits";

export type SelectableRaid = {
  uid: string;
  raidType: string;
  raidBoss: { uid: string; name: string | null };
  seasonIndex: number;
  startAt: UtcIsoString | Date | null;
  endAt: UtcIsoString | Date | null;
  terrain: Terrain;
  jpSchedule: { uid: string; seasonIndex: number } | null;
  defenseTypes: { defenseType: Defense; difficulty: string | null }[];
  defenseTypeSets?: { difficulty: string | null; defenseTypes: Defense[] }[];
};

type SelectorRaidType = "total_assault" | "elimination";

const RAID_TYPE_OPTIONS = [
  { value: "total_assault", label: "총력전" },
  { value: "elimination", label: "대결전" },
] as const;

function displayDefenseTypeSets(raid: SelectableRaid) {
  if (raid.defenseTypeSets && raid.defenseTypeSets.length > 0) {
    return raid.defenseTypeSets.map(({ difficulty, defenseTypes }) => ({ difficulty, defenseTypes }));
  }
  return raid.defenseTypes.map(({ defenseType, difficulty }) => ({ difficulty, defenseTypes: [defenseType] }));
}

// One season as the selector and its list show it: type and number with the terrain, the boss, the period, and each
// defense type with its difficulty.
export function RaidListItem({ raid, timeZone }: { raid: SelectableRaid; timeZone: string }) {
  const sets = displayDefenseTypeSets(raid);
  return (
    <span className="relative flex min-w-0 flex-1 items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-v2-fg-tertiary">
          {`${raidTypeLocale[raid.raidType as RaidType] ?? raid.raidType} #${raid.seasonIndex} · ${terrainLocale[raid.terrain]}`}
        </span>
        <span className="truncate text-sm font-semibold text-v2-fg">{raid.raidBoss.name}</span>
        <span className="text-xs whitespace-nowrap text-v2-fg-tertiary tabular-nums">
          {raid.startAt ? formatInstant(raid.startAt, { timeZone, format: "YYYY/MM/DD" }) : "-"}
          {" ~ "}
          {raid.endAt ? formatInstant(raid.endAt, { timeZone, format: "MM/DD" }) : "-"}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {sets.map(({ difficulty, defenseTypes }) => (
          <span
            key={`${difficulty ?? "none"}-${defenseTypes.join("-")}`}
            className="flex items-center gap-1.5 text-xs text-v2-fg-secondary"
          >
            {difficulty ? (
              <span className="text-v2-fg-tertiary">{difficultyLocale[difficulty] ?? difficulty}</span>
            ) : null}
            {defenseTypes.map((defenseType) => (
              <DefenseTypeLabel key={defenseType} defenseType={defenseType} />
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

// The season picker at the top of the season screens: the season on the boss's backdrop, and a popover listing the
// 총력전 or 대결전 seasons held in Japan, newest first.
export function RaidSelector({
  raids,
  currentRaid,
  belowSelector,
}: {
  raids: SelectableRaid[];
  currentRaid: SelectableRaid;
  belowSelector?: ReactNode;
}) {
  const timeZone = useDisplayTimeZone();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [raidType, setRaidType] = useState<SelectorRaidType>(
    currentRaid.raidType === "elimination" ? "elimination" : "total_assault",
  );

  const selectableRaids = useMemo(() => {
    const fallbackNow = nowUtcIso();
    return raids
      .filter(
        (raid) =>
          raid.startAt != null &&
          raid.raidType === raidType &&
          (raid.jpSchedule !== null ||
            (raid.raidType === currentRaid.raidType && raid.seasonIndex === currentRaid.seasonIndex)),
      )
      .sort((a, b) => compareInstantDesc(a.startAt ?? fallbackNow, b.startAt ?? fallbackNow));
  }, [currentRaid, raids, raidType]);

  return (
    <div className="flex flex-col gap-1.5">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${[raidTypeLocale[currentRaid.raidType as RaidType], `#${currentRaid.seasonIndex}`, currentRaid.raidBoss.name].filter(Boolean).join(" ")}, 시즌 바꾸기`}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "relative flex w-full cursor-pointer items-center gap-2 overflow-hidden rounded-lg bg-v2-surface py-3 pr-3 pl-4 text-left hover:bg-v2-hover v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <RaidBossBackdrop bossUid={currentRaid.raidBoss.uid} />
        <RaidListItem raid={currentRaid} timeZone={timeZone} />
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            "relative size-4 shrink-0 text-v2-fg-tertiary motion-safe:transition-transform duration-v2-base ease-v2-standard",
            open && "rotate-180",
          )}
        />
      </button>
      {belowSelector}
      <Popover
        open={open}
        label="시즌 선택"
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        anchorRef={triggerRef}
        className="w-[min(24rem,calc(100vw-2rem))] p-2"
      >
        <SegmentedControl label="콘텐츠 종류" options={RAID_TYPE_OPTIONS} value={raidType} onChange={setRaidType} />
        <div className="mt-2 flex max-h-96 flex-col gap-1 overflow-y-auto">
          {selectableRaids.map((raid) => {
            const current = raid.raidType === currentRaid.raidType && raid.seasonIndex === currentRaid.seasonIndex;
            return (
              <Link
                key={raid.uid}
                to={`/raids/${raidTypeToParam(raid.raidType)}/${raid.seasonIndex}`}
                aria-current={current ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "group relative flex w-full shrink-0 items-center overflow-hidden rounded-md px-3 py-2.5",
                  v2FocusRing,
                )}
              >
                <RaidBossBackdrop bossUid={raid.raidBoss.uid} />
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-0 group-hover:bg-v2-hover v2-interaction-transition",
                    current && "bg-v2-hover",
                  )}
                />
                <RaidListItem raid={raid} timeZone={timeZone} />
              </Link>
            );
          })}
        </div>
      </Popover>
    </div>
  );
}
