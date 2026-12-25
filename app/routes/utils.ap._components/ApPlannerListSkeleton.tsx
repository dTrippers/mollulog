import SectionCard from "~/components/primitives/SectionCard";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    loading: "이벤트 별 AP 계획을 불러오고 있어요",
    monthEvents: (month: string) => `${month} 이벤트 AP`,
  },
  en: {
    loading: "Loading AP plans by event",
    monthEvents: (month: string) => `Event AP, ${month}`,
  },
});

type ApPlannerSkeletonGroup = {
  month: string;
  events: Array<{ key: string; kind: "compact" | "full" }>;
};

function CompactEventSkeleton() {
  return (
    <SectionCard className="p-3 md:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <div aria-hidden="true" className="size-10 shrink-0 rounded-md bg-muted md:size-12" />
        <div className="flex min-w-0 flex-1 items-start justify-between gap-2 sm:items-center">
          <div aria-hidden="true" className="min-w-0 flex-1">
            <div className="h-4 w-40 max-w-full rounded bg-muted" />
            <div className="mt-1 h-5 w-2/3 max-w-full rounded bg-muted" />
            <div className="h-5 w-1/2 max-w-full rounded bg-muted md:hidden" />
            <div className="h-4 w-28 max-w-full rounded bg-muted" />
          </div>
          <div aria-hidden="true" className="h-6 w-20 shrink-0 rounded bg-muted" />
        </div>
      </div>
    </SectionCard>
  );
}

function FullEventSkeleton() {
  return (
    <SectionCard className="space-y-4 p-5 md:space-y-3.5 md:p-6">
      <div className="flex min-w-0 items-start gap-3">
        <div aria-hidden="true" className="size-10 shrink-0 rounded-md bg-muted md:size-12" />
        <div aria-hidden="true" className="min-w-0 flex-1 space-y-1">
          <div className="h-4 w-40 max-w-full rounded bg-muted" />
          <div className="h-6 w-2/3 max-w-full rounded bg-muted" />
        </div>
      </div>
      <div aria-hidden="true" className="h-8 w-52 max-w-full rounded bg-muted" />
      <div aria-hidden="true" className="h-5 w-2/3 max-w-full rounded bg-muted" />
      <div aria-hidden="true" className="flex justify-end gap-2">
        <div className="h-8 w-24 rounded bg-muted" />
        <div className="h-8 w-32 rounded bg-muted" />
      </div>
    </SectionCard>
  );
}

export default function ApPlannerListSkeleton({ groups }: { groups: ApPlannerSkeletonGroup[] }) {
  const t = messages[useSiteLanguage()];
  return (
    <div role="status" aria-label={t.loading} className="space-y-3">
      <span className="sr-only">{t.loading}</span>
      {groups.map(({ month, events }) => (
        <section key={month} aria-label={t.monthEvents(month)}>
          <div className="pb-2 pt-3">
            <span className="text-sm font-semibold tabular-nums text-muted-foreground">{month}</span>
          </div>
          <div className="space-y-3">
            {events.map((event) =>
              event.kind === "compact" ? (
                <CompactEventSkeleton key={event.key} />
              ) : (
                <FullEventSkeleton key={event.key} />
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
