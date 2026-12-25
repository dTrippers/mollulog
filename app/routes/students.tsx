import {
  AdjustmentsHorizontalIcon,
  ChatBubbleLeftRightIcon,
  FunnelIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { useMemo } from "react";
import type { LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { Outlet, useLoaderData, useLocation, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DirectoryFilterPanel } from "~/components/v2/features/students/DirectoryFilterPanel";
import { Select } from "~/components/v2/primitives/Select";
import { AsideLinks, MobileActionBar, PageAside, PageHeader, PanelSheet, V2Page } from "~/components/v2/layout";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  filterAndSortStudentDirectory,
  getStudentDirectoryDisplayOptions,
  getStudentDirectoryGroupOptions,
  getStudentDirectoryVisibleState,
  type StudentDirectoryFilterState,
  type StudentDirectoryPersonalState,
} from "~/domain/student-directory";
import { getLogger, captureServerError } from "~/lib/observability.server";
import { useTrackGoogleAnalyticsSearch } from "~/lib/google-analytics-hooks";
import { defineMessages } from "~/lib/messages";
import { localizedPageLinks, metaSiteLanguage, socialMeta } from "~/lib/seo";
import { parseSiteAddress, withoutTrailingSlash } from "~/lib/site-language";
import { getStudentDirectoryStudents } from "~/models/student-directory";
import { loadStudentDirectoryPersonalState } from "~/views/student-directory";
import type { RootOutletContext } from "~/root";
import { readStudentDirectoryFilterStateFromCookie } from "./students._components/student-directory-cookie";
import { useStudentDirectoryFilterState } from "./students._components/use-student-directory-filter-state";

const messages = defineMessages({
  ko: {
    title: "학생부",
    documentTitle: "학생부 | 몰루로그",
    description: "블루 아카이브 학생들의 프로필, 스킬, 스탯, 성장도별 능력치와 총력전·대결전 통계를 확인해보세요.",
    recruitedStudents: "모집한 학생",
    filter: "필터",
    resultCount: (count: number) => `${count}명`,
    display: "표시 설정",
    displayShort: "표시",
    displayField: "표시할 정보",
    displayFieldLabel: "학생 카드에 표시할 정보",
    group: "묶어보기",
    groupLabel: "학생 묶어보기",
    reviews: "학생 평가 목록",
    reviewsShort: "평가",
  },
  en: {
    title: "Students",
    documentTitle: "Students | MolluLog",
    description:
      "Browse Blue Archive students: profiles, skills, stats at every growth stage, and Total Assault and Grand Assault statistics.",
    recruitedStudents: "Recruited Students",
    filter: "Filter",
    resultCount: (count: number) => (count === 1 ? "1 student" : `${count} students`),
    display: "Display settings",
    displayShort: "Display",
    displayField: "Show on cards",
    displayFieldLabel: "What to show on student cards",
    group: "Group by",
    groupLabel: "Group students by",
    reviews: "Student reviews",
    reviewsShort: "Reviews",
  },
});

export const STUDENT_FILTER_COOKIE_NAME = "mollulog_students_filter";
export const STUDENT_FILTER_COOKIE_PATH = "/";

// Only the directory page itself renders the student list, so the loader skips it on the other student pages.
function needsStudentDirectory(url: URL) {
  return isStudentDirectoryPath(parseSiteAddress(url.pathname).sitePath);
}

// A link inside the app can still lead to the address with a slash, which only a document request redirects.
function isStudentDirectoryPath(sitePath: string) {
  return withoutTrailingSlash(sitePath) === "/students";
}

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  if (!needsStudentDirectory(url)) {
    return {
      students: [],
      listStatus: "loaded" as const,
      filterState: readStudentDirectoryFilterStateFromCookie(
        request.headers.get("Cookie"),
        STUDENT_FILTER_COOKIE_NAME,
        [],
        parseSiteAddress(url.pathname).language,
      ),
      personalState: { status: "signed-out" } as StudentDirectoryPersonalState,
    };
  }

  const { env, ctx } = context.cloudflare;
  const { language } = parseSiteAddress(url.pathname);
  const logger = getLogger(env, ctx, { route: "students.loader" });
  const reportFailure = (operation: string, error: unknown) => {
    const errorContext = { route: "students.loader", operation };
    logger.error("Failed to load student directory data", error, errorContext);
    captureServerError(error, errorContext);
  };
  const [studentResult, userResult] = await Promise.all([
    getStudentDirectoryStudents(env, true, language).then(
      (students) => ({ status: "loaded" as const, students }),
      (error: unknown) => {
        reportFailure("student_list", error);
        return { status: "failed" as const, students: [] };
      },
    ),
    getActiveSensei(env, request, ctx).then(
      (user) => ({ status: "loaded" as const, user }),
      (error: unknown) => {
        reportFailure("auth", error);
        return { status: "failed" as const, user: null };
      },
    ),
  ]);
  const students = studentResult.status === "loaded" ? studentResult.students : [];
  const filterState = readStudentDirectoryFilterStateFromCookie(
    request.headers.get("Cookie"),
    STUDENT_FILTER_COOKIE_NAME,
    students,
    language,
  );
  let personalState: StudentDirectoryPersonalState;
  if (userResult.status === "failed") {
    personalState = { status: "failed" };
  } else if (userResult.user === null) {
    personalState = { status: "signed-out" };
  } else if (studentResult.status === "failed") {
    personalState = { status: "failed" };
  } else {
    const personalResult = await loadStudentDirectoryPersonalState(env, userResult.user.id, students);
    personalState = personalResult.state;
    if (personalResult.error !== undefined) reportFailure("personal_records", personalResult.error);
  }

  return {
    students,
    listStatus: studentResult.status,
    filterState,
    personalState,
  };
};

