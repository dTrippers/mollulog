import {
  BookOpenIcon,
  ChartBarIcon,
  ChatBubbleOvalLeftIcon,
  InformationCircleIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import type { LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { Outlet, useLoaderData, useLocation } from "react-router";
import { AttributeStripes } from "~/components/v2/features/students/AttributeStripes";
import { StudentFormSwitch } from "~/components/v2/features/students/StudentFormSwitch";
import { StudentProfileFacts } from "~/components/v2/features/students/StudentProfileFacts";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { TerrainRanks } from "~/components/v2/features/students/TerrainRanks";
import {
  AsideLinks,
  MobileActionBar,
  PageAside,
  PageAsideHeader,
  PageHeader,
  PageMain,
  PageStackedSummary,
  PageToolbar,
  ScreenTabs,
  V2Page,
} from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type EnglishStudentHeader, englishName, localizeStudentHeader } from "~/domain/student-english-texts";
import { isStudentNotFoundError } from "~/lib/baql/errors";
import { toUtcIso } from "~/lib/date-time";
import { routeError } from "~/lib/http-errors";
import { getLogger } from "~/lib/observability.server";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { isSitePathReady, parseSiteAddress } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { schoolNameLocale } from "~/locales/ko";
import { getStudentHeader } from "~/models/student";
import { getEnglishStudentHeader } from "~/models/student-english.server";
import { formatStudentFullName } from "~/models/student-name";
import type { TimelineContent } from "~/models/timeline-content";
import { findEventsForRecruitmentStudent, groupTimelineContentsByRecruitmentGroupUid } from "~/models/timeline-content";
import { StudentDetailErrorBoundary } from "./students.$id._components/StudentDetailErrorBoundary";

const messages = defineMessages({
  ko: {
    list: "학생 목록",
    scanner: "영상 인식기",
    scannerShort: "인식기",
    info: "학생 정보",
    statistics: "편성/통계",
    gradings: "평가",
    fallbackTitle: "학생 정보",
    title: (fullName: string) => `${fullName} - 블루 아카이브 학생 스킬·평가·통계`,
    description: (name: string) =>
      `블루 아카이브 ${name}의 프로필, 스킬, 성장도별 능력치와 총력전·대결전 통계 및 평가를 확인해보세요.`,
  },
  en: {
    list: "Students",
    scanner: "Game Screen Scanner",
    scannerShort: "Scanner",
    info: "Info",
    statistics: "Usage Stats",
    gradings: "Reviews",
    fallbackTitle: "Student Info",
    title: (fullName: string) => `${fullName} - Blue Archive Student Skills, Reviews & Stats`,
    description: (name: string) =>
      `Check ${name}'s Blue Archive profile, skills, stats by growth level, reviews, and Total Assault and Grand Assault usage on the Japanese server.`,
  },
});

/**
 * Restricts the events shown on a student's page to the ones actually listing that student,
 * since a recruitment group can be shared by multiple events (e.g. a rerun and its permanent
 * counterpart) that each only feature a subset of the group's students.
 *
 * `recruitmentGroupUids` are the groups whose GL banners have the student (`getStudentRecruitmentGroupUids`), as a
 * featured student or a select-banner candidate, so their pages are pickup pages. `extraPages` are the other pages
 * that show the student, each with whether the student is a pickup there: the timeline contents whose
 * `timeline_content_recruitment_groups` row lists the student as "픽업 외 모집 가능" (whatever the content's student
 * limit), and the pages of `readStudentRecruitmentPages`. Each must be in `timelineContents`, or the read is
 * inconsistent and this throws. A page is listed once, and is a pickup page when any of its appearances is.
 */
export function getStudentRelevantTimelineContents(
  timelineContents: TimelineContent[],
  recruitmentGroupUids: string[],
  studentUid: string,
  extraPages: readonly { timelineContentUid: string; pickup: boolean }[],
): { content: TimelineContent; pickup: boolean }[] {
  const timelineContentsByGroupUid = groupTimelineContentsByRecruitmentGroupUid(timelineContents);
  const timelineContentsByUid = new Map(timelineContents.map((content) => [content.uid, content]));
  const appearances = [
    ...recruitmentGroupUids.flatMap((groupUid) =>
      findEventsForRecruitmentStudent(timelineContentsByGroupUid.get(groupUid) ?? [], studentUid).map((content) => ({
        content,
        pickup: true,
      })),
    ),
    ...extraPages.map(({ timelineContentUid, pickup }) => {
      const content = timelineContentsByUid.get(timelineContentUid);
      if (!content) {
        throw new Error(
          `timeline content ${timelineContentUid} lists student ${studentUid} but was not read with its group`,
        );
      }
      return { content, pickup };
    }),
  ];

  const byUid = new Map<string, { content: TimelineContent; pickup: boolean }>();
  for (const appearance of appearances) {
    const seen = byUid.get(appearance.content.uid);
    if (seen) {
      seen.pickup ||= appearance.pickup;
    } else {
      byUid.set(appearance.content.uid, { ...appearance });
    }
  }
  return [...byUid.values()];
}

// Under `/en` a Korean screen of this layout stays up without the English texts, so an English screen opened from it
// reads them again.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) => {
  const next = parseSiteAddress(nextUrl.pathname);
  return (
    defaultShouldRevalidate ||
    (next.language === "en" &&
      isSitePathReady(next.sitePath, "en") &&
      !isSitePathReady(parseSiteAddress(currentUrl.pathname).sitePath, "en"))
  );
};

