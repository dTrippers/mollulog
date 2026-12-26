import { ChevronRightIcon, ExclamationCircleIcon, StarIcon } from "@heroicons/react/16/solid";
import { Link, useRevalidator } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  buildRecruitmentTierBars,
  formatRecruitmentRate,
  type RecruitmentRecordSummary,
} from "~/domain/recruitment-record-summary";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages as profileMessages } from "~/messages/profile/profile";

// The record summary: how many students the teacher has recruited, and the totals of the recruitment records. Each card
// links to its screen. Below 40rem of body width the two cards stack.
export type ProfileRecordSummaryData = { status: "ready"; summary: RecruitmentRecordSummary } | { status: "failed" };

const tierBarClassName = [
  "bg-v2-viz-tier-1",
  "bg-v2-viz-tier-2",
  "bg-v2-viz-tier-3",
  "bg-v2-viz-tier-4",
  "bg-v2-viz-tier-5",
  "bg-v2-viz-tier-6",
  "bg-v2-viz-tier-7",
  "bg-v2-viz-tier-8",
  "bg-v2-viz-tier-9",
] as const;

const tileClassName = "flex min-w-0 flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-tile-p";

export function ProfileRecordSummary({
  username,
  tierCounts,
  recruitedCount,
  totalCount,
  records,
}: {
  username: string;
  tierCounts: Record<number, number>;
  recruitedCount: number;
  totalCount: number;
  records: ProfileRecordSummaryData;
}) {
  const t = profileMessages[useSiteLanguage()];
  return (
    <section aria-labelledby="profile-record-summary" className="@container flex flex-col gap-v2-block-gap">
      <h2 id="profile-record-summary" className="text-base font-bold text-v2-fg">
        {t.recordSummary}
      </h2>
      <div className="grid gap-v2-block-gap @min-[40rem]:grid-cols-2">
        <StudentsTile
          username={username}
          tierCounts={tierCounts}
          recruitedCount={recruitedCount}
          totalCount={totalCount}
        />
        <RecordsTile username={username} records={records} />
      </div>
    </section>
  );
}

function TileHeading({ children }: { children: string }) {
  return (
    <span className="flex items-center justify-between gap-2 text-sm font-semibold text-v2-fg">
      {children}
      <ChevronRightIcon className="size-4 text-v2-fg-tertiary" aria-hidden="true" />
    </span>
  );
}

function StudentsTile({
  username,
  tierCounts,
  recruitedCount,
  totalCount,
}: {
  username: string;
  tierCounts: Record<number, number>;
  recruitedCount: number;
  totalCount: number;
}) {
  const bars = buildRecruitmentTierBars(tierCounts, recruitedCount, totalCount);
  const language = useSiteLanguage();
  const t = profileMessages[language];
  const number = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  return (
    <Link
      to={`/@${username}/students`}
      aria-label={t.viewRecruitedStudents({ count: recruitedCount, text: String(recruitedCount) })}
      className={cn(tileClassName, "hover:bg-v2-hover v2-interaction-transition")}
    >
      <TileHeading>{t.recruitedStudents}</TileHeading>
      <p className="text-2xl leading-[1.2] font-bold text-v2-fg tabular-nums">
        {number(recruitedCount)}
        <span className="ml-0.5 text-sm font-semibold text-v2-fg-tertiary">
          {" "}
          {t.outOf({ total: number(totalCount) })}
        </span>
      </p>
      <ul
        aria-label={t.studentsByTier}
        // The English label of the last bar is two words on two lines, so its column is wider and the bars align at the
        // top of the labels instead of their bottom.
        className={cn(
          "grid gap-1.5",
          language === "ko"
            ? "grid-cols-10 items-end"
            : "grid-cols-[repeat(9,minmax(0,1fr))_minmax(0,2fr)] items-start",
        )}
      >
        {bars.map((bar) => (
          <li key={bar.key} className="flex flex-col items-center gap-1">
            <span className="text-xs font-semibold text-v2-fg tabular-nums">{number(bar.count)}</span>
            <span aria-hidden="true" className="relative block h-14 w-full rounded-[3px] bg-v2-inset">
              {bar.count > 0 ? (
                <span
                  className={cn(
                    "absolute inset-x-0 bottom-0 block min-h-0.5 rounded-[3px]",
                    bar.tier === null ? "bg-v2-fg-disabled" : tierBarClassName[bar.tier - 1],
                  )}
                  style={{ height: `${bar.heightPercent}%` }}
                />
              ) : null}
            </span>
            <TierBarLabel tier={bar.tier} />
          </li>
        ))}
      </ul>
    </Link>
  );
}

