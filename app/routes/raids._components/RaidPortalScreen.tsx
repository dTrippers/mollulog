import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import type { RaidPortalData } from "~/views/raid-portal";
import RaidPortalClearChart from "./RaidPortalClearChart";
import RaidPortalHero from "./RaidPortalHero";
import RaidPortalSeasonDirectory from "./RaidPortalSeasonDirectory";
import RaidPortalStudentUsage from "./RaidPortalStudentUsage";

const messages = defineMessages({
  ko: {
    clearFailed: "플래티넘 클리어 정보를 불러오지 못했어요",
    clearPartial: "일부 시즌의 플래티넘 클리어 정보를 불러오지 못했어요",
    noCurrentSeason: "현재 진행 중이거나 예정된 총력전·대결전이 없어요",
    clearTitle: "플래티넘 클리어 난이도",
    usageTitle: "학생 출전율",
  },
  en: {
    clearFailed: "Couldn't load Platinum clear data.",
    clearPartial: "Couldn't load Platinum clear data for some seasons.",
    noCurrentSeason: "No Total Assault or Grand Assault is running or coming up.",
    clearTitle: "Platinum Clear Difficulty",
    usageTitle: "Student Usage Rate",
  },
});

function BattleFailure({ titleId, title }: { titleId: string; title: string }) {
  const t = messages[useSiteLanguage()];
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-2.5 text-base font-semibold text-v2-fg">
        {title}
      </h2>
      <StatusNotice tone="danger" boxed>
        {t.clearFailed}
      </StatusNotice>
    </section>
  );
}

// The raid index: the season the page leads with, how platinum clears split by difficulty, student usage across
// seasons, and every season.
export default function RaidPortalScreen({
  now,
  seasons,
  featuredSeasonKey,
  featuredVideos,
  battles,
  battleStatus,
  students,
}: RaidPortalData) {
  const t = messages[useSiteLanguage()];
  const featured = featuredSeasonKey ? seasons.find((season) => season.key === featuredSeasonKey) : undefined;
  const battlesFailed = battles.length === 0 && (battleStatus === "error" || battleStatus === "unavailable");

  return (
    <div className="grid gap-10">
      {featured ? (
        <RaidPortalHero
          season={featured}
          battles={battles.filter((battle) => battle.seasonKey === featured.key)}
          videos={featuredVideos}
          students={students}
          now={now}
        />
      ) : (
        <StatusNotice tone="neutral" boxed>
          {t.noCurrentSeason}
        </StatusNotice>
      )}

      {battleStatus === "partial" ? (
        <StatusNotice tone="warning" boxed>
          {t.clearPartial}
        </StatusNotice>
      ) : null}

      {battlesFailed ? (
        <>
          <BattleFailure titleId="raid-portal-clear-title" title={t.clearTitle} />
          <BattleFailure titleId="raid-portal-usage-title" title={t.usageTitle} />
        </>
      ) : (
        <>
          <RaidPortalClearChart seasons={seasons} battles={battles} now={now} />
          <RaidPortalStudentUsage seasons={seasons} battles={battles} students={students} now={now} />
        </>
      )}

      {seasons.length > 0 ? <RaidPortalSeasonDirectory seasons={seasons} now={now} /> : null}
    </div>
  );
}
