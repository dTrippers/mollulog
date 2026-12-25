import { ClockIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { RemainingTime } from "~/domain/futures/futures-view-model";
import { messages as futuresMessages } from "~/messages/futures/futures";

// Time left in an ongoing content: a day count, hours, or tomorrow. The timeline and the list rows share it.
export function RemainingLabel({ remaining }: { remaining: RemainingTime }) {
  const t = futuresMessages[useSiteLanguage()];
  if (remaining.kind === "tomorrow") {
    return <span className="text-v2-fg-tertiary">{t.endsTomorrow}</span>;
  }
  if (remaining.kind === "days") {
    return (
      <span className="inline-flex items-center gap-1 text-v2-fg-tertiary tabular-nums">
        <ClockIcon className="size-3.5" aria-hidden="true" />
        {t.daysLeft({ days: remaining.days })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-v2-warning tabular-nums">
      <ClockIcon className="size-3.5" aria-hidden="true" />
      {t.hoursLeft({ hours: remaining.hours })}
    </span>
  );
}