export const loader = async ({ params, context, request }: LoaderFunctionArgs) => {
  const uid = params.id;
  if (!uid) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, {
    route: "students.$id.loader",
    studentUid: uid,
  });
  // The English texts follow the language of the address, whichever of its screens is open.
  const address = parseSiteAddress(new URL(request.url).pathname);
  const englishPromise =
    address.language === "en"
      ? getEnglishStudentHeader(env, uid).catch((error: unknown) => ({ error }))
      : Promise.resolve(null);

  let student: Awaited<ReturnType<typeof getStudentHeader>>;
  try {
    student = await getStudentHeader(env, uid);
  } catch (error) {
    logger.error("Failed to load student header", error);
    if (isStudentNotFoundError(error)) {
      throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
    }
    throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
  }

  if (student === undefined) {
    logger.error("Failed to load student header without response data");
    throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
  }
  if (!student) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }

  let english: EnglishStudentHeader | null = null;
  const englishResult = await englishPromise;
  if (englishResult && "error" in englishResult) {
    logger.error("Failed to load English student header", englishResult.error);
    // A screen that is still in Korean shows none of these texts, so it stays.
    if (isSitePathReady(address.sitePath.replace(/\.data$/, ""), "en")) {
      throw routeError(500, "student.load_failed", "학생 정보를 불러오지 못했어요");
    }
  } else {
    english = englishResult;
  }

  return {
    student: {
      ...student,
      releaseAt: student.releaseAt ? toUtcIso(student.releaseAt) : null,
    },
    english,
  };
};

