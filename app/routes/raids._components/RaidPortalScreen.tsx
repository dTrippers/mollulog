import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import type { RaidPortalData } from "~/views/raid-portal";
import RaidPortalClearChart from "./RaidPortalClearChart";
import RaidPortalHero from "./RaidPortalHero";
import RaidPortalSeasonDirectory from "./RaidPortalSeasonDirectory";
import RaidPortalStudentUsage from "./RaidPortalStudentUsage";

function BattleFailure({ titleId, title }: { titleId: string; title: string }) {
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-2.5 text-base font-semibold text-v2-fg">
        {title}
      </h2>
      <StatusNotice tone="danger" boxed>
        플래티넘 클리어 정보를 불러오지 못했어요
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
          현재 진행 중이거나 예정된 총력전·대결전이 없어요
        </StatusNotice>
      )}

      {battleStatus === "partial" ? (
        <StatusNotice tone="warning" boxed>
          일부 시즌의 플래티넘 클리어 정보를 불러오지 못했어요
        </StatusNotice>
      ) : null}

      {battlesFailed ? (
        <>
          <BattleFailure titleId="raid-portal-clear-title" title="플래티넘 클리어 난이도" />
          <BattleFailure titleId="raid-portal-usage-title" title="학생 출전율" />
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
