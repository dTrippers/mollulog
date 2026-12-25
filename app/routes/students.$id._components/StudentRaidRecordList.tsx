import { PhotoIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { raidSeasonPagePath } from "~/domain/raid";
import type { Defense } from "~/graphql/graphql";
import { formatInstantPeriod, type UtcIsoString } from "~/lib/date-time";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { bossImageUrl } from "~/models/assets";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import type { RaidType, TacticRole, Terrain } from "~/models/content.d";
import { getMaxTierAt } from "~/models/student-tier";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { SortControl } from "~/components/v2/primitives/SortControl";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { cn } from "~/lib/utils";
import { formatUsagePercent } from "./formatUsagePercent";
import { formatTierKey, TIER_COLORS } from "./raidTierVisual";

export type StudentRaidRecord = {
  slotsCount: number;
  slotsByTier: { tier: number; count: number }[];
  assistsCount: number;
  assistsByTier: { tier: number; count: number }[];
  formUsage: { studentUid: string; partyCount: number; ratio: number }[];
  raid: {
    raidType: RaidType;
    seasonIndex: number;
    name: string | null;
    /** Set when the boss name is not in the language of the page. */
    nameLang?: GameTextLanguage;
    boss: string;
    startAt: UtcIsoString;
    endAt: UtcIsoString;
    terrain: Terrain;
    defenseType: Defense;
    difficulty: string | null;
  };
};

type RecordMode = "all" | "own" | "assist";
export type StudentFormLabel = { uid: string; name: string; tacticRole: TacticRole };

const messages = defineMessages({
  ko: {
    title: "총력전/대결전 상세 기록",
    empty: "100회를 초과해 편성된 총력전/대결전 정보가 없어요",
    collapse: "접기",
    showMore: "더 보기",
    form: "폼",
    formNumber: (number: number) => `폼 ${number}`,
    currentForm: " 현재 폼",
    mode: "집계 대상",
    all: "전체",
    own: "모집",
    assist: "조력",
    weapon: (level: number) => `고유 ${level}`,
    people: (count: string) => `${count}명`,
  },
  en: {
    title: "Total Assault and Grand Assault Records",
    empty: "No Total Assault or Grand Assault seasons with more than 100 entries.",
    collapse: "Show less",
    showMore: "Show more",
    form: "Form",
    formNumber: (number: number) => `Form ${number}`,
    currentForm: ", current form",
    mode: "Entries counted",
    all: "All",
    own: "Own",
    assist: "Assist",
    weapon: (level: number) => `Exclusive Weapon ${level}`,
    people: (count: string) => count,
  },
});

export function buildFormUsageItems({
  forms,
  usage,
  currentStudentUid,
  language = "ko",
}: {
  forms: StudentFormLabel[];
  usage: StudentRaidRecord["formUsage"];
  currentStudentUid: string;
  language?: SiteLanguage;
}) {
  if (forms.length < 2) return [];

  const sameName = forms.every(({ name }) => name === forms[0]?.name);
  const roleOf = (form: StudentFormLabel) => gameTerms[language].tacticRole[form.tacticRole];
  // Forms with the same name and role are numbered as the form switch numbers them.
  const labelOf = (form: StudentFormLabel, index: number) => {
    if (!sameName) return form.name;
    return new Set(forms.map(roleOf)).size === forms.length ? roleOf(form) : messages[language].formNumber(index + 1);
  };
  const usageByStudentUid = new Map(usage.map((item) => [item.studentUid, item]));
  const usedForms = forms.flatMap((form, index) => {
    const formUsage = usageByStudentUid.get(form.uid);
    return formUsage && formUsage.partyCount > 0
      ? [{
          studentUid: form.uid,
          label: labelOf(form, index),
          ratio: formUsage.ratio,
          current: form.uid === currentStudentUid,
        }]
      : [];
  });
  return usedForms.map((form) => ({
    ...form,
    percent:
      usedForms.some((otherForm) => otherForm.studentUid !== form.studentUid && otherForm.ratio > 0) &&
      Math.round(form.ratio * 1000) >= 1000
        ? ">99.9%"
        : formatUsagePercent(form.ratio, language),
  }));
}

export function formatRaidRecordDateRange(startAt: UtcIsoString, endAt: UtcIsoString, timeZone: string): string {
  return formatInstantPeriod(startAt, endAt, timeZone);
}

export function StudentRaidRecordList({
  records,
  showMore,
  sortDirection,
  onSortDirectionChange,
  onShowMoreChange,
  forms,
  currentStudentUid,
}: {
  records: StudentRaidRecord[];
  showMore: boolean;
  sortDirection: "recent" | "old";
  onSortDirectionChange: (direction: "recent" | "old") => void;
  onShowMoreChange: (showMore: boolean) => void;
  forms: StudentFormLabel[];
  currentStudentUid: string;
}) {
  const t = messages[useSiteLanguage()];
  const timeZone = useDisplayTimeZone();
  const visible = showMore ? records : records.slice(0, 5);
  // A raid type without season pages, such as allied, shows its name without a link.
  const detailHref = (record: StudentRaidRecord) => {
    const path = raidSeasonPagePath(record.raid);
    if (!path) return null;
    return record.raid.raidType === "elimination" ? `${path}?${new URLSearchParams({ defenseType: record.raid.defenseType })}` : path;
  };

  return (
    <section className="mt-6" aria-labelledby="student-raid-records-title">
      <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
        <h2 id="student-raid-records-title" className="text-base leading-[1.4] font-semibold text-v2-fg">{t.title}</h2>
        <SortControl mode="direction" direction={sortDirection} onDirectionChange={onSortDirectionChange} />
      </div>
      {records.length === 0 ? (
        <p className="rounded-lg bg-v2-surface p-v2-block-p text-sm leading-[1.43] text-v2-fg-secondary">{t.empty}</p>
      ) : (
        <div className="grid gap-2 md:grid-cols-2 md:gap-3">
          {visible.map((record) => (
            <RaidRecordCard key={`${record.raid.raidType}-${record.raid.seasonIndex}-${record.raid.defenseType}`} record={record} timeZone={timeZone} detailHref={detailHref(record)} forms={forms} currentStudentUid={currentStudentUid} />
          ))}
        </div>
      )}
      {records.length > 5 ? (
        <button type="button" className="mt-2 inline-flex min-h-7 items-center rounded-md px-2 text-xs leading-[1.43] text-v2-fg-secondary hover:bg-v2-hover v2-interaction-transition" onClick={() => onShowMoreChange(!showMore)}>
          {showMore ? t.collapse : t.showMore}
        </button>
      ) : null}
    </section>
  );
}

function RaidRecordCard({ record, timeZone, detailHref, forms, currentStudentUid }: { record: StudentRaidRecord; timeZone: string; detailHref: string | null; forms: StudentFormLabel[]; currentStudentUid: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const terms = gameTerms[language];
  const [mode, setMode] = useState<RecordMode>("all");
  const { raid } = record;
  const recordEyebrow = [terms.raidType[raid.raidType], raid.difficulty ? terms.difficulty[raid.difficulty] : null].filter(Boolean).join(" · ");
  const recordMetadata = [
    formatRaidRecordDateRange(raid.startAt, raid.endAt, timeZone),
    terms.terrain[raid.terrain],
    terms.defenseType[raid.defenseType],
  ].join(" · ");
  const totalCount = record.slotsCount + record.assistsCount;
  const tierCounts = new Map<number, number>();
  const selectedRows = mode === "assist" ? record.assistsByTier : mode === "own" ? record.slotsByTier : [...record.slotsByTier, ...record.assistsByTier];
  for (const { tier, count } of selectedRows) tierCounts.set(tier, (tierCounts.get(tier) ?? 0) + count);
  const maxTier = Math.max(3, getMaxTierAt(raid.startAt), ...tierCounts.keys());
  const counts = {
    all: totalCount,
    own: record.slotsCount,
    assist: record.assistsCount,
  };
  const href = detailHref && detailHref + (raid.raidType === "elimination" && !detailHref.includes("?") ? `?${new URLSearchParams({ defenseType: raid.defenseType })}` : "");
  const maxCount = Math.max(...tierCounts.values(), 1);
  const formUsageItems = buildFormUsageItems({ forms, usage: record.formUsage, currentStudentUid, language });

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p">
      <div className="flex min-w-0 items-center gap-3">
        <RaidBossThumb boss={raid.boss} />
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-[1.43] text-v2-fg-secondary">{recordEyebrow}</p>
          {href ? (
            <Link to={href} lang={raid.nameLang} {...getV2LinkTransitionProps("crossfade")} className="block truncate text-base leading-[1.4] font-semibold text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition">
              {raid.name}
            </Link>
          ) : (
            <p lang={raid.nameLang} className="truncate text-base leading-[1.4] font-semibold text-v2-fg">{raid.name}</p>
          )}
          <p className="text-xs leading-[1.43] text-v2-fg-tertiary tabular-nums">{recordMetadata}</p>
        </div>
      </div>
      {formUsageItems.length > 0 ? (
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-[1.43] tabular-nums">
          <span className="text-v2-fg-tertiary">{t.form}</span>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {formUsageItems.map((item, index) => (
              <span key={item.studentUid} className={cn("whitespace-nowrap text-v2-fg-secondary", item.current && "font-medium text-v2-fg")}>
                {item.label} {item.percent}{item.current ? <span className="sr-only">{t.currentForm}</span> : null}{index < formUsageItems.length - 1 ? <span className="text-v2-fg-tertiary"> · </span> : null}
              </span>
            ))}
          </span>
        </p>
      ) : null}
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="sr-only">{t.mode}</legend>
        <div className="inline-flex max-w-full gap-0.5 rounded-md bg-v2-inset p-0.5">
          {(["all", "own", "assist"] as const).map((item) => {
            const label = t[item];
            return (
              <button
                key={item}
                type="button"
                aria-pressed={mode === item}
                onClick={() => setMode(item)}
                className={cn(
                  "inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-[5px] px-2 text-xs whitespace-nowrap",
                  mode === item ? "bg-v2-selected text-v2-on-selected" : "text-v2-fg-secondary hover:bg-v2-filled-hover v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                {label}
                <span className={cn("tabular-nums", mode !== item && "text-v2-fg-tertiary")}>{counts[item].toLocaleString(NUMBER_LOCALES[language])}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <dl className="space-y-1.5 text-xs leading-[1.43]">
        {Array.from({ length: maxTier - 2 }, (_, index) => maxTier - index).map((tier) => (
          <div key={tier} className="grid grid-cols-[2.25rem_minmax(0,1fr)_3.75rem] items-center gap-x-2">
            <dt className="inline-flex items-center gap-1 text-v2-fg">
              {tier > 5 ? <span role="img" aria-label={t.weapon(tier - 5)} className="inline-flex items-center gap-1"><img src="/icons/exclusive_weapon.png" alt="" className="size-3.5" /><span aria-hidden="true">{tier - 5}</span></span> : <span>★{tier}</span>}
            </dt>
            <dd className="h-1.5 overflow-hidden rounded-full bg-v2-inset">
              <span className="block h-full rounded-full" style={{ width: `${((tierCounts.get(tier) ?? 0) / maxCount) * 100}%`, backgroundColor: TIER_COLORS[formatTierKey(tier)] }} />
            </dd>
            <dd className="whitespace-nowrap text-right text-v2-fg-secondary tabular-nums">{t.people((tierCounts.get(tier) ?? 0).toLocaleString(NUMBER_LOCALES[language]))}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function RaidBossThumb({ boss }: { boss: string }) {
  const src = bossImageUrl(boss);
  const image = useImageFailure(src);
  return image.failed ? (
      <span className="flex h-14 w-[5.5rem] shrink-0 items-center justify-center rounded-md bg-v2-inset text-v2-fg-tertiary" aria-hidden="true">
      <PhotoIcon className="size-5" />
    </span>
  ) : (
    <img ref={image.ref} src={src} alt="" loading="lazy" onError={image.onError} className="h-14 w-[5.5rem] shrink-0 rounded-md bg-v2-inset object-cover" />
  );
}
