import { ArrowsRightLeftIcon, PlusIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { type ReactNode, useId, useRef, useState } from "react";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { StudentThumbList } from "~/components/v2/features/students/StudentThumbList";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";

import { v2FocusRing } from "~/components/v2/layout/styles";
import { Popover } from "~/components/v2/primitives/Popover";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { filterStudentByName } from "~/filters/student";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";

// `altNames` are the other names search finds a student by.
export type PickupStudentOption = { uid: string; name: string; nameLanguage?: GameTextLanguage; altNames?: string[] };

// "시로코*테러" reads as "시로코(테러)", as the screen shows it. English has a space before the bracket.
function formatPickerName(rawName: string, language: SiteLanguage): string {
  const { name, variant } = splitVisibleStudentName(rawName);
  if (!variant) return name;
  return language === "ko" ? `${name}(${variant})` : `${name} (${variant})`;
}

const messages = defineMessages({
  ko: {
    pickup: "픽업",
    offPickup: "픽업 외",
    remove: (name: string) => `${name} 제거`,
    addTo: (label: string) => `${label} 추가`,
    add: "추가",
    findIn: (label: string) => `${label} 찾기`,
    placeholder: "학생 이름으로 찾기",
    pickupTarget: "픽업 대상",
    selected: "선택됨",
    noResults: "검색 결과가 없어요",
  },
  en: {
    pickup: "Pick-Up",
    offPickup: "Off-banner",
    remove: (name: string) => `Remove ${name}`,
    addTo: (label: string) => `Add to ${label}`,
    add: "Add",
    findIn: (label: string) => `Find in ${label}`,
    placeholder: "Search by student name",
    pickupTarget: "Pick-Up",
    selected: "Selected",
    noResults: "No students found.",
  },
});

const MAX_LISTED_STUDENTS = 50;

type PickupStudentPickerProps = {
  label: string;
  description?: string;
  // Beside the label, such as the "선택하지 않기" checkbox.
  labelAction?: ReactNode;
  options: PickupStudentOption[];
  // Uids that come first in the search list and carry the "픽업 대상" mark there. A selected one carries "픽업" on its
  // portrait, or the pickup choice chip below it.
  pickupUids?: ReadonlySet<string>;
  selectedUids: string[];
  // With it, each selected pickup student gets a chip below its portrait that switches the draw between 픽업 and 픽업 외.
  // The flags run parallel to selectedUids.
  pickupChoice?: { offPickupFlags: boolean[]; onToggle: (index: number) => void };
  maxCount?: number;
  // removedIndex is set when the change removes the draw at that position.
  onChange: (uids: string[], removedIndex?: number) => void;
  // Shown instead of the tiles while the answer to an earlier input is missing.
  blockedReason?: string;
  // Keeps the footer but drops the portraits and the add tile, for a list the user chose not to enter.
  hideSelection?: boolean;
  error?: string;
  footer?: ReactNode;
};

// The selected students as portraits with a remove mark, and one tile that opens the search to add another. A student
// can be picked twice, since a record can hold the same ★3 student more than once.
export default function PickupStudentPicker({
  label,
  description,
  labelAction,
  options,
  pickupUids,
  selectedUids,
  pickupChoice,
  maxCount,
  onChange,
  blockedReason,
  hideSelection = false,
  error,
  footer,
}: PickupStudentPickerProps) {
  const language = useSiteLanguage();
  const text = messages[language];
  const titleId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const full = maxCount !== undefined && selectedUids.length >= maxCount;
  const byUid = new Map(options.map((option) => [option.uid, option] as const));
  const ordered = pickupUids
    ? [...options].sort((a, b) => Number(pickupUids.has(b.uid)) - Number(pickupUids.has(a.uid)))
    : options;
  const matches = filterStudentByName(query.trim(), ordered, undefined, language);

  const closePopover = () => {
    setOpen(false);
    setQuery("");
  };
  const add = (uid: string) => {
    onChange([...selectedUids, uid]);
    if (maxCount !== undefined && selectedUids.length + 1 >= maxCount) closePopover();
  };

  return (
    <fieldset aria-labelledby={titleId} className="m-0 min-w-0 border-0 p-0">
      <div className="flex min-h-v2-row-min flex-wrap items-center justify-between gap-x-3">
        <p id={titleId} className="text-sm font-semibold text-v2-fg">
          {label}
        </p>
        {labelAction}
      </div>
      {description ? (
        <p id={descriptionId} className="text-xs text-v2-fg-tertiary">
          {description}
        </p>
      ) : null}
      {blockedReason ? (
        <p className="mt-2 text-sm text-v2-fg-tertiary">{blockedReason}</p>
      ) : (
        <>
          {hideSelection ? null : (
            <>
              <StudentThumbList className="mt-3">
                {selectedUids.map((uid, index) => {
                  const option = byUid.get(uid);
                  if (!option) return null;
                  const { name, variant } = splitVisibleStudentName(option.name);
                  const isPickup = pickupUids?.has(uid) === true;
                  const offPickup = pickupChoice?.offPickupFlags[index] === true;
                  return (
                    // The same student can be selected twice, so the position joins the key.
                    <li
                      // biome-ignore lint/suspicious/noArrayIndexKey: duplicates are valid and the list is edited by position
                      key={`${uid}-${index}`}
                      className={cn(
                        "relative flex w-14 flex-col sm:w-16",
                        // "Off-banner" on the chip below the portrait needs a wider tile.
                        language === "en" && isPickup && pickupChoice && "w-[4.75rem] sm:w-[4.75rem]",
                      )}
                    >
                      <StudentThumb
                        studentUid={uid}
                        name={name}
                        variant={variant}
                        nameLanguage={option.nameLanguage}
                        recruitmentLabel={isPickup && !pickupChoice ? text.pickup : undefined}
                      />
                      {isPickup && pickupChoice ? (
                        <PickupChoiceChip
                          studentName={formatPickerName(option.name, language)}
                          offPickup={offPickup}
                          describedBy={description ? descriptionId : undefined}
                          onToggle={() => pickupChoice.onToggle(index)}
                        />
                      ) : null}
                      <button
                        type="button"
                        aria-label={text.remove(formatPickerName(option.name, language))}
                        onClick={() =>
                          onChange(
                            selectedUids.filter((_, position) => position !== index),
                            index,
                          )
                        }
                        className={cn(
                          "absolute top-0.5 right-0.5 flex size-5 cursor-pointer items-center justify-center rounded-full bg-v2-scrim text-v2-on-media",
                          v2FocusRing,
                        )}
                      >
                        <XMarkIcon className="size-3" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
                <li className="flex w-14 flex-col items-center sm:w-16">
                  <button
                    ref={triggerRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label={text.addTo(label)}
                    disabled={full}
                    onClick={() => setOpen((prev) => !prev)}
                    className={cn(
                      "flex aspect-[5/6] w-full cursor-pointer items-center justify-center rounded-md bg-v2-inset text-v2-fg-secondary hover:bg-v2-filled-hover disabled:cursor-not-allowed disabled:text-v2-fg-disabled disabled:hover:bg-v2-inset v2-interaction-transition",
                      v2FocusRing,
                    )}
                  >
                    <PlusIcon className="size-5" aria-hidden="true" />
                  </button>
                  <span
                    aria-hidden="true"
                    className={cn("mt-1 text-xs leading-4", full ? "text-v2-fg-disabled" : "text-v2-fg-tertiary")}
                  >
                    {text.add}
                  </span>
                </li>
              </StudentThumbList>
              <Popover
                open={open}
                label={text.findIn(label)}
                onClose={closePopover}
                returnFocusRef={triggerRef}
                anchorRef={triggerRef}
                className="w-[min(22rem,calc(100vw-2rem))] p-2"
              >
                <SearchInput
                  aria-label={text.findIn(label)}
                  placeholder={text.placeholder}
                  value={query}
                  onChange={setQuery}
                />
                <div className="mt-2 max-h-72 overflow-y-auto">
                  {matches.length > 0 ? (
                    matches.slice(0, MAX_LISTED_STUDENTS).map((option) => {
                      const { name, variant } = splitVisibleStudentName(option.name);
                      return (
                        <button
                          key={option.uid}
                          type="button"
                          onClick={() => add(option.uid)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-v2-hover v2-interaction-transition",
                            v2FocusRing,
                          )}
                        >
                          <RoundStudentImage studentUid={option.uid} size="md" />
                          <span lang={option.nameLanguage} className="min-w-0 flex-1 truncate text-sm text-v2-fg">
                            {name}
                            {variant ? <span className="ml-1 text-xs text-v2-fg-tertiary">{variant}</span> : null}
                          </span>
                          {pickupUids?.has(option.uid) ? (
                            <span className="text-xs text-v2-fg-secondary">{text.pickupTarget}</span>
                          ) : null}
                          {selectedUids.includes(option.uid) ? (
                            <span className="text-xs text-v2-fg-tertiary">{text.selected}</span>
                          ) : null}
                        </button>
                      );
                    })
                  ) : (
                    <p className="px-3 py-6 text-center text-sm text-v2-fg-secondary">{text.noResults}</p>
                  )}
                </div>
              </Popover>
            </>
          )}
          {footer}
        </>
      )}
      {error ? <FieldError>{error}</FieldError> : null}
    </fieldset>
  );
}

// Both states read as a button: 픽업 is filled like a selected chip, 픽업 외 is a bordered surface button. The swap icon
// marks that a press switches the state. The visible word is the accessible name, so it changes with the state.
function PickupChoiceChip({
  studentName,
  offPickup,
  describedBy,
  onToggle,
}: {
  studentName: string;
  offPickup: boolean;
  describedBy?: string;
  onToggle: () => void;
}) {
  const text = messages[useSiteLanguage()];
  const label = offPickup ? text.offPickup : text.pickup;
  return (
    <button
      type="button"
      aria-label={`${studentName} ${label}`}
      aria-describedby={describedBy}
      onClick={onToggle}
      className={cn(
        "mt-1 flex min-h-7 w-full cursor-pointer items-center justify-center gap-0.5 rounded-md px-1 text-[0.6875rem] font-semibold tracking-tight whitespace-nowrap active:opacity-80",
        offPickup
          ? "bg-v2-surface text-v2-fg shadow-xs ring-1 ring-v2-control-border-strong ring-inset hover:bg-v2-hover v2-interaction-transition"
          : "bg-v2-selected text-v2-on-selected hover:opacity-90 v2-interaction-transition",
        v2FocusRing,
      )}
    >
      {label}
      <ArrowsRightLeftIcon className="size-2.5 shrink-0 opacity-85" aria-hidden="true" />
    </button>
  );
}

export function FieldError({ children }: { children: ReactNode }) {
  return (
    <StatusNotice tone="danger" className="mt-2">
      {children}
    </StatusNotice>
  );
}
