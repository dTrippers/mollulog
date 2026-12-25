import { CheckIcon } from "@heroicons/react/16/solid";
import { Button } from "~/components/primitives";
import PyroxeneResourceChip from "~/components/features/futures/PyroxeneResourceChip";
import { PYROXENE_RESOURCE_UIDS } from "~/domain/pyroxene-sources";
import { ResourceTypeEnum } from "~/graphql/graphql";
import dayjs from "~/lib/dayjs";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type ApRefillSuggestion, formatApDate } from "~/domain/ap-planner";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import ApChip from "./ApChip";

const KST = "Asia/Seoul";

const messages = defineMessages({
  ko: {
    periodTitle: (start: string, end: string, from: number, to: number) =>
      `${start}~${end} 매일 AP 충전 ${from} → ${to}회`,
    dayTitle: (date: string, count: number) => `${date} AP 충전 ${count}회`,
    applied: "적용됨",
    undo: "되돌리기",
    shortAfter: (ap: string) => `적용하면 ${ap} AP 부족`,
    spareAfter: (ap: string) => `적용하면 ${ap} AP 여유`,
    apply: "적용",
  },
  en: {
    periodTitle: (start: string, end: string, from: number, to: number) =>
      `${start}–${end}: daily AP refills ${from} → ${to}`,
    dayTitle: (date: string, count: number) => `${date}: ${count} AP ${count === 1 ? "refill" : "refills"}`,
    applied: "Applied",
    undo: "Undo",
    shortAfter: (ap: string) => `${ap} AP short if applied`,
    spareAfter: (ap: string) => `${ap} AP to spare if applied`,
    apply: "Apply",
  },
});

function formatSuggestionTitle(suggestion: ApRefillSuggestion, language: SiteLanguage) {
  const t = messages[language];
  if (suggestion.kind === "event-period") {
    const start = dayjs.tz(`${suggestion.startDate}T12:00:00`, KST).format("M/D");
    const end = dayjs.tz(`${suggestion.endDate}T12:00:00`, KST).format("M/D");
    return t.periodTitle(start, end, suggestion.fromCount, suggestion.toCount);
  }
  return t.dayTitle(formatApDate(`${suggestion.startDate}T12:00:00+09:00`, language), suggestion.toCount);
}

export default function ApRefillTile({
  suggestion,
  requiredAp,
  applied,
  disabled,
  applyVariant,
  onApply,
  onUndo,
}: {
  suggestion: ApRefillSuggestion;
  requiredAp: number;
  applied: boolean;
  disabled: boolean;
  applyVariant: "primary" | "secondary";
  onApply: () => void;
  onUndo: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const formatNumber = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  const resultAfter = suggestion.resultAp - requiredAp;
  const isShort = resultAfter < 0;
  const responsiveActionSize = "md:px-2 md:py-1 md:rounded-sm md:text-xs md:shadow-none";
  return (
    <div
      className={`min-w-0 space-y-0 rounded-md p-3 md:space-y-0 ${applied ? "bg-primary/10 dark:bg-primary/15" : "bg-muted"}`}
    >
      <p className="text-sm font-medium break-keep">{formatSuggestionTitle(suggestion, language)}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ApChip value={`+${formatNumber(suggestion.additionalAp)}`} />
        <PyroxeneResourceChip
          resourceType={ResourceTypeEnum.Currency}
          itemUid={PYROXENE_RESOURCE_UIDS.pyroxene}
          value={`−${formatNumber(suggestion.pyroxeneCost)}`}
          tone="negative"
          variant="plain"
          className="font-semibold text-red-700 dark:text-red-300"
        />
      </div>
      {applied ? (
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
            <CheckIcon aria-hidden="true" className="size-4 text-green-700 dark:text-green-400" /> {t.applied}
          </span>
          <Button
            text={t.undo}
            size="sm"
            className={responsiveActionSize}
            variant="secondary"
            disabled={disabled}
            onClick={onUndo}
          />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p
            className={`min-w-0 text-sm font-medium break-keep ${isShort ? "text-red-700 dark:text-red-300" : "text-green-700 dark:text-green-400"}`}
          >
            {(isShort ? t.shortAfter : t.spareAfter)(formatNumber(Math.abs(resultAfter)))}
          </p>
          <Button
            text={t.apply}
            size="sm"
            className={`${responsiveActionSize} ${applyVariant === "secondary" ? "bg-background hover:bg-muted dark:bg-muted-foreground/25 dark:hover:bg-muted-foreground/35" : ""}`}
            variant={applyVariant}
            disabled={disabled}
            onClick={onApply}
          />
        </div>
      )}
    </div>
  );
}
