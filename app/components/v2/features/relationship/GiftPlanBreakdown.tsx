import { type ReactNode, useEffect, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { Popover } from "../../primitives/Popover";
import { isHoverPointer } from "../../primitives/Tooltip";
import { splitVisibleStudentName } from "../students/split-student-name";
import { StudentThumb } from "../students/StudentThumb";

export type GiftPlanBreakdownEntry = {
  studentUid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  quantity: number;
};

const messages = defineMessages({
  ko: { label: "필요한 학생별 선물 수량", heading: "필요한 학생", count: (count: string) => `${count}개` },
  en: { label: "Gifts needed by student", heading: "Needed By", count: (count: string) => `×${count}` },
});

const formatNumber = (value: number) => value.toLocaleString("en-US");

// A label that opens the per-student breakdown of a total: on hover and keyboard focus with a mouse, on a tap with a
// touch. A press pins it open until Escape or an outside press. Without a breakdown it is plain text.
export function GiftPlanBreakdownTrigger({
  breakdown,
  children,
  className,
}: {
  breakdown: GiftPlanBreakdownEntry[];
  children: ReactNode;
  className?: string;
}) {
  const t = messages[useSiteLanguage()];
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const pinnedRef = useRef(false);
  // Closing with Escape returns the focus to the trigger, which must not open the panel again.
  const returningFocusRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasBreakdown = breakdown.length > 0;

  const cancelClose = () => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  };
  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    },
    [],
  );
  const show = () => {
    cancelClose();
    if (hasBreakdown) setOpen(true);
  };
  const close = () => {
    cancelClose();
    pinnedRef.current = false;
    returningFocusRef.current = true;
    setOpen(false);
    setTimeout(() => {
      returningFocusRef.current = false;
    }, 0);
  };
  // The panel sits apart from its label, so the close waits a moment for the pointer to cross the gap.
  const scheduleClose = () => {
    cancelClose();
    if (!pinnedRef.current) closeTimerRef.current = setTimeout(() => setOpen(false), 150);
  };

  if (!hasBreakdown) {
    return <span className={className}>{children}</span>;
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onPointerEnter={(event) => {
          if (isHoverPointer(event.pointerType)) show();
        }}
        onPointerLeave={(event) => {
          if (isHoverPointer(event.pointerType)) scheduleClose();
        }}
        onFocus={(event) => {
          if (!returningFocusRef.current && event.currentTarget.matches(":focus-visible")) show();
        }}
        onBlur={scheduleClose}
        onClick={() => {
          cancelClose();
          pinnedRef.current = !pinnedRef.current;
          setOpen(pinnedRef.current);
        }}
        className={cn(
          "cursor-help rounded-sm underline decoration-dotted underline-offset-2 hover:text-v2-fg",
          v2FocusRing,
          className,
        )}
      >
        {children}
      </button>
      <Popover
        open={open}
        label={t.label}
        onClose={close}
        returnFocusRef={triggerRef}
        autoFocus={false}
        onPanelPointerEnter={(event) => {
          if (isHoverPointer(event.pointerType)) show();
        }}
        onPanelPointerLeave={(event) => {
          if (isHoverPointer(event.pointerType)) scheduleClose();
        }}
      >
        <p className="mb-2 text-sm font-semibold text-v2-fg">{t.heading}</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {breakdown.map((entry) => {
            const { name, variant } = splitVisibleStudentName(entry.name);
            return (
              <li key={entry.studentUid} className="flex items-center justify-between gap-4">
                <span className="flex min-w-0 items-center gap-2">
                  <StudentThumb
                    studentUid={entry.studentUid}
                    name={name}
                    nameLanguage={entry.nameLanguage}
                    variant={variant}
                    small
                    showCaption={false}
                  />
                  <span className="min-w-0 truncate text-v2-fg-secondary" lang={entry.nameLanguage}>
                    {entry.name}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-v2-fg">{t.count(formatNumber(entry.quantity))}</span>
              </li>
            );
          })}
        </ul>
      </Popover>
    </>
  );
}
