import { Link } from "react-router";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { v2FocusRing } from "~/components/v2/layout/styles";
import type { RaidPartyStudentMap } from "~/domain/raid-party";
import { cn } from "~/lib/utils";

export type StudentValueRow = { studentUid: string; value: string };

// A student per row: a small round portrait, the name, and a value (share or change) on the right, so no label covers the
// portrait. Each row links to the student page.
export function StudentValueRows({
  rows,
  allStudents,
  className,
}: {
  rows: StudentValueRow[];
  allStudents: RaidPartyStudentMap;
  className?: string;
}) {
  return (
    <ul className={cn("grid gap-x-4 gap-y-1", className)}>
      {rows.map((row) => {
        const name = allStudents[row.studentUid]?.name ?? "알 수 없는 학생";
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
              <span className="truncate text-v2-fg">{name}</span>
              <span className="text-right font-semibold whitespace-nowrap text-v2-fg tabular-nums">{row.value}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
