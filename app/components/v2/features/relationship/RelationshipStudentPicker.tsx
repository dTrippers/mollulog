import { HeartIcon } from "@heroicons/react/16/solid";
import hangul from "hangul-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { SearchInput } from "../../primitives/SearchInput";
import { splitVisibleStudentName } from "../students/split-student-name";
import { StudentThumb } from "../students/StudentThumb";

export type RelationshipStudent = {
  uid: string;
  // The visible name with its variant, such as 호시노(무장).
  name: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  /** Other names search finds the student by. */
  searchNames?: string[];
  currentLevel: number | null;
  order: number;
  hasSavedState: boolean;
};

const messages = defineMessages({
  ko: {
    search: "학생 이름으로 찾기",
    placeholder: "이름으로 찾기...",
    rank: "인연 랭크 ",
    noRank: "랭크 미입력",
    noResults: "검색 결과가 없어요",
    startBySearching: "학생 이름을 검색해서 계산을 시작해보세요.",
  },
  en: {
    search: "Find a student by name",
    placeholder: "Find by name...",
    rank: "Relationship Rank ",
    noRank: "No rank entered",
    noResults: "No results.",
    startBySearching: "Search for a student to start calculating.",
  },
});

/** Whether one of a student's names holds the search text, by Korean letters as they are typed. */
export function matchesStudentName(student: { name: string; searchNames?: string[] }, query: string): boolean {
  const search = query.toLowerCase();
  return [student.name, ...(student.searchNames ?? [])].some((name) => hangul.search(name.toLowerCase(), search) >= 0);
}

function sortByLevel(students: RelationshipStudent[]): RelationshipStudent[] {
  return [...students].sort((a, b) => (b.currentLevel ?? 0) - (a.currentLevel ?? 0) || a.order - b.order);
}

// In the Aside the list scrolls under the search field at a capped height, like the gift list of the other tab, so many
// saved students do not stretch the page. On stacked layouts the sheet or the page scrolls instead.
// Without a search, the list holds the students with saved ranks. With one, it searches every student by name.
// `showAllWhenNoneSaved` lists every student while nothing is saved yet, for the screen where the list is the whole page.
export function RelationshipStudentPicker({
  students,
  selectedStudentUid,
  nullableSemantics,
  showAllWhenNoneSaved = false,
  onSelectStudentUid,
}: {
  students: RelationshipStudent[];
  selectedStudentUid: string | null;
  nullableSemantics: boolean;
  showAllWhenNoneSaved?: boolean;
  onSelectStudentUid: (studentUid: string) => void;
}) {
  const t = messages[useSiteLanguage()];
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim();
  const visibleStudents = useMemo(() => {
    if (normalizedQuery) {
      return sortByLevel(students.filter((student) => matchesStudentName(student, normalizedQuery)));
    }
    const savedStudents = students.filter((student) =>
      nullableSemantics ? student.hasSavedState : student.currentLevel !== null,
    );
    return sortByLevel(savedStudents.length === 0 && showAllWhenNoneSaved ? students : savedStudents);
  }, [normalizedQuery, nullableSemantics, showAllWhenNoneSaved, students]);

  // A new search starts at its first result. Without one, the chosen student's row is brought into the capped list, for a
  // page opened on a student far down the list. Only the list scrolls, never the page.
  const listRef = useRef<HTMLUListElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the chosen student is read from the rendered rows.
  useEffect(() => {
    const list = listRef.current;
    if (!list || list.scrollHeight <= list.clientHeight) return;
    if (normalizedQuery) {
      list.scrollTop = 0;
      return;
    }
    const row = list.querySelector('[aria-current="true"]');
    if (!row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < listRect.top || rowRect.bottom > listRect.bottom) {
      list.scrollTop += rowRect.top - listRect.top - (list.clientHeight - rowRect.height) / 2;
    }
  }, [normalizedQuery, selectedStudentUid]);

  return (
    <div className="min-w-0">
      <SearchInput value={query} onChange={setQuery} aria-label={t.search} placeholder={t.placeholder} />
      <ul
        ref={listRef}
        // `relative` keeps the rows' screen-reader-only text inside the capped list, or it would stretch the Aside. The
        // capped list clips what leaves its box, so its padding keeps room for a row's focus ring.
        className="relative mt-2 flex flex-col gap-v2-list-gap @min-[48rem]/page-available:-mx-1 @min-[48rem]/page-available:mt-1 @min-[48rem]/page-available:max-h-[28rem] @min-[48rem]/page-available:overflow-y-auto @min-[48rem]/page-available:p-1"
      >
        {visibleStudents.map((student) => {
          const selected = student.uid === selectedStudentUid;
          const { name, variant } = splitVisibleStudentName(student.name);
          return (
            <li key={student.uid}>
              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => onSelectStudentUid(student.uid)}
                className={cn(
                  "flex min-h-v2-row-min w-full min-w-0 cursor-pointer items-center gap-v2-media-gap rounded-md px-v2-row-x py-v2-row-y text-left text-v2-fg v2-interaction-transition",
                  selected ? "bg-v2-inset" : "hover:bg-v2-hover",
                  v2FocusRing,
                )}
              >
                <StudentThumb
                  studentUid={student.uid}
                  name={name}
                  nameLanguage={student.nameLanguage}
                  variant={variant}
                  small
                  showCaption={false}
                />
                <span
                  className={cn("min-w-0 flex-1 truncate text-sm", selected ? "font-semibold" : "font-normal")}
                  lang={student.nameLanguage}
                >
                  {student.name}
                </span>
                {student.currentLevel != null ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm tabular-nums text-v2-fg-secondary">
                    <HeartIcon aria-hidden="true" className="size-3.5 text-v2-relationship" />
                    <span className="sr-only">{t.rank}</span>
                    {student.currentLevel}
                  </span>
                ) : (
                  <span className="sr-only">{t.noRank}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {visibleStudents.length === 0 ? (
        <p className="px-2 py-4 text-center text-sm text-v2-fg-tertiary">
          {normalizedQuery ? t.noResults : t.startBySearching}
        </p>
      ) : null}
    </div>
  );
}
