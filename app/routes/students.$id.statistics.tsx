import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { StudentStatisticsState } from "~/components/v2/features/raids/StudentStatisticsState";
import { IconButton } from "~/components/v2/primitives/IconButton";
import { Popover } from "~/components/v2/primitives/Popover";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { translatedName } from "~/domain/student-translation";
import type { Defense } from "~/graphql/graphql";
import { compareInstantAsc, compareInstantDesc, getInstantTime, type UtcIsoString } from "~/lib/date-time";
import type { GameText, GameTextLanguage } from "~/lib/game-text";
import { routeError } from "~/lib/http-errors";
import { getLogger } from "~/lib/observability.server";
import { fetchRaidStatisticsByStudent, type RaidStatistics } from "~/lib/ranks/stats";
import { fetchStudentAnalysis, type StudentAnalysisSynergyPartner } from "~/lib/ranks/student-analysis";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { isSitePathReady, isTranslatedLanguage, parseSiteAddress } from "~/lib/site-language";
import { messages } from "~/messages/student-detail/statistics";
import type { RaidType, Terrain } from "~/models/content.d";
import { getNumberedKoreanRaidSchedules } from "~/models/raid-season.server";
import { getRecruitedStudents } from "~/models/recruited-student";
import { getAllStudentsMap, getStudentForms } from "~/models/student";
import { getTranslatedStudentNamesByUid } from "~/models/student-directory";
import { formatStudentFullName } from "~/models/student-name";
import type { StudentDetailPageContext, loader as studentDetailLoader } from "./students.$id";
import { StudentRaidRecordList } from "./students.$id._components/StudentRaidRecordList";
import StudentBossUsageChart from "./students.$id._components/StudentBossUsageChart";
import StudentDifficultyUsageChart from "./students.$id._components/StudentDifficultyUsageChart";
import {
  aggregateBossUsage,
  aggregateDifficultyUsage,
  buildStudentAnalysisScopeLookup,
  getStudentAnalysisFailedAreas,
  type StudentBossUsageSummary,
  type StudentDifficultyUsage,
  type StudentAnalysisFailedAreas,
} from "./students.$id._components/StudentDifficultyUsageModel";
import StudentRaidInvestmentChart from "./students.$id._components/StudentRaidInvestmentChart";
import StudentRaidSummaryCard from "./students.$id._components/StudentRaidSummaryCard";
import {
  buildStudentRaidInvestment,
  buildStudentRaidSummary,
} from "./students.$id._components/StudentRaidSummaryModel";
import StudentRaidUsageChart from "./students.$id._components/StudentRaidUsageChart";
import StudentSynergyPartners from "./students.$id._components/StudentSynergyPartners";
import { loadRaidBossNamingOrUnavailable } from "~/views/raid-names";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

type EnrichedRaidStatistics = Omit<RaidStatistics, "raid"> & {
  raid: {
    raidType: RaidType;
    seasonIndex: number;
    name: string | null;
    /** Set when the boss name is not in the language of the page. */
    nameLang?: GameTextLanguage;
    boss: string;
    jpSeasonIndex: number;
    startAt: UtcIsoString;
    endAt: UtcIsoString;
    terrain: Terrain;
    defenseType: Defense;
    difficulty: string | null;
  };
};

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const uid = params.id;
  if (!uid) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }

  const env = context.cloudflare.env;
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const logger = getLogger(env, context.cloudflare.ctx, { route: "students.$id.statistics.loader", studentUid: uid });
  // A failed read of the translated names leaves only its names out, and the page says so.
  let namesUnavailable = false;
  const translatedNamesPromise =
    isTranslatedLanguage(language)
      ? getTranslatedStudentNamesByUid(env, language).catch((error: unknown) => {
          logger.error("Failed to load translated student names", error);
          namesUnavailable = true;
          return new Map<string, GameText | null>();
        })
      : Promise.resolve(null);
  const raidBossNamingPromise = loadRaidBossNamingOrUnavailable(env, language, (error) => {
    logger.error("Failed to load translated raid boss names", error);
    namesUnavailable = true;
  });
  const currentUserPromise = getActiveSensei(env, request);
  const allStudentsPromise = getAllStudentsMap(env, true);
  const allRaidsPromise = getNumberedKoreanRaidSchedules(env);
  const studentFormsPromise = getStudentForms(env);
  const [currentUser, rawAllStudents, allRaids, studentForms] = await Promise.all([
    currentUserPromise,
    allStudentsPromise,
    allRaidsPromise,
    studentFormsPromise,
  ]);
  const recruitedStudents = currentUser ? await getRecruitedStudents(env, currentUser.id) : [];
  const [translatedNames, nameRaidBoss] = await Promise.all([translatedNamesPromise, raidBossNamingPromise]);
  const studentMeta = rawAllStudents[uid] ?? null;
  /** A student's name on the page: the Korean one, or on a translated site the directory's. */
  const nameOf = (studentUid: string, koreanName: string): { name: string; nameLang?: GameTextLanguage } => {
    if (!translatedNames || !isTranslatedLanguage(language)) return { name: koreanName };
    const { name, lang } = translatedName(translatedNames.get(studentUid), language);
    return { name, ...(lang ? { nameLang: lang } : {}) };
  };

  return {
    signedIn: currentUser !== null,
    studentMeta: studentMeta
      ? {
          uid: studentMeta.uid,
          ...nameOf(studentMeta.uid, studentMeta.name),
          // A translated site shows the given name alone, as the student list does.
          familyName: translatedNames ? null : studentMeta.familyName,
        }
      : null,
    primaryStudentUid: studentForms[uid]?.primaryUid ?? uid,
    recruitedStudentTiers: Object.fromEntries(
      recruitedStudents.map((recruitedStudent) => [recruitedStudent.studentUid, recruitedStudent.tier]),
    ),
    allStudents: Object.fromEntries(
      Object.entries(rawAllStudents).map(([studentUid, student]) => [studentUid, nameOf(studentUid, student.name)]),
    ),
    allRaids: allRaids.map(nameRaidBoss),
    namesUnavailable,
  };
};

