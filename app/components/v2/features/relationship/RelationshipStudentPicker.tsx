import { HeartIcon } from "@heroicons/react/16/solid";
import hangul from "hangul-js";
import { useMemo, useState } from "react";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { SearchInput } from "../../primitives/SearchInput";
import { splitVisibleStudentName } from "../students/split-student-name";
import { StudentThumb } from "../students/StudentThumb";

export type RelationshipStudent = {
  uid: string;
  // The visible name with its variant, such as 호시노(무장).
  name: string;
  currentLevel: number | null;
  order: number;
  hasSavedState: boolean;
};

function sortByLevel(students: RelationshipStudent[]): RelationshipStudent[] {
  return [...students].sort((a, b) => (b.currentLevel ?? 0) - (a.currentLevel ?? 0) || a.order - b.order);
}

// Without a search, the list holds the students with saved ranks. With one, it searches every student by name.
// `showAllStudents` lists every student without a search, for the screen where no student is chosen yet.
export function RelationshipStudentPicker({
  students,
  selectedStudentUid,
  nullableSemantics,
  showAllStudents = false,
  onSelectStudentUid,
}: {
  students: RelationshipStudent[];
  selectedStudentUid: string | null;
  nullableSemantics: boolean;
  showAllStudents?: boolean;
  onSelectStudentUid: (studentUid: string) => void;
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim();
  const visibleStudents = useMemo(() => {
    if (normalizedQuery) {
      return sortByLevel(students.filter((student) => hangul.search(student.name, normalizedQuery) >= 0));
    }
    if (showAllStudents) return sortByLevel(students);
    return sortByLevel(
      students.filter((student) => (nullableSemantics ? student.hasSavedState : student.currentLevel !== null)),
    );
  }, [normalizedQuery, nullableSemantics, showAllStudents, students]);

  return (
    <div className="min-w-0">
      <SearchInput value={query} onChange={setQuery} aria-label="학생 이름으로 찾기" placeholder="이름으로 찾기..." />
      <ul className="mt-2 flex flex-col gap-v2-list-gap">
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
                <StudentThumb studentUid={student.uid} name={name} variant={variant} small showCaption={false} />
                <span className={cn("min-w-0 flex-1 truncate text-sm", selected ? "font-semibold" : "font-normal")}>
                  {student.name}
                </span>
                {student.currentLevel != null ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm tabular-nums text-v2-fg-secondary">
                    <HeartIcon aria-hidden="true" className="size-3.5 text-v2-relationship" />
                    <span className="sr-only">인연 랭크 </span>
                    {student.currentLevel}
                  </span>
                ) : (
                  <span className="sr-only">랭크 미입력</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {visibleStudents.length === 0 ? (
        <p className="px-2 py-4 text-center text-sm text-v2-fg-tertiary">
          {normalizedQuery ? "검색 결과가 없어요" : "학생 이름을 검색해서 계산을 시작해보세요."}
        </p>
      ) : null}
    </div>
  );
}
