import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: { countUnit: (_count: number) => "명" },
  en: { countUnit: (count: number) => (count === 1 ? " student" : " students") },
});

export function DirectoryGroupHeader({ title, count }: { title: string; count: number }) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold text-v2-fg">{title}</h2>
      <span className="text-xs tabular-nums text-v2-fg-tertiary">
        {count}
        {t.countUnit(count)}
      </span>
    </div>
  );
}
