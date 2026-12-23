import { renderMarkdownToSafeHtml } from "~/lib/markdown.server";

// A legal document opens with its own `# ` title. The page header shows that title, so the body starts after it and
// the screen never shows the title twice. The source text itself stays unchanged.
export function renderLegalDocument(markdown: string): { title: string; html: string } {
  const heading = /^# (.+?)\r?\n/.exec(markdown);
  const title = heading?.[1]?.trim();
  if (!heading || !title) {
    throw new Error("A legal document must open with a `# ` title.");
  }
  return { title, html: renderMarkdownToSafeHtml(markdown.slice(heading[0].length)) };
}
