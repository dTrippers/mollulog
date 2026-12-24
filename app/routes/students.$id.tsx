import {
  BookOpenIcon,
  ChartBarIcon,
  ChatBubbleOvalLeftIcon,
  InformationCircleIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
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
import { isStudentNotFoundError } from "~/lib/baql/errors";
import { toUtcIso } from "~/lib/date-time";
import { routeError } from "~/lib/http-errors";
import { getLogger } from "~/lib/observability.server";
import { canonicalLink, socialMeta } from "~/lib/seo";
import { positionLocale, schoolNameLocale, tacticRoleLocale } from "~/locales/ko";
import { getStudentHeader } from "~/models/student";
import { formatStudentFullName } from "~/models/student-name";
import type { TimelineContent } from "~/models/timeline-content";
import { findEventsForRecruitmentStudent, groupTimelineContentsByRecruitmentGroupUid } from "~/models/timeline-content";
import { StudentDetailErrorBoundary } from "./students.$id._components/StudentDetailErrorBoundary";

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

export const loader = async ({ params, context }: LoaderFunctionArgs) => {
  const uid = params.id;
  if (!uid) {
    throw routeError(404, "student.not_found", "해당하는 학생 정보가 없어요");
  }
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, {
    route: "students.$id.loader",
    studentUid: uid,
  });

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

  return {
    student: {
      ...student,
      releaseAt: student.releaseAt ? toUtcIso(student.releaseAt) : null,
    },
  };
};

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  if (!data) {
    return [{ title: "학생 정보 | 몰루로그" }];
  }

  const { student } = data;
  const studentFullName = formatStudentFullName(student);
  const title = `${studentFullName} - 블루 아카이브 학생 스킬·평가·통계`;
  const description = `블루 아카이브 ${student.name}의 프로필, 스킬, 성장도별 능력치와 총력전·대결전 통계 및 평가를 확인해보세요.`;
  return [
    { title: `${title} | 몰루로그` },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname }),
    canonicalLink(location.pathname),
  ];
};

export const ErrorBoundary = StudentDetailErrorBoundary;

export type StudentDetailPageContext = Awaited<ReturnType<typeof loader>>;

export default function StudentDetailPage() {
  const loaderData = useLoaderData<typeof loader>();
  const { pathname } = useLocation();
  const { student } = loaderData;
  const title = (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-[10px] gap-y-1">
      <span className="break-words">{student.name}</span>
      <StudentFormSwitch student={student} />
    </span>
  );
  const fullName = formatStudentFullName(student);
  const headerMeta = (
    <div className="flex min-w-0 flex-col gap-1">
      <p>{[schoolNameLocale[student.school], student.catalog?.profile.schoolYear].filter(Boolean).join(" · ")}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <AttributeStripes attackType={student.attackType} defenseType={student.defenseType} role={student.role} />
        <span className="text-xs text-v2-fg-secondary">
          {positionLocale[student.position]} · {tacticRoleLocale[student.tacticRole]}
        </span>
      </div>
      {student.catalog?.terrainAdaptations ? (
        <TerrainRanks terrainAdaptations={student.catalog.terrainAdaptations} />
      ) : null}
    </div>
  );
  const header = {
    title,
    back: { title: "학생 목록", to: "/students" },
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
  const videoLink = { key: "scanner", title: "영상 인식기", Icon: VideoCameraIcon, to: "/scanner/student" };
  const mobileLinks = [
    ...(schaleDbLink ? [{ ...schaleDbLink, shortTitle: "SchaleDB" }] : []),
    { ...videoLink, shortTitle: "인식기" },
  ];

  return (
    <V2Page width="reading-columns">
      <div className="contents max-md:[&_.v2-header]:-mt-1.5 md:[&_.v2-header]:-translate-y-6 md:[&_.v2-header]:-mb-[23px] md:[&_.v2-header_h1]:!leading-[1.4]">
        <PageHeader {...header} stackedOnly />
      </div>
      <PageStackedSummary>
        <StudentProfileFacts student={student} compact standing={{ uid: student.uid, name: fullName }} />
      </PageStackedSummary>
      <PageToolbar>
        <ScreenTabs
          items={[
            {
              key: "info",
              text: "학생 정보",
              Icon: InformationCircleIcon,
              link: `/students/${student.uid}`,
              active: pathname === `/students/${student.uid}`,
            },
            {
              key: "stats",
              text: "편성/통계",
              Icon: ChartBarIcon,
              link: `/students/${student.uid}/statistics`,
              active: pathname === `/students/${student.uid}/statistics`,
            },
            {
              key: "gradings",
              text: "평가",
              Icon: ChatBubbleOvalLeftIcon,
              link: `/students/${student.uid}/gradings`,
              active: pathname === `/students/${student.uid}/gradings` || pathname === `/students/${student.uid}/grade`,
            },
          ]}
        />
      </PageToolbar>
      <PageAside>
        <PageAsideHeader {...header} />
        <StudentProfileFacts student={student} standing={{ uid: student.uid, name: fullName }} />
        <AsideLinks items={[...(schaleDbLink ? [schaleDbLink] : []), videoLink]} />
      </PageAside>
      <MobileActionBar links={pathname.endsWith("/grade") ? [] : mobileLinks} />
      <PageMain>
        <Outlet context={loaderData satisfies StudentDetailPageContext} />
      </PageMain>
    </V2Page>
  );
}
