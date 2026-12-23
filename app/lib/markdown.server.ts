import { Marked, marked } from "marked";
import sanitizeHtml from "sanitize-html";
import type { AnswerStudentMention } from "~/models/al1s-question-contract";

// Markdown is rendered in loaders so marked and sanitize-html (with its postcss dependency) stay out of the client
// bundle. This allowlist is a security boundary: the returned HTML is injected as-is by MarkdownText and
// MarkdownContent.
const allowedTags = sanitizeHtml.defaults.allowedTags.concat(["img"]);
const allowedAttributes = {
  ...sanitizeHtml.defaults.allowedAttributes,
  a: ["href", "name", "title"],
  img: ["src", "alt", "title", "width", "height", "loading"],
};

const chatMarkdown = new Marked({ breaks: true });
chatMarkdown.use({
  extensions: [{
    name: "chatStrong",
    level: "inline",
    start(source) {
      const index = source.indexOf("**");
      return index === -1 ? undefined : index;
    },
    tokenizer(source) {
      const match = /^\*\*(\S(?:[^\n]*?\S)?)\*\*/u.exec(source);
      if (match === null) return undefined;
      const text = match[1];
      if (text === undefined) return undefined;
      return {
        type: "chatStrong",
        raw: match[0],
        text,
        tokens: this.lexer.inlineTokens(text),
      };
    },
    renderer(token) {
      return `<strong>${this.parser.parseInline(token.tokens ?? [])}</strong>`;
    },
  }],
});

export function renderMarkdownToSafeHtml(text: string): string {
  return sanitizeHtml(marked(text, { async: false }), {
    allowedTags,
    allowedAttributes,
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowProtocolRelative: false,
  });
}

// A student mention travels through marked and sanitize-html between these private-use characters. The nonce is new for
// every call, so nothing in the answer's text, including a character reference that decodes to them, can form a marker.
function mentionMarkers(nonce: string, index: number) {
  return { open: `\uE000${nonce}x${index}\uE001`, close: `\uE002${nonce}x${index}\uE003` };
}

function markStudentMentions(text: string, students: readonly AnswerStudentMention[], nonce: string): string {
  let marked = "";
  let copied = 0;
  students.forEach(({ start, end }, index) => {
    const { open, close } = mentionMarkers(nonce, index);
    // 시로코*테러 twice in a line would read as emphasis; the ** of bold text stays Markdown.
    const words = text.slice(start, end).replace(/(?<!\*)\*(?!\*)/g, "\\*");
    marked += `${text.slice(copied, start)}${open}${words}${close}`;
    copied = end;
  });
  return marked + text.slice(copied);
}

// A span can only hold the whole of each tag inside it. A mention that Markdown cut across bold text or two lines stays
// plain words.
function fitsInSpan(html: string): boolean {
  let depth = 0;
  for (const [tag] of html.matchAll(/<[^>]*>/g)) {
    if (tag === "<strong>") depth += 1;
    else if (tag === "</strong>" && depth > 0) depth -= 1;
    else return false;
  }
  return depth === 0;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Runs after sanitizing: the only spans in the output are the ones written here.
function addStudentSpans(html: string, students: readonly AnswerStudentMention[], nonce: string): string {
  let result = html;
  students.forEach(({ uid, name }, index) => {
    const { open, close } = mentionMarkers(nonce, index);
    result = result.replace(new RegExp(`${open}([\\s\\S]*?)${close}`), (_match, words: string) =>
      words !== "" && fitsInSpan(words)
        ? `<span data-student-uid="${escapeAttribute(uid)}" data-student-name="${escapeAttribute(name)}">${words}</span>`
        : words,
    );
  });
  // Markdown can drop one half of a pair, such as inside a link's title.
  return result.replace(new RegExp(`[\uE000\uE002]${nonce}x\\d+[\uE001\uE003]`, "g"), "");
}

/** `students` marks those parts of the text with `<span data-student-uid data-student-name>`; no other span exists. */
export function renderChatMarkdownToSafeHtml(text: string, students: readonly AnswerStudentMention[] = []): string {
  const nonce = students.length > 0 ? crypto.randomUUID().replace(/-/g, "") : "";
  const markdownWithoutHtml = markStudentMentions(text, students, nonce).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "").replace(/<[^>]*>/g, "");
  const html = sanitizeHtml(chatMarkdown.parse(markdownWithoutHtml, { async: false }), {
    allowedTags: ["p", "strong", "ul", "ol", "li", "br"],
    allowedAttributes: {},
    allowVulnerableTags: false,
  });
  return students.length > 0 ? addStudentSpans(html, students, nonce) : html;
}
