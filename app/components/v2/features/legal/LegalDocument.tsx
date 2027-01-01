import { cn } from "~/lib/utils";
import { MarkdownContent } from "../../primitives/MarkdownContent";

// MarkdownContent styles no tables, and the privacy policy lists what it handles in tables. The divider lines are the
// functional boundary between rows, and the first column keeps a readable width on a narrow screen.
const tableClassName = cn(
  "[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left",
  "[&_th]:min-w-[7rem] [&_th]:border-b [&_th]:border-v2-divider [&_th]:px-2 [&_th]:py-2 [&_th]:align-top [&_th]:font-semibold [&_th]:text-v2-fg",
  "[&_td]:min-w-[7rem] [&_td]:border-b [&_td]:border-v2-divider [&_td]:px-2 [&_td]:py-2 [&_td]:align-top",
  "[&_td:first-child]:text-v2-fg [&_td:first-child]:font-medium",
  "[&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0",
  "[&_tbody_tr:last-child_td]:border-b-0",
);

// `html` is the sanitized body of a legal document without its title, which the page header shows.
export function LegalDocument({ html }: { html: string }) {
  return (
    <article className="rounded-lg bg-v2-surface p-v2-block-p">
      <div className={tableClassName}>
        <MarkdownContent html={html} headingLevel={2} />
      </div>
    </article>
  );
}
