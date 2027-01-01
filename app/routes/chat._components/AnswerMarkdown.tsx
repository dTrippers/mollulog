import { createElement, Fragment, type ReactNode } from "react";
import { StudentMentionChip } from "~/components/v2/features/students/StudentMentionChip";
import { type ChatMarkdownNode, parseChatMarkdownHtml } from "~/domain/chat-markdown";

// What stays on the chip's line: the punctuation or particle written right after it. A few characters are enough,
// because a Korean word does not break inside itself, and a limit keeps long text able to wrap.
const CHIP_TAIL = /^\S{1,6}/u;

function textNode(text: string, bold: boolean): ReactNode {
  return bold ? <strong>{text}</strong> : text;
}

function renderNodes(nodes: ChatMarkdownNode[], inList = false): ReactNode[] {
  const rendered: ReactNode[] = [];
  // How much of the next text the chip before it has already taken.
  let taken = 0;
  nodes.forEach((node, index) => {
    // The nodes never reorder, so a position is its own identity.
    const key = index;
    if (node.type === "element") {
      rendered.push(
        createElement(node.tag, { key }, ...renderNodes(node.children, node.tag === "ul" || node.tag === "ol")),
      );
    } else if (node.type === "break") {
      rendered.push(<br key={key} />);
    } else if (node.type === "text") {
      const text = node.text.slice(taken);
      taken = 0;
      // A list holds only its items; the line breaks between them are not content.
      if (text !== "" && !(inList && text.trim() === ""))
        rendered.push(<Fragment key={key}>{textNode(text, node.bold)}</Fragment>);
    } else {
      const next = nodes[index + 1];
      const tail = next?.type === "text" ? (CHIP_TAIL.exec(next.text)?.[0] ?? "") : "";
      taken = tail.length;
      // Two chips joined by nothing but punctuation may still wrap between them.
      const after = tail === "" ? next : next?.type === "text" && next.text === tail ? nodes[index + 2] : undefined;
      rendered.push(
        <Fragment key={key}>
          <span className="whitespace-nowrap">
            <StudentMentionChip studentUid={node.uid} label={node.label} name={node.name} />
            {tail !== "" && next?.type === "text" ? textNode(tail, next.bold) : null}
          </span>
          {after?.type === "student" ? <wbr /> : null}
        </Fragment>,
      );
    }
  });
  return rendered;
}

// The body of a markdown block. HTML without a student mention is injected as it is.
export function AnswerMarkdown({ html }: { html: string }) {
  const nodes = parseChatMarkdownHtml(html);
  if (nodes !== null) return <div>{renderNodes(nodes)}</div>;
  return (
    <div
      // biome-ignore lint/security/noDangerouslySetInnerHtml: chat markdown HTML is sanitized with the approved tag allowlist before rendering.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
