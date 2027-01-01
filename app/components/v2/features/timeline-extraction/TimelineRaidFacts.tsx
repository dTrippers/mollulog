import type { TimelineExtractionBoss, TimelineExtractionRaid } from "~/domain/timeline-extraction";
import { difficultyLocale, raidTypeLocale, terrainLocale } from "~/locales/ko";
import { bossImageUrl } from "~/models/assets";

const labelOf = (labels: Record<string, string>, value: string | null) =>
  value && Object.hasOwn(labels, value) ? labels[value] : null;

// The raid a video was recorded in: the boss with its image, then the raid type, terrain and difficulty. A fact that is
// not known is left out.
export function TimelineRaidFacts({
  raid,
  bosses,
}: {
  raid: TimelineExtractionRaid;
  bosses: readonly TimelineExtractionBoss[];
}) {
  const boss = bosses.find((candidate) => candidate.uid === raid.bossUid);
  const facts = [
    labelOf(raidTypeLocale, raid.raidType),
    labelOf(terrainLocale, raid.terrain),
    labelOf(difficultyLocale, raid.difficulty),
  ].filter((fact): fact is string => fact !== null);
  if (!boss && facts.length === 0) return null;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-v2-fg-secondary">
      {boss ? (
        <>
          <img src={bossImageUrl(boss.uid)} alt="" className="size-5 rounded-full bg-v2-inset object-cover" />
          <span className="font-semibold text-v2-fg">{boss.name}</span>
        </>
      ) : null}
      {facts.map((fact) => (
        <span key={fact}>{fact}</span>
      ))}
    </span>
  );
}
