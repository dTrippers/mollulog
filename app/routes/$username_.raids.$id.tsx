import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { RaidPartyView } from "~/components/v2/features/raid-records/RaidPartyView";
import {
  DefenseTypeLabel,
  RaidBossBackdrop,
  RaidBossName,
  RaidRankTierBadge,
  RaidSeasonMeta,
  RankStatusPill,
} from "~/components/v2/features/raid-records/RaidRecordBits";
import {
  formatRaidClearResult,
  formatRaidRank,
  formatRaidScore,
  raidRecordServerLabel,
  raidRecordTypeLabel,
} from "~/components/v2/features/raid-records/raid-record-format";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { nowUtcIso } from "~/lib/date-time";
import { routeError } from "~/lib/http-errors";
import { defineMessages } from "~/lib/messages";
import { metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { getRaidRecord, getRaidRecordSeasons } from "~/models/raid-record";
import { getAllStudents } from "~/models/student";
import { loadRaidRecordBossNaming, loadRaidRecordStudentNaming, toRaidRecordRowView } from "~/views/raid-records";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { RaidRecordPageError } from "./$username.raids._components/RaidRecordPageError";
import { raidRecordListTo } from "./$username.raids._components/raid-record-list-query";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    title: "총력전·대결전 기록",
    seasonTitle: (season: string) => `${season} 기록`,
    back: (username: string) => `@${username}의 총력전·대결전 기록`,
    result: "결과",
    score: "점수",
    notEntered: "입력 안 함",
    total: "합산",
    rank: "순위",
    noRank: "순위 없음",
    memo: "메모",
    teams: "편성",
    teamTitle: (number: number) => `${number}파티`,
  },
  en: {
    title: "Total / Grand Assault Records",
    seasonTitle: (season: string) => `${season} Record`,
    back: (username: string) => `@${username}'s Total / Grand Assault Records`,
    result: "Result",
    score: "Score",
    notEntered: "Not entered",
    total: "Total",
    rank: "Rank",
    noRank: "No rank",
    memo: "Memo",
    teams: "Teams",
    teamTitle: (number: number) => `Team ${number}`,
  },
});

export const meta: MetaFunction<typeof loader> = ({ data, params, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const text = messages[language];
  let pageTitle = text.title;
  if (data) {
    const { season } = data.row;
    // A title can't mark another language, so only a boss name in the page's language goes in it.
    const boss = season.boss.nameLanguage || season.boss.name === NAME_UNAVAILABLE ? null : season.boss.name;
    const name = [raidRecordTypeLabel(season.raidType, language), `#${season.seasonIndex}`, boss]
      .filter(Boolean)
      .join(" ");
    pageTitle = `${params.username} - ${text.seasonTitle(name)}`;
  }
  const title = `${pageTitle} | ${SITE_NAMES[language]}`;
  return [{ title }, ...socialMeta({ title, pathname: location.pathname, language })];
};

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const record = params.id ? await getRaidRecord(env, sensei.id, params.id, { ctx }) : null;
  if (!record) throw routeError(404, "raid_record.not_found", "기록을 찾을 수 없어요");
  // The owner reads and changes a record on the edit screen.
  if (currentUser?.id === sensei.id) throw redirect(`/@${sensei.username}/raids/${record.uid}/edit`);

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const [seasons, students, bossNaming, studentNaming] = await Promise.all([
    getRaidRecordSeasons(env, record.server, { forecastCounterparts: true }),
    getAllStudents(env, true),
    loadRaidRecordBossNaming(env, language, ctx),
    loadRaidRecordStudentNaming(env, language, ctx),
  ]);
  const season = seasons.find(
    (candidate) => candidate.raidType === record.raidType && candidate.seasonIndex === record.seasonIndex,
  );
  const row = season ? toRaidRecordRowView(record, season, nowUtcIso()) : null;
  if (!row) throw routeError(500, "raid_record.season_unavailable");
  const partyStudentUids = new Set(record.parties.flatMap((party) => party.units.map((unit) => unit.studentUid)));
  return {
    username: sensei.username,
    row: { ...row, season: bossNaming.name(row.season) },
    memo: record.memo,
    parties: record.parties,
    // Only the catalog entries the parties need.
    studentNames: students
      .filter((student) => partyStudentUids.has(student.uid))
      .map((student) => {
        const { name, nameLanguage } = studentNaming.name(student);
        return { uid: student.uid, name, nameLanguage, exSkillMaxLevel: student.exSkillMaxLevel };
      }),
    namesUnavailable: bossNaming.unavailable || studentNaming.unavailable,
  };
};

export function ErrorBoundary() {
  return <RaidRecordPageError title={messages[useSiteLanguage()].title} />;
}

