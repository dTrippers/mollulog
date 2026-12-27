import { useMemo, useState } from "react";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  GUIDE_RATE_SAMPLE_PULLS,
  type GuideRateGroup,
  type GuideRateKind,
  type GuideRateTone,
  getGuideRateGroups,
} from "~/domain/recruitment-guide";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/guide/rate-question";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

// ★2 and ★3 take the recruitment tiers' colors the simulator uses, ★1 stays neutral, and the pickup student is the
// accent. ★2 is toned down so its 185 dots do not outshine the 7 of the pickup student. A 페스's other ★3 students come in two shades: those only a 페스 offers, and the rest.
const toneClassName = (kind: GuideRateKind): Record<GuideRateTone, string> => ({
  pickup: "bg-v2-accent",
  fesTier3: "bg-v2-recruitment-tier-3",
  tier3: kind === "fes" ? "bg-v2-recruitment-tier-3/45" : "bg-v2-recruitment-tier-3",
  tier2: "bg-v2-recruitment-tier-2/40",
  tier1: "bg-v2-fg-tertiary/50",
});

function dotsDescription(t: (typeof messages)["ko"], groups: readonly GuideRateGroup[], separator: string): string {
  const counts = groups.map(({ label, count }) => t.groupCount({ label, count })).join(separator);
  return t.distribution({ pulls: GUIDE_RATE_SAMPLE_PULLS, counts });
}

// Interactive: one toggle, and the picture, counts and shares follow it. It reads no other question's state.
export function RateQuestion({ id, title }: { id: string; title: string }) {
  const [kind, setKind] = useState<GuideRateKind>("pickup");
  const language = useSiteLanguage();
  const t = messages[language];
  const groups = useMemo(() => getGuideRateGroups(kind, language), [kind, language]);
  const options = [
    { value: "pickup", label: t.kinds.pickup },
    { value: "fes", label: t.kinds.fes },
  ] as const;
  const classNames = toneClassName(kind);
  const dots = useMemo(
    () =>
      groups.flatMap((group) =>
        Array.from({ length: group.count }, (_, n) => ({ id: `${group.tone}-${n}`, tone: group.tone })),
      ),
    [groups],
  );
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.intro}</p>
      <p className="mt-1 max-w-prose text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">{t.assumptions}</p>
      <div className={cn(guidePanelClassName, "mt-4 p-4 @min-[34rem]/guide:p-5")}>
        <SegmentedControl label={t.kindLabel} options={options} value={kind} onChange={setKind} />
        <div
          role="img"
          aria-label={dotsDescription(t, groups, language === "ja" ? "、" : ", ")}
          className="mt-4 grid grid-cols-[repeat(40,minmax(0,1fr))] gap-0.5 @min-[34rem]/guide:grid-cols-[repeat(50,minmax(0,1fr))] @min-[34rem]/guide:gap-[3px]"
        >
          {dots.map((dot) => (
            <i key={dot.id} className={cn("block aspect-square rounded-full", classNames[dot.tone])} />
          ))}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums @min-[34rem]/guide:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]">
          {groups.map((group) => (
            <li key={group.tone} className="text-[0.8125rem] leading-snug text-v2-fg-secondary">
              <span className="block text-xl leading-tight font-semibold text-v2-fg">
                {t.studentCount({ count: group.count })}
                <small className="ml-1.5 text-[0.8125rem] font-normal text-v2-fg-secondary">{group.percent}%</small>
              </span>
              <span className="mt-0.5 flex items-center gap-1.5">
                <i aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", classNames[group.tone])} />
                {group.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </GuideQuestion>
  );
}
