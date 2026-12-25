import { StarIcon } from "@heroicons/react/16/solid";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import { useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type {
  StudentDirectoryPersonalState,
  StudentDirectorySort,
  StudentDirectorySortDirection,
} from "~/domain/student-directory";
import {
  defaultStudentDirectorySortDirection,
  getStudentDirectorySortLabel,
  getStudentDirectorySortTitle,
  STUDENT_DIRECTORY_SORTS,
} from "~/domain/student-directory";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";
import { Popover } from "./Popover";

const messages = defineMessages({
  ko: {
    direction: (label: string) => `정렬 방향: ${label}`,
    sort: (title: string) => `정렬 기준: ${title}`,
    chooseSort: "정렬 기준 선택",
    myRecords: "내 기록",
    signIn: "로그인 후 사용 가능",
    signInDescription: "로그인 후 사용 가능: 로그인하고 내 기록으로 정렬·필터하기",
    // The star icon stands between the two parts.
    myTier: { before: "내\u00a0", after: "등급" },
  },
  en: {
    direction: (label: string) => `Sort order: ${label}`,
    sort: (title: string) => `Sort by: ${title}`,
    chooseSort: "Choose how to sort",
    myRecords: "My Records",
    signIn: "Sign in to use",
    signInDescription: "Sign in to use: sort and filter by your own records",
    myTier: { before: "My\u00a0", after: "\u00a0Level" },
  },
});

const publicSorts = STUDENT_DIRECTORY_SORTS.filter((sort) => !sort.startsWith("my"));
const personalSorts = STUDENT_DIRECTORY_SORTS.filter((sort) => sort.startsWith("my"));

type DirectorySortControlProps = {
  mode?: "directory";
  sort: StudentDirectorySort;
  direction: StudentDirectorySortDirection;
  personalStatus: StudentDirectoryPersonalState["status"];
  onChange: (sort: StudentDirectorySort, direction: StudentDirectorySortDirection) => void;
  onRequestSignIn: () => void;
  disabled?: boolean;
};

type DirectionSortControlProps = {
  mode: "direction";
  direction: "recent" | "old";
  onDirectionChange: (direction: "recent" | "old") => void;
  disabled?: boolean;
};

export function SortControl(props: DirectorySortControlProps | DirectionSortControlProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  if (props.mode === "direction") {
    const { direction: currentDirection, onDirectionChange, disabled: directionDisabled = false } = props;
    const label = getStudentDirectorySortLabel("release", currentDirection === "recent" ? "desc" : "asc", language);
    return (
      <button
        type="button"
        aria-label={t.direction(label)}
        disabled={directionDisabled}
        onClick={() => onDirectionChange(currentDirection === "recent" ? "old" : "recent")}
        className={cn(
          "inline-flex min-h-v2-control-min shrink-0 items-center gap-1 rounded-md bg-v2-inset px-3 text-sm text-v2-fg hover:bg-v2-filled-hover active:bg-v2-filled-hover disabled:text-v2-fg-disabled disabled:hover:bg-v2-inset v2-interaction-transition",
          v2FocusRing,
        )}
      >
        {currentDirection === "recent" ? (
          <ArrowDownIcon className="size-4" aria-hidden="true" />
        ) : (
          <ArrowUpIcon className="size-4" aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>
    );
  }

  const { sort, direction, personalStatus, onChange, onRequestSignIn, disabled = false } = props;
  const directionLabel = getStudentDirectorySortLabel(sort, direction, language);
  const toggleDirection = () => onChange(sort, direction === "desc" ? "asc" : "desc");
  const chooseSort = (nextSort: StudentDirectorySort) => {
    if (personalStatus !== "loaded" && nextSort.startsWith("my")) return;
    onChange(
      nextSort,
      nextSort === sort ? (direction === "desc" ? "asc" : "desc") : defaultStudentDirectorySortDirection(nextSort),
    );
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div className="relative flex shrink-0 items-center gap-1">
      <button
        ref={triggerRef}
        type="button"
        aria-label={t.sort(getStudentDirectorySortTitle(sort, language))}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex min-h-v2-control-min items-center gap-1 rounded-md bg-v2-inset px-3 text-sm text-v2-fg hover:bg-v2-filled-hover active:bg-v2-filled-hover disabled:text-v2-fg-disabled disabled:hover:bg-v2-inset v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <SortTitle sort={sort} />
        <ChevronDownIcon className="size-4 text-v2-fg-tertiary" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={t.direction(directionLabel)}
        disabled={disabled}
        onClick={toggleDirection}
        className={cn(
          "inline-flex min-h-v2-control-min items-center gap-1 rounded-md bg-v2-inset px-3 text-sm text-v2-fg hover:bg-v2-filled-hover active:bg-v2-filled-hover disabled:text-v2-fg-disabled disabled:hover:bg-v2-inset v2-interaction-transition",
          v2FocusRing,
        )}
      >
        {direction === "desc" ? (
          <ArrowDownIcon className="size-4" aria-hidden="true" />
        ) : (
          <ArrowUpIcon className="size-4" aria-hidden="true" />
        )}
        <span>{directionLabel}</span>
      </button>
      <Popover
        open={open && !disabled}
        label={t.chooseSort}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        className="w-64 p-1.5"
      >
        <div className="max-h-[min(70vh,36rem)] overflow-y-auto">
          {publicSorts.map((item) => (
            <SortOption
              key={item}
              selected={sort === item}
              title={getStudentDirectorySortTitle(item, language)}
              sort={item}
              direction={direction}
              onClick={() => chooseSort(item)}
            />
          ))}
          <div className="my-1 border-t border-v2-divider" />
          <div className="flex min-h-v2-row-min items-center justify-between px-3 text-xs font-semibold text-v2-fg-tertiary">
            <span>{t.myRecords}</span>
            {personalStatus === "signed-out" ? (
              <button
                type="button"
                aria-label={t.signInDescription}
                onClick={onRequestSignIn}
                className={cn("cursor-pointer rounded-md px-1 text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg active:bg-v2-filled-hover active:text-v2-fg v2-interaction-transition", v2FocusRing)}
              >
                {t.signIn}
              </button>
            ) : null}
          </div>
          {personalSorts.map((item) => (
            <SortOption
              key={item}
              selected={sort === item}
              title={getStudentDirectorySortTitle(item, language)}
              sort={item}
              direction={direction}
              onClick={() => chooseSort(item)}
              disabled={personalStatus !== "loaded"}
            />
          ))}
        </div>
      </Popover>
    </div>
  );
}

function SortOption({
  selected,
  title,
  sort,
  direction,
  onClick,
  disabled = false,
}: {
  selected: boolean;
  title: string;
  sort: StudentDirectorySort;
  direction: StudentDirectorySortDirection;
  onClick: () => void;
  disabled?: boolean;
}) {
  const language = useSiteLanguage();
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-v2-row-min w-full items-center justify-between rounded-md px-3 text-left text-sm hover:bg-v2-hover active:bg-v2-filled-hover disabled:cursor-not-allowed disabled:text-v2-fg-disabled disabled:hover:bg-transparent v2-interaction-transition",
        selected ? "bg-v2-hover text-v2-fg" : "text-v2-fg-secondary",
        v2FocusRing,
      )}
    >
      <SortTitle sort={sort} fallback={title} />
      {selected ? (
        <span className="ml-3 inline-flex items-center gap-1 text-xs tabular-nums text-v2-fg-secondary">
          <span aria-hidden="true">{direction === "desc" ? "↓" : "↑"}</span>
          {getStudentDirectorySortLabel(sort, direction, language)}
        </span>
      ) : null}
    </button>
  );
}

// "내 등급" shows a star before 등급, as the star tier labels do.
function SortTitle({ sort, fallback }: { sort: StudentDirectorySort; fallback?: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  if (sort !== "myTier") return <span>{fallback ?? getStudentDirectorySortTitle(sort, language)}</span>;
  return (
    <span className="inline-flex items-center">
      {t.myTier.before}
      <StarIcon className="size-3.5 shrink-0" aria-hidden="true" />
      {t.myTier.after}
    </span>
  );
}
