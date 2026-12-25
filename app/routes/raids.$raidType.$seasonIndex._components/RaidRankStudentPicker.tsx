import { XMarkIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { TierFace, tierMeaning } from "~/components/v2/features/students/TierFace";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { RaidRankStudentFilter } from "~/domain/raid-rank-filter";
import { filterStudentByName } from "~/filters/student";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";

export type PickableStudent = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  altNames?: string[];
  tiers: number[];
};

const messages = defineMessages({
  ko: {
    placeholder: "학생 이름",
    add: (name: string) => `${name} 추가`,
    remove: (name: string) => `${name} 제거`,
    unknownStudent: "알 수 없는 학생",
    all: "전체",
  },
  en: {
    placeholder: "Student name",
    add: (name: string) => `Add ${name}`,
    remove: (name: string) => `Remove ${name}`,
    unknownStudent: "Unknown student",
    all: "All",
  },
});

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
  const language = useSiteLanguage();
  const text = messages[language];
  const [search, setSearch] = useState("");
  const results = useMemo(() => {
    const trimmed = search.trim();
    if (!trimmed) return [];
    return filterStudentByName(trimmed, students, RESULT_LIMIT, language);
  }, [language, search, students]);

  return (
    <div className="flex flex-col gap-2">
      <SearchInput value={search} onChange={setSearch} aria-label={label} placeholder={text.placeholder} />
      {results.length > 0 ? (
        <ul className="flex flex-col gap-0.5">
          {results.map((student) => (
            <li key={student.uid} className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  onSelect({ uid: student.uid, tiers: [] });
                  setSearch("");
                }}
                aria-label={text.add(student.name || text.unknownStudent)}
                className={cn(
                  "flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm text-v2-fg hover:bg-v2-hover v2-interaction-transition",
                  v2FocusRing,
                )}
              >
                <RoundStudentImage studentUid={student.uid} size={6} />
                <span lang={student.nameLanguage} className="min-w-0 flex-1 truncate">
                  {student.name || text.unknownStudent}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {selected.length > 0 ? (
        <ul className="flex flex-col divide-y divide-v2-divider">
          {selected.map(({ uid, tiers }) => {
            const student = students.find((candidate) => candidate.uid === uid);
            const name = student?.name || text.unknownStudent;
            return (
              <li key={uid} className="flex flex-col gap-1.5 py-1.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <RoundStudentImage studentUid={uid} size={6} />
                  <span lang={student?.nameLanguage} className="min-w-0 grow truncate text-sm font-medium text-v2-fg">
                    {name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(uid)}
                    aria-label={text.remove(name)}
                    className={cn(
                      "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                      v2FocusRing,
                    )}
                  >
                    <XMarkIcon className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <ToggleChip
                    pressed={tiers.length === 0}
                    onPressedChange={() => onSelect({ uid, tiers: [] })}
                    className="px-1.5"
                  >
                    {text.all}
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
                          ariaLabel={tierMeaning(tier, language)}
                          onPressedChange={() =>
                            onSelect({
                              uid,
                              tiers: pressed ? tiers.filter((item) => item !== tier) : [...tiers, tier],
                            })
                          }
                          className="px-1"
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
