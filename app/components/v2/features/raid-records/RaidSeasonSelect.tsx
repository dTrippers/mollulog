import { ArrowUpRightIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import hangul from "hangul-js";
import { useMemo, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { RaidRecordSeasonView } from "~/views/raid-records";
import { v2FocusRing } from "../../layout/styles";
import { Popover } from "../../primitives/Popover";
import { SearchInput } from "../../primitives/SearchInput";
import { RaidBossBackdrop, RaidSeasonMeta, RaidSeasonTitle } from "./RaidRecordBits";

export type RaidSeasonSelectOption = RaidRecordSeasonView & { recordUid: string | null };

const MAX_LISTED_SEASONS = 60;

const messages = defineMessages({
  ko: {
    change: (season: number, boss: string) => `시즌 #${season} ${boss}, 바꾸기`,
    changeWithoutBoss: (season: number) => `시즌 #${season}, 바꾸기`,
    choose: "시즌 선택",
    find: "시즌 찾기",
    findPlaceholder: "시즌 번호·보스 이름으로 찾기",
    recorded: "기록 있음",
    noResults: "검색 결과가 없어요",
  },
  en: {
    change: (season: number, boss: string) => `Season #${season} ${boss}, change`,
    changeWithoutBoss: (season: number) => `Season #${season}, change`,
    choose: "Choose a season",
    find: "Find a season",
    findPlaceholder: "Season number or boss name",
    recorded: "Recorded",
    noResults: "No results.",
  },
});

// Korean names match as they are typed, letter by letter. English names match without regard to case, and by the
// Japanese and Korean names too.
export function matchesRaidBossName(boss: RaidSeasonSelectOption["boss"], query: string): boolean {
  const names = [boss.name, ...(boss.searchNames ?? [])].filter((name): name is string => Boolean(name));
  if (names.some((name) => hangul.search(name, query) >= 0)) return true;
  // Other names beside the shown one mean the page is English.
  return boss.searchNames !== undefined && (boss.name?.toLowerCase().includes(query.toLowerCase()) ?? false);
}

// The season of a new record: started seasons of the server and raid type, newest first, searchable by number or boss.
// A season that already has a record carries "기록 있음", and choosing it opens that record instead.
export function RaidSeasonSelect({
  options,
  value,
  timeZone,
  invalid = false,
  describedBy,
  onChange,
  onOpenRecord,
}: {
  options: readonly RaidSeasonSelectOption[];
  value: RaidSeasonSelectOption | null;
  timeZone: string;
  invalid?: boolean;
  describedBy?: string;
  onChange: (option: RaidSeasonSelectOption) => void;
  onOpenRecord: (recordUid: string) => void;
}) {
  const text = messages[useSiteLanguage()];
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const trimmed = query.trim().replace(/^#/, "");
    if (!trimmed) return options;
    return options.filter(
      (option) => String(option.seasonIndex) === trimmed || matchesRaidBossName(option.boss, trimmed),
    );
  }, [options, query]);
  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-label={
          !value
            ? text.choose
            : value.boss.name
              ? text.change(value.seasonIndex, value.boss.name)
              : text.changeWithoutBoss(value.seasonIndex)
        }
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "relative flex min-h-11 w-full max-w-[28.75rem] cursor-pointer items-center gap-2 overflow-hidden rounded-md border border-v2-control-border bg-v2-surface py-1.5 pr-2 pl-3 text-left hover:border-v2-control-border-strong v2-interaction-transition",
          invalid && "border-v2-danger bg-v2-danger-subtle",
          v2FocusRing,
        )}
      >
        {value ? (
          <>
            {invalid ? null : <RaidBossBackdrop bossUid={value.boss.uid} />}
            <span className="relative flex min-w-0 flex-1 flex-col">
              <RaidSeasonTitle
                server={value.server}
                seasonIndex={value.seasonIndex}
                counterpartSeasonIndex={value.counterpartSeasonIndex}
                bossName={value.boss.name}
                bossNameLang={value.boss.nameLanguage}
                ongoing={value.ongoing}
                className="text-sm font-semibold text-v2-fg"
              />
              <RaidSeasonMeta
                terrain={value.terrain}
                defenseTypes={value.displayDefenseTypes}
                startAt={value.startAt}
                endAt={value.endAt}
                timeZone={timeZone}
                className="text-v2-fg-tertiary"
              />
            </span>
          </>
        ) : (
          <span className="flex-1 text-sm text-v2-fg-tertiary">{text.choose}</span>
        )}
        <ChevronDownIcon className="relative size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        label={text.choose}
        onClose={close}
        returnFocusRef={triggerRef}
        anchorRef={triggerRef}
        className="w-[min(28.75rem,calc(100vw-2rem))] p-2"
      >
        <SearchInput aria-label={text.find} placeholder={text.findPlaceholder} value={query} onChange={setQuery} />
        <div className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto">
          {matches.length > 0 ? (
            matches.slice(0, MAX_LISTED_SEASONS).map((option) => {
              const selected = value?.seasonIndex === option.seasonIndex;
              return (
                <button
                  key={option.seasonIndex}
                  type="button"
                  aria-current={selected || undefined}
                  onClick={() => {
                    close();
                    triggerRef.current?.focus();
                    if (option.recordUid) onOpenRecord(option.recordUid);
                    else onChange(option);
                  }}
                  className={cn(
                    "group relative flex w-full shrink-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-md px-3 py-2.5 text-left",
                    v2FocusRing,
                  )}
                >
                  <RaidBossBackdrop bossUid={option.boss.uid} />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-0 group-hover:bg-v2-hover v2-interaction-transition",
                      selected &&
                        "bg-v2-hover before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-v2-accent",
                    )}
                  />
                  <span className="relative flex min-w-0 flex-1 flex-col">
                    <RaidSeasonTitle
                      server={option.server}
                      seasonIndex={option.seasonIndex}
                      counterpartSeasonIndex={option.counterpartSeasonIndex}
                      bossName={option.boss.name}
                      bossNameLang={option.boss.nameLanguage}
                      ongoing={option.ongoing}
                      className="text-sm font-semibold text-v2-fg"
                    />
                    <RaidSeasonMeta
                      terrain={option.terrain}
                      defenseTypes={option.displayDefenseTypes}
                      startAt={option.startAt}
                      endAt={option.endAt}
                      timeZone={timeZone}
                      className="text-v2-fg-tertiary"
                    />
                  </span>
                  {option.recordUid ? (
                    <>
                      <span className="relative inline-flex min-h-5 shrink-0 items-center rounded bg-v2-inset px-1.5 text-xs font-medium text-v2-fg-secondary">
                        {text.recorded}
                      </span>
                      <ArrowUpRightIcon className="relative size-3.5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
                    </>
                  ) : null}
                </button>
              );
            })
          ) : (
            <p className="px-3 py-6 text-center text-sm text-v2-fg-secondary">{text.noResults}</p>
          )}
        </div>
      </Popover>
    </>
  );
}