export default function RaidRecordDetail() {
  const { username, row, memo, parties, studentNames, namesUnavailable } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const text = messages[language];
  const timeZone = useDisplayTimeZone();
  const { season } = row;
  const studentsByUid = new Map(studentNames.map((student) => [student.uid, student] as const));
  const listTo = raidRecordListTo(username, season.server);
  const defenseTypes = season.scoreDefenseTypes.map(({ defenseType }) => defenseType);

  return (
    <V2Page width="wide">
      <PageHeader
        back={{ title: text.back(username), to: listTo }}
        title={
          season.boss.nameLanguage ? (
            <>
              #{season.seasonIndex} <RaidBossName boss={season.boss} />
            </>
          ) : (
            [`#${season.seasonIndex}`, season.boss.name].filter(Boolean).join(" ")
          )
        }
        details={
          <span className="flex flex-col gap-0.5">
            <span className="text-xs text-v2-fg-secondary">
              {raidRecordTypeLabel(season.raidType, language)} · {raidRecordServerLabel(season.server, language)}
            </span>
            <RaidSeasonMeta
              terrain={season.terrain}
              defenseTypes={season.displayDefenseTypes}
              startAt={season.startAt}
              endAt={season.endAt}
              timeZone={timeZone}
            />
          </span>
        }
      />
      <PageMain>
        <div className="flex min-w-0 max-w-[62.5rem] flex-col gap-v2-group-gap">
          {namesUnavailable ? <NamesUnavailableNotice /> : null}
          <section
            aria-label={text.result}
            className="relative flex flex-col gap-3 overflow-hidden rounded-lg bg-v2-surface p-v2-block-p [&>*:not(img)]:relative"
          >
            <RaidBossBackdrop bossUid={season.boss.uid} />
            <DetailRow label={text.score}>
              {season.raidType === "total_assault" ? (
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-base font-semibold text-v2-fg tabular-nums">
                    {formatRaidScore(row.totalScore, language)}
                  </span>
                  <ClearResult
                    difficulty={row.scores[0]?.difficulty ?? null}
                    clearTimeMs={row.scores[0]?.clearTimeMs ?? null}
                  />
                </span>
              ) : row.scoreMode === "total" ? (
                <span className="text-base font-semibold text-v2-fg tabular-nums">
                  {formatRaidScore(row.totalScore, language)}
                </span>
              ) : (
                <span className="flex flex-col gap-1">
                  {row.scores.map((entry) => (
                    <span
                      key={entry.defenseType}
                      className="grid grid-cols-[6.5rem_auto] items-baseline gap-x-3 sm:grid-cols-[7.5rem_10rem_auto]"
                    >
                      <DefenseTypeLabel defenseType={entry.defenseType} className="text-sm text-v2-fg" />
                      <span className="text-right text-sm font-semibold text-v2-fg tabular-nums">
                        {entry.score === null ? (
                          <span className="font-normal text-v2-fg-tertiary">{text.notEntered}</span>
                        ) : (
                          formatRaidScore(entry.score, language)
                        )}
                      </span>
                      <span className="col-start-2 sm:col-start-auto">
                        <ClearResult difficulty={entry.difficulty} clearTimeMs={entry.clearTimeMs} />
                      </span>
                    </span>
                  ))}
                  <span className="grid grid-cols-[6.5rem_auto] items-baseline gap-x-3 border-t border-v2-divider pt-1.5 sm:grid-cols-[7.5rem_10rem_auto]">
                    <span className="text-sm font-semibold text-v2-fg">{text.total}</span>
                    <span className="text-right text-base font-semibold text-v2-fg tabular-nums">
                      {formatRaidScore(row.totalScore, language)}
                    </span>
                  </span>
                </span>
              )}
            </DetailRow>
            <DetailRow label={text.rank}>
              {row.rank === null ? (
                <span className="text-sm text-v2-fg-tertiary">{text.noRank}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <RaidRankTierBadge
                    server={season.server}
                    raidType={season.raidType}
                    seasonIndex={season.seasonIndex}
                    rank={row.rank}
                  />
                  <span className="text-base font-semibold text-v2-fg tabular-nums">
                    {formatRaidRank(row.rank, language)}
                  </span>
                  <RankStatusPill status={row.rankStatus} />
                </span>
              )}
            </DetailRow>
            {memo ? (
              <DetailRow label={text.memo}>
                <p className="text-sm whitespace-pre-wrap text-v2-fg">
                  <ForeignText>{memo}</ForeignText>
                </p>
              </DetailRow>
            ) : null}
          </section>
          {parties.length > 0 ? (
            <section
              aria-labelledby="raid-record-parties"
              className="flex flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p"
            >
              <h2 id="raid-record-parties" className="text-base font-semibold text-v2-fg">
                {text.teams}
              </h2>
              {defenseTypes.map((defenseType) => {
                const typeParties = parties.filter((party) => party.defenseType === defenseType);
                if (typeParties.length === 0) return null;
                const prefix =
                  season.raidType === "elimination" ? `${gameTerms[language].defenseType[defenseType]} ` : "";
                return typeParties.map((party, index) => (
                  <RaidPartyView
                    // biome-ignore lint/suspicious/noArrayIndexKey: saved parties have no id and keep their order
                    key={`${defenseType}-${index}`}
                    party={party}
                    title={`${prefix}${text.teamTitle(index + 1)}`}
                    studentsByUid={studentsByUid}
                  />
                ));
              })}
            </section>
          ) : null}
        </div>
      </PageMain>
    </V2Page>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
      <span className="text-sm font-medium text-v2-fg-secondary sm:pt-0.5">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ClearResult({ difficulty, clearTimeMs }: { difficulty: string | null; clearTimeMs: number | null }) {
  const text = formatRaidClearResult(difficulty, clearTimeMs, useSiteLanguage());
  if (!text) return null;
  const [label, time] = text.split(" · ");
  return (
    <span className="text-sm text-v2-fg-secondary tabular-nums">
      <span className="font-semibold text-v2-fg">{label}</span>
      {time === undefined ? null : ` · ${time}`}
    </span>
  );
}