export const meta: MetaFunction<typeof loader, { "routes/students.$id": typeof studentDetailLoader }> = ({
  data,
  location,
  matches,
}) => {
  const addressLanguage = metaSiteLanguage(matches);
  const language = isSitePathReady(location.pathname, addressLanguage) ? addressLanguage : "ko";
  const t = messages[language];
  // The parent reads the student from BAQL directly, while studentMeta comes from the cached student list, which can
  // lag behind a newly added student. Either one names the student.
  const parent = matches.find((match) => match?.id === "routes/students.$id")?.data;
  const parentStudent =
    isTranslatedLanguage(language) && parent?.translation
      ? { name: translatedName(parent.translation.name, language).name, familyName: null }
      : parent?.student;
  const student = data?.studentMeta ?? parentStudent;
  if (!data || !student) {
    const canonicalPath = data ? `/students/${data.primaryStudentUid}/statistics` : location.pathname;
    return [
      { title: `${t.fallbackTitle} | ${SITE_NAMES[language]}` },
      ...localizedPageLinks(canonicalPath, language),
    ];
  }
  const title = t.title({ fullName: formatStudentFullName(student) });
  const description = t.description({ name: student.name });
  const canonicalPath = `/students/${data.primaryStudentUid}/statistics`;
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: canonicalPath, language }),
    ...localizedPageLinks(canonicalPath, language),
  ];
};

export function shouldShowMergedStatisticsNote({
  pageUid,
  primaryUid,
  statistics,
}: {
  pageUid: string;
  primaryUid: string;
  statistics: Pick<RaidStatistics, "studentUid">[];
}) {
  return (
    pageUid !== primaryUid && statistics.length > 0 && statistics.every(({ studentUid }) => studentUid === primaryUid)
  );
}