// Moving between a student page and the directory keeps this layout mounted, so the loader must run again to load or drop
// the list.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  needsStudentDirectory(currentUrl) !== needsStudentDirectory(nextUrl) || defaultShouldRevalidate;

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const { documentTitle: title, description } = messages[language];
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
    ...localizedPageLinks(location.pathname, language),
  ];
};

export default function StudentsLayout() {
  const { students, listStatus, filterState: initialState, personalState } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const { pathname } = useLocation();
  const { currentUsername } = useOutletContext<RootOutletContext>();
  const { showSignIn } = useSignIn();
  const [filterState, setFilterState] = useStudentDirectoryFilterState(
    STUDENT_FILTER_COOKIE_NAME,
    initialState,
    students,
    listStatus === "loaded",
    language,
  );
  const visibleState = useMemo(
    () => getStudentDirectoryVisibleState(filterState, personalState.status),
    [filterState, personalState.status],
  );
  const results = useMemo(
    () => filterAndSortStudentDirectory(students, visibleState, personalState, language),
    [students, visibleState, personalState, language],
  );
  useTrackGoogleAnalyticsSearch(visibleState.search, "students", results.length);

  if (!isStudentDirectoryPath(pathname)) return <Outlet />;

  const listFailed = listStatus === "failed";
  const recruitedLink = currentUsername
    ? { key: "recruited", title: t.recruitedStudents, Icon: UserGroupIcon, to: `/@${currentUsername}/students` }
    : { key: "recruited", title: t.recruitedStudents, Icon: UserGroupIcon, onClick: showSignIn };

  return (
    <V2Page width="wide">
      <PageHeader title={t.title} />
      <Outlet
        context={
          {
            students,
            results,
            listStatus,
            filterState: visibleState,
            setFilterState,
            personalState,
            onRequestSignIn: showSignIn,
          } satisfies StudentsPageContext
        }
      />
      <PageAside>
        <PanelSheet
          key={`student-directory-filter-${listFailed ? "list-failed" : "list-loaded"}`}
          panelId="student-directory-filter"
          title={t.filter}
          sheetDescription={listFailed ? undefined : t.resultCount(results.length)}
          Icon={FunnelIcon}
          disabled={listFailed}
        >
          <DirectoryFilterPanel
            students={students}
            state={visibleState}
            personalStatus={personalState.status}
            onChange={setFilterState}
            onRequestSignIn={showSignIn}
          />
        </PanelSheet>
        <PanelSheet
          key={`student-directory-display-${listFailed ? "list-failed" : "list-loaded"}`}
          panelId="student-directory-display"
          title={t.display}
          Icon={AdjustmentsHorizontalIcon}
          collapsible
          disabled={listFailed}
        >
          <div className="space-y-2">
            <div className="flex min-h-v2-row-min items-center justify-between gap-3">
              <span className="text-sm text-v2-fg-secondary">{t.displayField}</span>
              <Select
                label={t.displayFieldLabel}
                value={visibleState.displayBy}
                options={getStudentDirectoryDisplayOptions(language)}
                onChange={(displayBy) => setFilterState((current) => ({ ...current, displayBy }))}
              />
            </div>
            <div className="flex min-h-v2-row-min items-center justify-between gap-3">
              <span className="text-sm text-v2-fg-secondary">{t.group}</span>
              <Select
                label={t.groupLabel}
                value={visibleState.groupBy}
                options={getStudentDirectoryGroupOptions(language)}
                onChange={(groupBy) => setFilterState((current) => ({ ...current, groupBy }))}
              />
            </div>
          </div>
        </PanelSheet>
        <AsideLinks
          items={[
            recruitedLink,
            {
              key: "student-reviews",
              title: t.reviews,
              Icon: ChatBubbleLeftRightIcon,
              to: "/community?type=student_review",
            },
          ]}
        />
      </PageAside>
      <MobileActionBar
        links={[
          currentUsername
            ? {
                key: "recruited",
                title: t.recruitedStudents,
                shortTitle: t.recruitedStudents,
                Icon: UserGroupIcon,
                to: `/@${currentUsername}/students`,
              }
            : {
                key: "recruited",
                title: t.recruitedStudents,
                shortTitle: t.recruitedStudents,
                Icon: UserGroupIcon,
                onClick: showSignIn,
              },
          {
            key: "student-reviews",
            title: t.reviews,
            shortTitle: t.reviewsShort,
            Icon: ChatBubbleLeftRightIcon,
            to: "/community?type=student_review",
          },
        ]}
        panels={[
          { panelId: "student-directory-filter", title: t.filter, Icon: FunnelIcon, disabled: listFailed },
          {
            panelId: "student-directory-display",
            title: t.displayShort,
            shortTitle: t.displayShort,
            Icon: AdjustmentsHorizontalIcon,
            disabled: listFailed,
          },
        ]}
      />
    </V2Page>
  );
}

export type StudentsPageContext = {
  students: Awaited<ReturnType<typeof loader>>["students"];
  results: Awaited<ReturnType<typeof loader>>["students"];
  listStatus: "loaded" | "failed";
  filterState: StudentDirectoryFilterState;
  setFilterState: ReturnType<typeof useStudentDirectoryFilterState>[1];
  personalState: StudentDirectoryPersonalState;
  onRequestSignIn: () => void;
};
