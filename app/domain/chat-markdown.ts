// The HTML of an AL-1S answer's markdown, read back so that its student mentions can be drawn as components. It reads
// only what `renderChatMarkdownToSafeHtml` writes, and needs no DOM so that the server and the client draw the same.

export type ChatMarkdownNode =
  | { type: "element"; tag: "p" | "ul" | "ol" | "li"; children: ChatMarkdownNode[] }
  | { type: "text"; text: string; bold: boolean }
  | { type: "break" }
  // `label` is the words as written; `name` is the student's full name.
  | { type: "student"; uid: string; name: string; label: string };

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

function decodeEntities(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);
}

/**
 * The nodes of an answer's HTML that names students. Null when it names none, or holds markup this does not read: the
 * HTML is then shown as it is.
 */
export function parseChatMarkdownHtml(html: string): ChatMarkdownNode[] | null {
  if (!html.includes("<span ")) return null;
  const root: ChatMarkdownNode[] = [];
  const open: Array<Extract<ChatMarkdownNode, { type: "element" }>> = [];
  let student: Extract<ChatMarkdownNode, { type: "student" }> | null = null;
  // Bold is a mark on the text rather than a node, so a chip inside bold text stands beside what follows it.
  let bold = 0;
  const add = (node: ChatMarkdownNode) => (open.at(-1)?.children ?? root).push(node);

  for (const [token] of html.matchAll(/<[^>]*>|[^<]+/g)) {
    if (!token.startsWith("<")) {
      if (student) student.label += decodeEntities(token);
      else add({ type: "text", text: decodeEntities(token), bold: bold > 0 });
      continue;
    }
    const span = /^<span data-student-uid="([^"]*)" data-student-name="([^"]*)">$/.exec(token);
    const element = /^<(\/?)(p|ul|ol|li|strong)>$/.exec(token);
    if (span && !student) {
      student = { type: "student", uid: decodeEntities(span[1] ?? ""), name: decodeEntities(span[2] ?? ""), label: "" };
    } else if (token === "</span>" && student) {
      add(student);
      student = null;
    } else if (token === "<br />" || token === "<br>") {
      if (student) return null;
      add({ type: "break" });
    } else if (element?.[2] === "strong") {
      bold += element[1] ? -1 : 1;
    } else if (element && !student) {
      const tag = element[2] as "p" | "ul" | "ol" | "li";
      if (element[1]) {
        if (open.pop()?.tag !== tag) return null;
      } else {
        const node = { type: "element" as const, tag, children: [] };
        add(node);
        open.push(node);
      }
    } else {
      return null;
    }
  }
  return student || open.length > 0 ? null : root;
}
