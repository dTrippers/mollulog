import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { StudentTerrainAdaptationRank } from "~/graphql/graphql";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import { terrainAdaptationIconUrl } from "~/models/assets";

const messages = defineMessages({
  ko: { adaptation: (rank: string) => `적성 ${rank}` },
  en: { adaptation: (rank: string) => `Adaptation ${rank}` },
});

export function TerrainRanks({
  terrainAdaptations,
}: {
  terrainAdaptations: { street: StudentTerrainAdaptationRank; outdoor: StudentTerrainAdaptationRank; indoor: StudentTerrainAdaptationRank };
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const terrains = gameTerms[language].terrain;
  const ranks = [
    [terrains.street, terrainAdaptations.street],
    [terrains.outdoor, terrainAdaptations.outdoor],
    [terrains.indoor, terrainAdaptations.indoor],
  ] as const;

  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-v2-fg-secondary">
      {ranks.map(([terrain, rank]) => (
        <span key={terrain} className="inline-flex items-center gap-1 whitespace-nowrap">
          {terrain}
          <img src={terrainAdaptationIconUrl(rank)} alt={t.adaptation(rank)} className="size-4 object-contain" />
        </span>
      ))}
    </p>
  );
}
