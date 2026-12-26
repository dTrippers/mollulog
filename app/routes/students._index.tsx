import { useCallback, useEffect, useLayoutEffect, useMemo } from "react";
import { useLocation, useNavigationType, useOutletContext, useRevalidator } from "react-router";
import { DirectoryCard } from "~/components/v2/features/students/DirectoryCardLabel";
import { DirectoryGroupHeader } from "~/components/v2/features/students/DirectoryGroupHeader";
import { DirectoryViewerFailureNotice } from "~/components/v2/features/students/DirectoryViewerFailureNotice";
import { LoadFailureState } from "~/components/v2/features/students/LoadFailureState";
import { ResultSummary } from "~/components/v2/features/students/ResultSummary";
import { PageMain, PageToolbar } from "~/components/v2/layout";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { SortControl } from "~/components/v2/primitives/SortControl";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  groupStudentDirectoryStudents,
  type StudentDirectorySort,
  type StudentDirectorySortDirection,
} from "~/domain/student-directory";
import { messages } from "~/messages/students/directory";
import {
  getStudentDirectoryScrollContainer,
  getStudentDirectorySessionStorage,
  readStudentDirectoryScrollPosition,
  saveStudentDirectoryScrollPosition,
} from "./students._components/student-directory-scroll-state";
import type { StudentsPageContext } from "./students";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function Students() {
  const { results, students, listStatus, filterState, personalState, setFilterState, onRequestSignIn } =
    useOutletContext<StudentsPageContext>();
  const language = useSiteLanguage();
  const t = messages[language];
  const revalidator = useRevalidator();
  const location = useLocation();
  const navigationType = useNavigationType();
  useIsomorphicLayoutEffect(() => {
    if (navigationType !== "POP") {
      return;
    }
    const scrollTop = readStudentDirectoryScrollPosition(getStudentDirectorySessionStorage(), location.key);
    const container = getStudentDirectoryScrollContainer();
    if (scrollTop !== null && container) {
      container.scrollTop = scrollTop;
    }
  }, [location.key, navigationType]);
  const saveScrollPosition = () => {
    saveStudentDirectoryScrollPosition(
      getStudentDirectorySessionStorage(),
      location.key,
      getStudentDirectoryScrollContainer()?.scrollTop ?? 0,
    );
  };
  const groups = useMemo(
    () => groupStudentDirectoryStudents(results, filterState.groupBy, language),
    [filterState.groupBy, language, results],
  );
  const updateSearch = useCallback(
    (search: string) => setFilterState((current) => ({ ...current, search })),
    [setFilterState],
  );
  const updateSort = useCallback(
    (sort: StudentDirectorySort, direction: StudentDirectorySortDirection) =>
      setFilterState((current) => ({ ...current, sort, direction })),
    [setFilterState],
  );
  const wideLabels = language === "en" && (
    filterState.displayBy === "school" ||
    filterState.displayBy.startsWith("equipment") ||
    (filterState.displayBy === "sortValue" && filterState.sort === "school")
  );
  const listFailed = listStatus === "failed";

  return (
    <>
      <PageToolbar>
        <div data-student-directory-toolbar className="flex flex-wrap min-w-0 items-center gap-2 px-[var(--v2-gutter)] @min-[48rem]/page-available:px-0">
          <SearchInput
            value={filterState.search}
            onChange={updateSearch}
            disabled={listFailed}
            className={language === "en" ? "min-w-32 flex-1 sm:max-w-72" : "min-w-0 flex-1 sm:w-72 sm:flex-none"}
          />
          <div className="ml-auto shrink-0">
            <SortControl
              sort={filterState.sort}
              direction={filterState.direction}
              personalStatus={personalState.status}
              onChange={updateSort}
              onRequestSignIn={onRequestSignIn}
              disabled={listFailed}
            />
          </div>
        </div>
      </PageToolbar>
      <PageMain>
        <div onClickCapture={saveScrollPosition}>
          {listFailed ? (
            <LoadFailureState onRetry={() => revalidator.revalidate()} />
          ) : (
            <div className="space-y-4">
              {personalState.status === "failed" ? (
                <DirectoryViewerFailureNotice onRetry={() => revalidator.revalidate()} />
              ) : null}
              <ResultSummary students={students} state={filterState} count={results.length} onChange={setFilterState} />
              {results.length === 0 ? (
                <p className="text-sm text-v2-fg-secondary">{t.empty}</p>
              ) : (
                groups.map((group) => (
                  <section key={group.key} aria-label={group.label ?? t.list} className="space-y-2">
                    {group.label ? <DirectoryGroupHeader title={group.label} count={group.students.length} /> : null}
                    <div className={`flex flex-wrap gap-x-1 gap-y-4 sm:gap-x-2 ${wideLabels ? "max-sm:*:min-w-[4.25rem]" : ""}`}>
                      {group.students.map((student) => (
                        <DirectoryCard key={student.uid} student={student} state={filterState} personal={personalState} />
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          )}
        </div>
      </PageMain>
    </>
  );
}