export default function StudentStatisticsPage() {
  const { student } = useOutletContext<StudentDetailPageContext>();
  const { signedIn, recruitedStudentTiers, allStudents, allRaids, namesUnavailable } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const [raidShowMore, setRaidShowMore] = useState(false);
  const [sort, setSort] = useState<"recent" | "old">("recent");
  const [statisticsLoading, setStatisticsLoading] = useState(true);
  const [rawStatistics, setRawStatistics] = useState<RaidStatistics[]>([]);
  const [statisticsFailed, setStatisticsFailed] = useState(false);
  const [statisticsAttempt, setStatisticsAttempt] = useState(0);
  const [studentAnalysisLoading, setStudentAnalysisLoading] = useState(true);
  const [studentAnalysisAttempt, setStudentAnalysisAttempt] = useState(0);
  const [analysisFailedAreas, setAnalysisFailedAreas] = useState<StudentAnalysisFailedAreas>({
    bossUsage: false,
    difficultyUsage: false,
    synergy: false,
  });
  const [bossUsage, setBossUsage] = useState<StudentBossUsageSummary | null>(null);
  const [difficultyUsage, setDifficultyUsage] = useState<StudentDifficultyUsage[]>([]);
  const [synergyPartners, setSynergyPartners] = useState<StudentAnalysisSynergyPartner[]>([]);
  const [scopeInfoOpen, setScopeInfoOpen] = useState(false);
  const scopeInfoRef = useRef<HTMLButtonElement>(null);
  const scopeInfoAnchorRef = useRef<HTMLDivElement>(null);

  const enrichRaidStatistics = useMemo(() => {
    return (stats: RaidStatistics[]): EnrichedRaidStatistics[] => {
      return stats
        .map((stat): EnrichedRaidStatistics | null => {
          const raid = allRaids.find(
            (currentRaid) =>
              currentRaid.raidType === stat.raid.raidType && currentRaid.jpSchedule?.seasonIndex === stat.raid.season,
          );
          if (!raid?.startAt || !raid.endAt) return null;
          if (Number.isNaN(getInstantTime(raid.startAt)) || Number.isNaN(getInstantTime(raid.endAt))) return null;

          const defenseTypeSet = raid.defenseTypeSets.find(
            ({ primaryDefenseType }) => primaryDefenseType === stat.raid.defenseType,
          );
          return {
            ...stat,
            raid: {
              raidType: raid.raidType as RaidType,
              seasonIndex: raid.seasonIndex,
              name: raid.raidBoss.name,
              ...("nameLanguage" in raid.raidBoss ? { nameLang: raid.raidBoss.nameLanguage } : {}),
              boss: raid.raidBoss.uid,
              jpSeasonIndex: stat.raid.season,
              startAt: raid.startAt,
              endAt: raid.endAt,
              terrain: raid.terrain as Terrain,
              defenseType: stat.raid.defenseType,
              difficulty: defenseTypeSet?.difficulty ?? null,
            },
          };
        })
        .filter((stat): stat is EnrichedRaidStatistics => stat !== null);
    };
  }, [allRaids]);

  const statistics = useMemo(() => enrichRaidStatistics(rawStatistics), [enrichRaidStatistics, rawStatistics]);
  const analysisScopeLookup = useMemo(() => buildStudentAnalysisScopeLookup({ allRaids }), [allRaids]);
  const myStudentTier = recruitedStudentTiers[student.studentVariant.primaryStudent.uid] ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: this state counter is the explicit retry trigger.
  useEffect(() => {
    let cancelled = false;
    const loadStatistics = async () => {
      setStatisticsLoading(true);
      setStatisticsFailed(false);
      try {
        const response = await fetchRaidStatisticsByStudent(student.uid);
        if (!cancelled) {
          setRawStatistics(response);
          setStatisticsFailed(false);
        }
      } catch {
        if (!cancelled) setStatisticsFailed(true);
      } finally {
        if (!cancelled) setStatisticsLoading(false);
      }
    };
    loadStatistics();
    return () => {
      cancelled = true;
    };
  }, [student.uid, statisticsAttempt]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: this state counter is the explicit retry trigger.
  useEffect(() => {
    let cancelled = false;
    const loadStudentAnalysis = async () => {
      try {
        setStudentAnalysisLoading(true);
        const response = await fetchStudentAnalysis({ studentUid: student.uid });
        if (cancelled) return;
        setAnalysisFailedAreas(getStudentAnalysisFailedAreas({ response, scopeLookup: analysisScopeLookup }));
        setBossUsage(aggregateBossUsage({ response, scopeLookup: analysisScopeLookup }));
        setDifficultyUsage(aggregateDifficultyUsage({ response }));
        setSynergyPartners(response.synergy);
      } catch {
        if (cancelled) return;
        setAnalysisFailedAreas({ bossUsage: true, difficultyUsage: true, synergy: true });
        setBossUsage(null);
        setDifficultyUsage([]);
        setSynergyPartners([]);
      } finally {
        if (!cancelled) setStudentAnalysisLoading(false);
      }
    };
    loadStudentAnalysis();
    return () => {
      cancelled = true;
    };
  }, [analysisScopeLookup, student.uid, studentAnalysisAttempt]);

  const listedStatistics = useMemo(() => {
    return statistics
      .filter((stat) => stat.slotsCount > 100)
      .sort((a, b) =>
        sort === "recent"
          ? compareInstantDesc(a.raid.startAt, b.raid.startAt)
          : compareInstantAsc(a.raid.startAt, b.raid.startAt),
      );
  }, [statistics, sort]);
  const raidSummary = useMemo(() => buildStudentRaidSummary({ statistics, language }), [statistics, language]);
  const raidInvestment = useMemo(
    () => buildStudentRaidInvestment({ statistics, myStudentTier }),
    [statistics, myStudentTier],
  );

  const statsState = statisticsLoading
    ? "loading"
    : statisticsFailed
      ? "failed"
      : rawStatistics.length === 0
        ? "empty"
        : null;
  // The parent's forms carry Korean names; a form the student list leaves out takes its representative's name.
  const forms = student.studentVariant.isMulticlass
    ? student.studentVariant.students.map((form) =>
        language === "ko"
          ? form
          : {
              ...form,
              name: (allStudents[form.uid] ?? allStudents[student.studentVariant.primaryStudent.uid])?.name ?? NAME_UNAVAILABLE[language],
            },
      )
    : [];
  const showMergedStatisticsNote = shouldShowMergedStatisticsNote({
    pageUid: student.uid,
    primaryUid: student.studentVariant.primaryStudent.uid,
    statistics: rawStatistics,
  });
  return (
    <section>
      <div
        ref={scopeInfoAnchorRef}
        className={`-mt-1.5 ${showMergedStatisticsNote ? "mb-0" : "mb-3"} flex min-h-8 items-center gap-0.5 text-[13px] leading-[1.43] text-v2-fg-secondary`}
      >
        <span>{t.scope}</span>
        <span className="relative -ml-1 inline-flex">
          <IconButton
            ref={scopeInfoRef}
            icon={InformationCircleIcon}
            label={t.scopeLabel}
            aria-haspopup="dialog"
            aria-expanded={scopeInfoOpen}
            onClick={() => setScopeInfoOpen((open) => !open)}
          />
          <Popover
            open={scopeInfoOpen}
            label={t.scopeLabel}
            onClose={() => setScopeInfoOpen(false)}
            returnFocusRef={scopeInfoRef}
            anchorRef={scopeInfoAnchorRef}
            className="w-72 p-5 max-sm:p-4 text-[13px] leading-[1.43] text-v2-fg data-[placement=below]:-mt-2 data-[placement=above]:mt-2"
          >
            {t.scopeDetail}
          </Popover>
        </span>
      </div>
      {showMergedStatisticsNote ? (
        <p className="-mt-1 mb-3 text-[13px] leading-[1.43] text-v2-fg-secondary">{t.mergedForms}</p>
      ) : null}
      {namesUnavailable ? <NamesUnavailableNotice className="mb-3" /> : null}
      {statsState ? (
        <StudentStatisticsState state={statsState} onRetry={() => setStatisticsAttempt((value) => value + 1)} />
      ) : (
        <>
          <StudentRaidUsageChart releaseAt={student.releaseAt} raids={allRaids} statistics={rawStatistics} />

          <div className="mt-6 grid gap-y-6 md:grid-cols-2 md:gap-x-4">
            <StudentRaidSummaryCard summary={raidSummary} />
            <StudentRaidInvestmentChart investment={raidInvestment} signedIn={signedIn} />
          </div>
          <div className="mt-6 grid gap-y-6 md:grid-cols-2 md:gap-x-4">
            <StudentBossUsageChart
              summary={bossUsage}
              loading={studentAnalysisLoading}
              failed={analysisFailedAreas.bossUsage}
              onRetry={() => setStudentAnalysisAttempt((value) => value + 1)}
            />
            <StudentDifficultyUsageChart
              rows={difficultyUsage}
              loading={studentAnalysisLoading}
              failed={analysisFailedAreas.difficultyUsage}
              onRetry={() => setStudentAnalysisAttempt((value) => value + 1)}
            />
          </div>
          <StudentSynergyPartners
            className="mt-6"
            partners={synergyPartners}
            loading={studentAnalysisLoading}
            failed={analysisFailedAreas.synergy}
            onRetry={() => setStudentAnalysisAttempt((value) => value + 1)}
            signedIn={signedIn}
            allStudents={allStudents}
            recruitedStudentTiers={recruitedStudentTiers}
          />

          <StudentRaidRecordList
            records={listedStatistics}
            showMore={raidShowMore}
            sortDirection={sort}
            onSortDirectionChange={setSort}
            onShowMoreChange={setRaidShowMore}
            forms={forms}
            currentStudentUid={student.uid}
          />
        </>
      )}
    </section>
  );
}
