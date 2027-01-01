import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/students/directory-group-header";

export function DirectoryGroupHeader({ title, count }: { title: string; count: number }) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold text-v2-fg">{title}</h2>
      <span className="text-xs tabular-nums text-v2-fg-tertiary">
        {count}
        {t.countUnit({ count })}
      </span>
    </div>
  );
}
