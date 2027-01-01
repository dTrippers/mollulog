import { ArrowPathIcon } from "@heroicons/react/16/solid";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as futuresMessages } from "~/messages/futures/futures";
import { Button } from "../../primitives/Button";
import { Skeleton } from "../../primitives/Skeleton";

// Full loading skeleton for client navigation. It follows the timeline feed: a date divider with a hairline, items joined by
// the same-date connector, student rows on some items only, and an opinion row with the real row's width limit.
const skeletonGroups = [
  {
    key: "first",
    rows: [
      { key: "students", withStudents: true, connectsNext: true },
      { key: "plain", withStudents: false, connectsNext: false },
    ],
  },
  {
    key: "second",
    rows: [{ key: "plain", withStudents: false, connectsNext: false }],
  },
];

export function FutureSkeleton() {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div role="status" aria-busy="true" className="space-y-2">
      <span className="sr-only">{t.loading}</span>
      {skeletonGroups.map((group) => (
        <section key={group.key} aria-hidden="true">
          <div className="flex items-center gap-3 py-2">
            <Skeleton className="h-3.5 w-24" />
            <span className="h-px flex-1 bg-v2-inset" />
          </div>
          {group.rows.map((row) => (
            <SkeletonItem key={row.key} withStudents={row.withStudents} connectsNext={row.connectsNext} />
          ))}
        </section>
      ))}
    </div>
  );
}

const skeletonStudentKeys = ["a", "b", "c", "d"];

function SkeletonItem({ withStudents, connectsNext }: { withStudents: boolean; connectsNext: boolean }) {
  return (
    <article className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 pb-7 md:grid-cols-[2.75rem_minmax(0,1fr)] md:gap-x-4 lg:grid-cols-[3rem_minmax(0,1fr)]">
      {connectsNext ? (
        <span
          aria-hidden="true"
          className="absolute top-12 -bottom-5 left-5 w-px bg-v2-divider md:left-[1.375rem] lg:left-6"
        />
      ) : null}
      <Skeleton className="relative z-10 size-10 md:size-11 lg:size-12" />
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-3.5 w-2/5" />
        {withStudents ? (
          <div className="flex gap-3">
            {skeletonStudentKeys.map((studentKey) => (
              <div key={studentKey} className="w-[3.75rem] space-y-1">
                <Skeleton className="aspect-[5/6] w-full" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ) : null}
        <Skeleton className="min-h-v2-row-min w-full max-w-[40rem]" />
      </div>
    </article>
  );
}

// Filter empty result. Names the active filters, and offers the reset action only when a filter is applied.
export function FilterEmptyState({
  selectedLabels,
  filterActive,
  onReset,
}: {
  selectedLabels: string[];
  filterActive: boolean;
  onReset: () => void;
}) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div className="pt-32">
      <div className="w-full rounded-lg bg-v2-surface p-v2-block-p">
        <p className="text-base font-semibold text-v2-fg">{t.emptyFiltered}</p>
        {filterActive && selectedLabels.length > 0 ? (
          <p className="mt-1 text-sm text-v2-fg-secondary">
            {t.selectedFilters({ labels: selectedLabels.join(", ") })}
          </p>
        ) : null}
        {filterActive ? (
          <Button variant="danger-subtle" className="mt-3" onClick={onReset}>
            {t.resetFilters}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// The viewer's own state (favorites, recruitment results) failed to load. Counts still render, and the own-state icons
// stay neutral until a retry succeeds.
export function ViewerFailureNotice({ onRetry }: { onRetry: () => void }) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-v2-surface px-v2-block-p py-3"
    >
      <p className="text-sm text-v2-fg">{t.viewerFailed}</p>
      <Button variant="text" className="px-2" onClick={onRetry}>
        {t.retry}
      </Button>
    </div>
  );
}

// Content loading failure. The header stays on the page, and the message never shows the raw error.
export function LoadFailureState({ onRetry }: { onRetry: () => void }) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div className="flex justify-center py-16">
      <div role="alert" className="w-full max-w-xl rounded-lg bg-v2-surface p-v2-block-p">
        <p className="text-base font-semibold text-v2-fg">{t.loadFailed}</p>
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          {t.retry}
        </Button>
      </div>
    </div>
  );
}