export const meta: MetaFunction<typeof loader> = ({ data, location, matches }) => {
  const addressLanguage = metaSiteLanguage(matches);
  const language = isSitePathReady(location.pathname, addressLanguage) ? addressLanguage : "ko";
  const t = messages[language];
  if (!data) {
    return [{ title: `${t.fallbackTitle} | ${SITE_NAMES[language]}` }];
  }

  const { student, english } = data;
  const names =
    language === "en"
      ? { fullName: englishName(english?.name).name, name: englishName(english?.name).name }
      : { fullName: formatStudentFullName(student), name: student.name };
  const title = t.title(names.fullName);
  const description = t.description(names.name);
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export const ErrorBoundary = StudentDetailErrorBoundary;

export type StudentDetailPageContext = Awaited<ReturnType<typeof loader>>;

export default function StudentDetailPage() {
  const loaderData = useLoaderData<typeof loader>();
  const { pathname } = useLocation();
  const language = useSiteLanguage();
  const t = messages[language];
  if (language === "en" && !loaderData.english) return <StudentDetailErrorBoundary />;

  const localized =
    language === "en" && loaderData.english
      ? localizeStudentHeader(loaderData.student, loaderData.english)
      : null;
  const student = localized?.student ?? loaderData.student;
  const languages = localized?.languages;
  // The English site shows the given name alone, as the student list does.
  const fullName = language === "en" ? student.name : formatStudentFullName(student);
  const title = (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-[10px] gap-y-1">
      <span className="break-words" lang={languages?.name}>{student.name}</span>
      <StudentFormSwitch student={student} />
    </span>
  );
  const school = language === "en" ? gameTerms.en.schoolShort[student.school] : schoolNameLocale[student.school];
  const schoolYear = student.catalog?.profile.schoolYear;
  const headerMeta = (
    <div className="flex min-w-0 flex-col gap-1">
      {languages?.schoolYear ? (
        <p>
          {school} · <span lang={languages.schoolYear}>{schoolYear}</span>
        </p>
      ) : (
        <p>{[school, schoolYear].filter(Boolean).join(" · ")}</p>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <AttributeStripes attackType={student.attackType} defenseType={student.defenseType} role={student.role} />
        <span className="text-xs text-v2-fg-secondary">
          {gameTerms[language].position[student.position]} · {gameTerms[language].tacticRole[student.tacticRole]}
        </span>
      </div>
      {student.catalog?.terrainAdaptations ? (
        <TerrainRanks terrainAdaptations={student.catalog.terrainAdaptations} />
      ) : null}
    </div>
  );
  const header = {
    title,
    back: { title: t.list, to: "/students" },
    media: <StudentThumb studentUid={student.uid} name={fullName} variant={null} showCaption={false} headerPortrait portraitAlt={fullName} />,
    meta: headerMeta,
  };
  const schaleDbLink = student.schaleDbId
    ? {
        key: "schale-db",
        title: "Schale DB",
        Icon: BookOpenIcon,
        to: `https://schaledb.com/student/${student.schaleDbId}`,
      }
    : null;
  const videoLink = { key: "scanner", title: t.scanner, Icon: VideoCameraIcon, to: "/scanner/student" };
  const mobileLinks = [
    ...(schaleDbLink ? [{ ...schaleDbLink, shortTitle: "SchaleDB" }] : []),
    { ...videoLink, shortTitle: t.scannerShort },
  ];
  const standing = { uid: student.uid, name: fullName };

  return (
    <V2Page width="reading-columns">
      <div className="contents max-md:[&_.v2-header]:-mt-1.5 md:[&_.v2-header]:-translate-y-6 md:[&_.v2-header]:-mb-[23px] md:[&_.v2-header_h1]:!leading-[1.4]">
        <PageHeader {...header} stackedOnly />
      </div>
      <PageStackedSummary>
        <StudentProfileFacts student={student} languages={languages} compact standing={standing} />
      </PageStackedSummary>
      <PageToolbar>
        <ScreenTabs
          items={[
            {
              key: "info",
              text: t.info,
              Icon: InformationCircleIcon,
              link: `/students/${student.uid}`,
              active: pathname === `/students/${student.uid}`,
            },
            {
              key: "stats",
              text: t.statistics,
              Icon: ChartBarIcon,
              link: `/students/${student.uid}/statistics`,
              active: pathname === `/students/${student.uid}/statistics`,
            },
            {
              key: "gradings",
              text: t.gradings,
              Icon: ChatBubbleOvalLeftIcon,
              link: `/students/${student.uid}/gradings`,
              active: pathname === `/students/${student.uid}/gradings` || pathname === `/students/${student.uid}/grade`,
            },
          ]}
        />
      </PageToolbar>
      <PageAside>
        <PageAsideHeader {...header} />
        <StudentProfileFacts student={student} languages={languages} standing={standing} />
        <AsideLinks items={[...(schaleDbLink ? [schaleDbLink] : []), videoLink]} />
      </PageAside>
      <MobileActionBar links={pathname.endsWith("/grade") ? [] : mobileLinks} />
      <PageMain>
        <Outlet context={loaderData satisfies StudentDetailPageContext} />
      </PageMain>
    </V2Page>
  );
}
