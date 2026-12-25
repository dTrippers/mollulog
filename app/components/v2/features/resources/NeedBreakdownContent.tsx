import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { RoundStudentImage } from "../students/RoundStudentImage";

export type NeedBreakdownContentRow = {
  studentUid: string;
  studentName: string;
  /** Set when the name is not in the language of the page. */
  studentNameLanguage?: GameTextLanguage;
  amount: number;
  /** The row's growth items, shown under the name when the students' items differ. */
  sourceText: string | null;
  /** Part of this student's requirement could not be calculated. */
  gap: boolean;
};

/** More rows than this split into two columns where the viewport has room. */
export const NEED_BREAKDOWN_TWO_COLUMN_ROWS = 10;

const messages = defineMessages({
  ko: {
    expSummary: (total: string, students: number) => `필요 경험치 ${total} · 학생 ${students}명`,
    itemSummary: (total: string, students: number) => `필요 ${total}개 · 학생 ${students}명`,
    count: (count: string) => `${count}개`,
    gap: "(필요량 일부 계산 못함)",
    gapNote: "표시한 학생은 필요량을 일부 계산하지 못해, 실제보다 적을 수 있어요.",
  },
  en: {
    expSummary: (total: string, students: number) =>
      `${total} EXP needed · ${students} ${students === 1 ? "student" : "students"}`,
    itemSummary: (total: string, students: number) =>
      `${total} needed · ${students} ${students === 1 ? "student" : "students"}`,
    count: (count: string) => count,
    gap: "(part of the amount couldn't be calculated)",
    gapNote: "Some amounts for the marked students couldn't be calculated, so they may be lower than the actual amounts.",
  },
});

function formatCount(value: number, language: SiteLanguage): string {
  return value.toLocaleString(NUMBER_LOCALES[language]);
}

function GapMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-3.25 shrink-0 items-center justify-center rounded-full bg-v2-warning align-[1px] text-[0.625rem] leading-none font-bold text-v2-on-accent not-italic"
    >
      !
    </span>
  );
}

// Who needs a resource (or a section's EXP): one row per student with the student's share of the total as a bar.
// The bar's full length is the total, so it shows whether the need sits with one student or spreads across many.
export function NeedBreakdownContent({
  title,
  titleLanguage,
  total,
  unit,
  rows,
  commonSourceLabel,
  hasGap,
  twoColumns,
}: {
  title: string;
  /** Set when the title is not in the language of the page. */
  titleLanguage?: GameTextLanguage;
  total: number;
  /** item counts each row in 개; exp shows bare EXP numbers. */
  unit: "item" | "exp";
  rows: NeedBreakdownContentRow[];
  commonSourceLabel: string | null;
  hasGap: boolean;
  twoColumns: boolean;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const summary =
    unit === "exp"
      ? t.expSummary(formatCount(total, language), rows.length)
      : `${t.itemSummary(formatCount(total, language), rows.length)}${commonSourceLabel ? ` · ${commonSourceLabel}` : ""}`;
  const columns = twoColumns
    ? [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))]
    : [rows];
  return (
    <>
      <h4 className="text-sm leading-[1.35] font-bold text-v2-fg" lang={titleLanguage}>
        {title}
      </h4>
      <p className="mt-0.5 text-xs text-v2-fg-tertiary tabular-nums">{summary}</p>
      <div className="mt-2.5 flex gap-5">
        {columns.map((columnRows, columnIndex) => (
          <ul
            // biome-ignore lint/suspicious/noArrayIndexKey: the columns are positional halves of one list
            key={columnIndex}
            className="grid min-w-0 flex-1 grid-cols-[1.5rem_minmax(0,1fr)_3.5rem_auto] content-start items-center gap-x-2 gap-y-1.5"
          >
            {columnRows.map((row) => (
              <li key={row.studentUid} className="col-span-4 grid grid-cols-subgrid items-center">
                <RoundStudentImage studentUid={row.studentUid} size={6} className="self-start" />
                <span className="min-w-0 text-xs leading-4 [overflow-wrap:anywhere] text-v2-fg">
                  <span className="inline-flex items-baseline gap-1">
                    <span lang={row.studentNameLanguage}>{row.studentName}</span>
                    {row.gap ? (
                      <>
                        <GapMark />
                        <span className="sr-only">{t.gap}</span>
                      </>
                    ) : null}
                  </span>
                  {row.sourceText ? (
                    <span className="block text-[0.6875rem] leading-3.5 text-v2-fg-tertiary tabular-nums">
                      {row.sourceText}
                    </span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="relative h-1.5 rounded-full bg-v2-inset">
                  <span
                    className="absolute inset-y-0 left-0 min-w-0.5 rounded-full bg-v2-fg/55"
                    style={{ width: `${total > 0 ? (row.amount / total) * 100 : 0}%` }}
                  />
                </span>
                <span className="text-right text-xs font-semibold whitespace-nowrap text-v2-fg tabular-nums">
                  {unit === "exp" ? formatCount(row.amount, language) : t.count(formatCount(row.amount, language))}
                </span>
              </li>
            ))}
          </ul>
        ))}
      </div>
      {hasGap ? (
        <p
          className={cn(
            "mt-2.5 flex items-start gap-1 border-t border-v2-popover-divider pt-2 text-xs break-keep text-v2-fg-secondary",
          )}
        >
          <GapMark />
          <span>{t.gapNote}</span>
        </p>
      ) : null}
    </>
  );
}
