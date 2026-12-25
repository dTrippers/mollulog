import type { ReactNode } from "react";
import { Link } from "react-router";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import type { RaidPartyStudentMap } from "~/domain/raid-party";
import { cn } from "~/lib/utils";

export type StudentValueRow = {
  studentUid: string;
  value: string;
  // Replaces the value's default color, such as a rise in green.
  valueClassName?: string;
  // A small mark after the name, such as 신규.
  badge?: ReactNode;
};

const messages = defineMessages({
  ko: { unknownStudent: "알 수 없는 학생" },
  en: { unknownStudent: "Unknown student" },
});

// A student per row: a small round portrait, the name, and a value (share or change) on the right, so no label covers the
// portrait. A long name wraps instead of being cut. Each row links to the student page.
export function StudentValueRows({
  rows,
  allStudents,
  className,
}: {
  rows: StudentValueRow[];
  allStudents: RaidPartyStudentMap;
  className?: string;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <ul className={cn("grid gap-x-4 gap-y-1", className)}>
      {rows.map((row) => {
        const name = allStudents[row.studentUid]?.name || t.unknownStudent;
        return (
          <li key={row.studentUid} className="min-w-0">
            <Link
              to={`/students/${row.studentUid}`}
              className={cn(
                "grid min-h-8 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 text-sm hover:bg-v2-hover v2-interaction-transition",
                v2FocusRing,
              )}
            >
              <RoundStudentImage studentUid={row.studentUid} size={6} />
              <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                <span lang={allStudents[row.studentUid]?.nameLanguage} className="break-keep text-v2-fg">
                  {name}
                </span>
                {row.badge}
              </span>
              <span
                className={cn(
                  "text-right font-semibold whitespace-nowrap tabular-nums",
                  row.valueClassName ?? "text-v2-fg",
                )}
              >
                {row.value}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