// ★1-★5, the exclusive weapon icon with its level for 고유무기 1-4, and 미모집. Screen readers hear the full meaning.
function TierBarLabel({ tier }: { tier: number | null }) {
  const language = useSiteLanguage();
  const t = profileMessages[language];
  if (tier === null) {
    return (
      <span
        className={cn(
          "text-[0.6875rem] text-v2-fg-secondary",
          language === "ko" ? "whitespace-nowrap" : "text-center leading-tight",
        )}
      >
        {t.notRecruited}
      </span>
    );
  }
  if (tier <= 5) {
    return (
      <span className="inline-flex items-center gap-px text-[0.6875rem] text-v2-fg-secondary">
        <StarIcon className="size-3 text-v2-star" aria-hidden="true" />
        <span aria-hidden="true">{tier}</span>
        <span className="sr-only">{t.star({ tier })}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-px text-[0.6875rem] text-v2-fg-secondary">
      <img src="/icons/exclusive_weapon.png" alt="" className="size-3" />
      <span aria-hidden="true">{tier - 5}</span>
      <span className="sr-only">{t.exclusiveWeapon({ level: tier - 5 })}</span>
    </span>
  );
}

function RecordsTile({ username, records }: { username: string; records: ProfileRecordSummaryData }) {
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  const t = profileMessages[language];
  const number = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);

  if (records.status === "failed") {
    return (
      <div className={tileClassName}>
        <span className="text-sm font-semibold text-v2-fg">{t.records}</span>
        <StatusNotice
          tone="danger"
          Icon={ExclamationCircleIcon}
          action={
            <Button size="sm" onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"}>
              {t.retry}
            </Button>
          }
        >
          {t.recordsFailed}
        </StatusNotice>
      </div>
    );
  }

  const { summary } = records;
  return (
    <Link to={`/@${username}/pickups`} className={cn(tileClassName, "hover:bg-v2-hover v2-interaction-transition")}>
      <TileHeading>{t.records}</TileHeading>
      {summary.recordCount === 0 ? (
        <p className="text-sm text-v2-fg-secondary">{t.noRecords}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div>
            <p className="text-[0.6875rem] text-v2-fg-tertiary">{t.totalPulls}</p>
            <p className="text-2xl leading-[1.2] font-bold text-v2-fg tabular-nums">
              {summary.totalTrial > 0 ? (
                <>
                  {number(summary.totalTrial)}
                  {t.pullUnit ? (
                    <span className="ml-0.5 text-sm font-semibold text-v2-fg-tertiary">{t.pullUnit}</span>
                  ) : null}
                </>
              ) : (
                <span className="text-base">{t.notEntered}</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <RecordStat
              label={t.tier3Count}
              count={summary.tier3Count}
              rate={formatRecruitmentRate(summary.tier3RateCount, summary.totalTrial)}
            />
            <RecordStat
              label={t.pickupCount}
              count={summary.pickupCount}
              rate={formatRecruitmentRate(summary.pickupRateCount, summary.totalTrial)}
            />
          </div>
        </div>
      )}
    </Link>
  );
}

function RecordStat({ label, count, rate }: { label: string; count: number; rate: string | null }) {
  const language = useSiteLanguage();
  const t = profileMessages[language];
  return (
    <div>
      <p className="text-[0.6875rem] text-v2-fg-tertiary">{label}</p>
      <p className="text-base font-bold text-v2-fg tabular-nums">
        {t.obtained({ count: count.toLocaleString(NUMBER_LOCALES[language]) })}
        {rate ? <span className="ml-1 text-xs font-normal text-v2-fg-tertiary">{rate}</span> : null}
      </p>
    </div>
  );
}
