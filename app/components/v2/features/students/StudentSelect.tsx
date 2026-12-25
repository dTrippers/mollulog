import { CheckIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import { type KeyboardEvent, useCallback, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { filterStudentByName } from "~/filters/student";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { formatVisibleName } from "~/models/student-name";
import { v2FocusRing } from "../../layout/styles";
import { v2FieldControlClassName } from "../../primitives/field-control-style";
import { Popover } from "../../primitives/Popover";
import { SearchInput } from "../../primitives/SearchInput";
import { RoundStudentImage } from "./RoundStudentImage";
import { splitVisibleStudentName } from "./split-student-name";

const messages = defineMessages({
  ko: {
    searchPlaceholder: "학생 이름으로 검색",
    dialog: "학생 선택",
    search: "학생 이름 검색",
    list: "학생",
    noResults: "검색 결과가 없어요",
  },
  en: {
    searchPlaceholder: "Search by student name",
    dialog: "Select a student",
    search: "Search by student name",
    list: "Students",
    noResults: "No results.",
  },
});

export type StudentSelectStudent = {
  uid: string;
  // The full name, with the variant in parentheses as BAQL writes it.
  name: string;
  // The language of the name where it is not the page's.
  nameLang?: GameTextLanguage;
  // Other names the search finds the student by.
  altNames?: string[];
};

export type StudentSelectProps = {
  // Names the hidden input that carries the chosen student's uid. It is empty while no student is chosen.
  name: string;
  students: readonly StudentSelectStudent[];
  defaultValue?: string | null;
  placeholder: string;
  searchPlaceholder?: string;
  // The trigger's id and the aria props `FormField` passes to its control.
  id?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  onChange?: (uid: string) => void;
};

function StudentName({ name, lang, className }: { name: string; lang?: string; className?: string }) {
  const { name: main, variant } = splitVisibleStudentName(name);
  return (
    <span className={cn("min-w-0 truncate", className)} lang={lang}>
      {main}
      {variant ? <span className="ml-1.5 text-xs text-v2-fg-tertiary">{variant}</span> : null}
    </span>
  );
}

// A single-student select for a form. The trigger shows the chosen student's portrait, name and variant; its list is
// searchable by name or alias, including Hangul initial consonants, and works with the arrow keys. The chosen uid travels in a
// hidden input. There is no way to clear the choice here.
export function StudentSelect({
  name,
  students,
  defaultValue,
  placeholder,
  searchPlaceholder,
  id,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  onChange,
}: StudentSelectProps) {
  const language = useSiteLanguage();
  const text = messages[language];
  const triggerRef = useRef<HTMLButtonElement>(null);
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedUid, setSelectedUid] = useState<string | null>(() =>
    defaultValue && students.some((student) => student.uid === defaultValue) ? defaultValue : null,
  );
  const selected = students.find((student) => student.uid === selectedUid) ?? null;
  // The name on screen can differ from the stored one (시로코*테러 reads 시로코(테러)), so the search covers both.
  const searchable = useMemo(
    () =>
      students.map((student) => ({
        ...student,
        altNames: [formatVisibleName(student.name), ...(student.altNames ?? [])],
      })),
    [students],
  );
  const matches = useMemo(() => {
    const trimmed = query.trim();
    return trimmed ? filterStudentByName(trimmed, searchable, undefined, language) : searchable;
  }, [searchable, query, language]);
  const selectedIsListed = matches.some((student) => student.uid === selectedUid);
  // The search field takes focus once, when the panel mounts. The popover leaves focus to its own content.
  const focusSearch = useCallback((node: HTMLDivElement | null) => {
    node?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const choose = (uid: string) => {
    setSelectedUid(uid);
    onChange?.(uid);
    close();
    triggerRef.current?.focus();
  };

  // Arrow keys move between the search field and the options; Home and End jump to the first and the last option.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    // Composing Hangul, selecting text and moving by word all use these keys inside the search field.
    if (event.nativeEvent.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const panel = event.currentTarget;
    const search = panel.querySelector<HTMLInputElement>("input");
    const fromSearch = event.target === search;
    // The search field reports its text after a short delay. Apply it now, or the focus lands on an option that the
    // delayed search then removes.
    if (search && fromSearch && event.key === "ArrowDown" && search.value !== query) {
      flushSync(() => setQuery(search.value));
    }
    const options = [...panel.querySelectorAll<HTMLElement>('[role="option"]')];
    const index = options.indexOf(event.target as HTMLElement);
    if (!fromSearch && index < 0) return;
    // Home and End belong to the text caret while the search field has focus.
    if (fromSearch && (event.key === "Home" || event.key === "End")) return;
    let target: HTMLElement | undefined;
    if (event.key === "ArrowDown") target = fromSearch ? options[0] : options[Math.min(index + 1, options.length - 1)];
    else if (event.key === "ArrowUp")
      target = fromSearch ? undefined : index === 0 ? (search ?? undefined) : options[index - 1];
    else if (event.key === "Home") target = options[0];
    else target = options[options.length - 1];
    if (!target) return;
    event.preventDefault();
    target.focus();
    target.scrollIntoView?.({ block: "nearest" });
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        // The label names the field and the value says what is chosen, so the trigger reads both.
        aria-labelledby={labelledBy ? `${labelledBy} ${valueId}` : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(
          v2FieldControlClassName,
          "flex cursor-pointer items-center gap-2 text-left",
          // The 24px portrait is as tall as a 16px text line, and taller than a 14px one: less padding keeps the
          // trigger as high as the text fields beside it.
          "sm:py-1.5",
        )}
      >
        <span id={valueId} className="flex min-w-0 flex-1 items-center gap-2">
          {selected ? (
            <>
              <RoundStudentImage studentUid={selected.uid} size="sm" />
              <StudentName name={selected.name} lang={selected.nameLang} className="text-v2-fg" />
            </>
          ) : (
            <span className="truncate text-v2-fg-tertiary">{placeholder}</span>
          )}
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      </button>
      <input type="hidden" name={name} value={selectedUid ?? ""} />
      <Popover
        open={open}
        label={text.dialog}
        onClose={close}
        returnFocusRef={triggerRef}
        anchorRef={triggerRef}
        autoFocus={false}
        className="w-[min(28rem,calc(100vw-2rem))] p-2"
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the handler only moves focus between the controls inside. */}
        <div ref={focusSearch} onKeyDown={handleKeyDown}>
          <SearchInput
            aria-label={text.search}
            placeholder={searchPlaceholder ?? text.searchPlaceholder}
            value={query}
            onChange={setQuery}
          />
          {matches.length > 0 ? (
            <div role="listbox" aria-label={text.list} className="mt-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
              {matches.map((student, index) => {
                const isSelected = student.uid === selectedUid;
                // One option is in the tab order: the chosen student, or the first one when it is not listed.
                const tabbable = selectedIsListed ? isSelected : index === 0;
                return (
                  <button
                    key={student.uid}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    // Korean has no space before the bracket of a variant; other languages keep the name as written.
                    aria-label={language === "ko" ? formatVisibleName(student.name) : student.name}
                    lang={student.nameLang}
                    tabIndex={tabbable ? 0 : -1}
                    onClick={() => choose(student.uid)}
                    className={cn(
                      "flex min-h-11 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-v2-fg hover:bg-v2-hover v2-interaction-transition",
                      isSelected && "bg-v2-hover",
                      v2FocusRing,
                    )}
                  >
                    <RoundStudentImage studentUid={student.uid} size="md" />
                    <StudentName name={student.name} lang={student.nameLang} className="flex-1" />
                    {isSelected ? (
                      <CheckIcon className="size-4 shrink-0 text-v2-fg-secondary" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p role="status" className="px-3 py-4 text-center text-sm text-v2-fg-tertiary">
              {text.noResults}
            </p>
          )}
        </div>
      </Popover>
    </>
  );
}
