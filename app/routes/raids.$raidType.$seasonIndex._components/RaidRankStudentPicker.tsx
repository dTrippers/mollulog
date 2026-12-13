import { XMarkIcon } from "@heroicons/react/16/solid";
import hangul from "hangul-js";
import { useMemo, useState } from "react";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { TierFace, tierMeaning } from "~/components/v2/features/students/TierFace";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import type { RaidRankStudentFilter } from "~/domain/raid-rank-filter";
import { cn } from "~/lib/utils";

export type PickableStudent = { uid: string; name: string; tiers: number[] };

const RESULT_LIMIT = 6;

// Finds students of the season by name and keeps the chosen ones, each with the tiers it should match (none for any).
export function RaidRankStudentPicker({
  label,
  students,
  selected,
  onSelect,
  onRemove,
}: {
  label: string;
  students: PickableStudent[];
  selected: RaidRankStudentFilter[];
  onSelect: (student: RaidRankStudentFilter) => void;
  onRemove: (uid: string) => void;
}) {
  const [search, setSearch] = useState("");
  const results = useMemo(() => {
    const trimmed = search.trim();
    if (!trimmed) return [];
    return students.filter((student) => hangul.search(student.name, trimmed) >= 0).slice(0, RESULT_LIMIT);
  }, [search, students]);

  return (
    <div className="flex flex-col gap-2">
      <SearchInput value={search} onChange={setSearch} aria-label={label} placeholder="학생 이름" />
      {results.length > 0 ? (
        <ul className="grid grid-cols-6 gap-1.5">
          {results.map((student) => {
            const { name, variant } = splitVisibleStudentName(student.name);
            return (
              <li key={student.uid} className="min-w-0">
                <StudentThumb
                  studentUid={student.uid}
                  name={name}
                  variant={variant}
                  fluid
                  onOpen={() => {
                    onSelect({ uid: student.uid, tiers: [] });
                    setSearch("");
                  }}
                  openActionLabel={`${student.name} 추가`}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      {selected.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {selected.map(({ uid, tiers }) => {
            const student = students.find((candidate) => candidate.uid === uid);
            const name = student?.name ?? "알 수 없는 학생";
            return (
              <li key={uid} className="flex flex-col gap-1.5 rounded-md bg-v2-inset p-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-7 shrink-0">
                    <StudentThumb studentUid={uid} name={name} variant={null} fluid />
                  </span>
                  <span className="min-w-0 grow truncate text-sm font-medium text-v2-fg">{name}</span>
                  <button
                    type="button"
                    onClick={() => onRemove(uid)}
                    aria-label={`${name} 제거`}
                    className={cn(
                      "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                      v2FocusRing,
                    )}
                  >
                    <XMarkIcon className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <ToggleChip pressed={tiers.length === 0} onPressedChange={() => onSelect({ uid, tiers: [] })}>
                    전체
                  </ToggleChip>
                  {(student?.tiers ?? [])
                    .slice()
                    .sort((left, right) => left - right)
                    .map((tier) => {
                      const pressed = tiers.includes(tier);
                      return (
                        <ToggleChip
                          key={tier}
                          pressed={pressed}
                          ariaLabel={tierMeaning(tier)}
                          onPressedChange={() =>
                            onSelect({
                              uid,
                              tiers: pressed ? tiers.filter((item) => item !== tier) : [...tiers, tier],
                            })
                          }
                        >
                          <TierFace tier={tier} iconClassName="size-3" />
                        </ToggleChip>
                      );
                    })}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
