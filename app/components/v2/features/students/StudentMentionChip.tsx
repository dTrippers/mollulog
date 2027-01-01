import { type ReactNode, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { Popover } from "../../primitives/Popover";
import { RoundStudentImage } from "./RoundStudentImage";

// A name inside running text: the walkthrough guides' mentions and the students of an AL-1S answer.
export const mentionChipClassName =
  "inline-flex max-w-full items-center gap-1 rounded-full py-px pr-2 align-[-2px] text-[0.8125rem] leading-5 font-semibold whitespace-nowrap";

export const mentionPopoverClassName = "w-auto max-w-[min(26rem,calc(100vw-2rem))]";

export function StudentMentionChipFace({
  studentUid,
  label,
  expanded = false,
}: {
  studentUid: string;
  label: string;
  expanded?: boolean;
}) {
  return (
    <span
      className={cn(
        mentionChipClassName,
        "pl-0.5",
        expanded ? "bg-v2-filled-hover text-v2-fg" : "bg-v2-inset text-v2-fg",
      )}
    >
      <RoundStudentImage studentUid={studentUid} size="sm" className="size-4" />
      <span>{label}</span>
    </span>
  );
}

// What a student chip opens: the face, the full name and the way to the student's page. `children` goes under the name.
export function StudentMentionPreview({
  studentUid,
  name,
  onNavigate,
  children,
}: {
  studentUid: string;
  name: string;
  onNavigate: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-56 items-center gap-3">
      <RoundStudentImage studentUid={studentUid} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-v2-fg">{name}</p>
        {children}
      </div>
      <Link
        to={`/students/${encodeURIComponent(studentUid)}`}
        onClick={onNavigate}
        className={cn("shrink-0 text-xs font-medium text-v2-link hover:underline", v2FocusRing)}
      >
        학생 정보
      </Link>
    </div>
  );
}

// A chip that shows the words as written and opens the student's preview under their full name.
export function StudentMentionChip({ studentUid, label, name }: { studentUid: string; label: string; name: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
        className={cn("inline cursor-pointer rounded-full align-baseline", v2FocusRing)}
      >
        <StudentMentionChipFace studentUid={studentUid} label={label} expanded={open} />
      </button>
      <Popover
        open={open}
        label={name}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        className={mentionPopoverClassName}
      >
        <div id={panelId}>
          <StudentMentionPreview studentUid={studentUid} name={name} onNavigate={() => setOpen(false)} />
        </div>
      </Popover>
    </>
  );
}
