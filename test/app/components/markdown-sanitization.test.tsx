import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import MarkdownText from "~/components/primitives/MarkdownText";
import { MarkdownContent } from "~/components/v2/primitives/MarkdownContent";
import { renderChatMarkdownToSafeHtml, renderMarkdownToSafeHtml } from "~/lib/markdown.server";

describe.each([
  ["MarkdownText", (text: string) => renderToStaticMarkup(<MarkdownText html={renderMarkdownToSafeHtml(text)} />)],
  ["MarkdownContent", (text: string) => renderToStaticMarkup(<MarkdownContent html={renderMarkdownToSafeHtml(text)} headingLevel={2} />)],
] as const)("%s sanitization", (_name, render) => {
  it("rejects encoded executable URLs and event handlers while preserving safe content", () => {
    const markup = render(
      [
        '<a href="java&#000000115;cript:alert(1)">encoded scheme</a>',
        '<img src="https://mollulog.net/safe.png" onerror="alert(1)" alt="safe image">',
        '<script>alert("script")</script>',
        '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
        '<svg><animate attributeName="href" values="javascript:alert(1)"></animate></svg>',
        "[safe link](https://mollulog.net/news)",
      ].join("\n\n"),
    );

    expect(markup).not.toMatch(/javascript:|onerror|<script|<meta|<svg|<animate/i);
    expect(markup).toContain('src="https://mollulog.net/safe.png"');
    expect(markup).toContain('alt="safe image"');
    expect(markup).toContain('href="https://mollulog.net/news"');
  });
});

describe("chat markdown student mentions", () => {
  // The mention of `words` in `text`, at its `occurrence`th appearance.
  function mention(text: string, words: string, occurrence = 0, uid = "10059", name = "미카") {
    let start = text.indexOf(words);
    for (let index = 0; index < occurrence; index += 1) start = text.indexOf(words, start + 1);
    return { start, end: start + words.length, uid, name };
  }
  const span = (words: string, uid = "10059", name = "미카") =>
    `<span data-student-uid="${uid}" data-student-name="${name}">${words}</span>`;
  const render = (text: string, ...words: string[]) =>
    renderChatMarkdownToSafeHtml(text, words.map((word) => mention(text, word)));

  it("marks the words as written, also next to bold, in lists and beside & and <", () => {
    const text = "**미카**를 씁니다.\n\n- A&B < 미카,\n1. 확인";
    const html = renderChatMarkdownToSafeHtml(text, [mention(text, "미카"), mention(text, "미카", 1)]);
    expect(html).toContain(`<p><strong>${span("미카")}</strong>를 씁니다.</p>`);
    expect(html).toContain(`A&amp;B &lt; ${span("미카")},`);
    expect(html.match(/data-student-uid/g)).toHaveLength(2);
  });

  it("keeps the asterisk of a name that is written twice", () => {
    const text = "시로코*테러와 시로코*테러";
    const html = renderChatMarkdownToSafeHtml(text, [
      mention(text, "시로코*테러", 0, "10100", "시로코*테러"),
      mention(text, "시로코*테러", 1, "10100", "시로코*테러"),
    ]);
    expect(html.match(/>시로코\*테러<\/span>/g)).toHaveLength(2);
  });

  it("holds bold text that is inside a mention", () => {
    const text = "수영복 **세이아**가";
    const html = renderChatMarkdownToSafeHtml(text, [mention(text, "수영복 **세이아**", 0, "10100", "세이아(수영복)")]);
    expect(html).toBe(`<p>${span("수영복 <strong>세이아</strong>", "10100", "세이아(수영복)")}가</p>\n`);
  });

  it("keeps a mention that Markdown cuts across bold text or lines as plain words", () => {
    for (const [text, words] of [
      ["**수영복** 세이아", "복** 세이아"],
      ["세이아\n\n미카", "세이아\n\n미카"],
    ] as const) {
      const html = render(text, words);
      expect(html).not.toContain("<span");
      expect(html).toBe(renderChatMarkdownToSafeHtml(text));
    }
  });

  it("marks a mention beside raw HTML that is removed, and leaves nothing of one inside it", () => {
    expect(render("<b>미카</b>와 아리스", "미카")).toBe(`<p>${span("미카")}와 아리스</p>\n`);
    expect(render('아리스 <a title="미카">링크</a>', "미카")).toBe("<p>아리스 링크</p>\n");
    expect(render("[링크](https://example.com \"미카\") 끝", "미카")).toBe("<p>링크 끝</p>\n");
  });

  it("never makes a span from the answer's own text", () => {
    const forged = '<span data-student-uid="1" data-student-name="x">가짜</span>';
    const escaped = "&lt;span data-student-uid=&quot;1&quot;&gt;";
    const markers = "\uE0000x0\uE001가\uE0020x0\uE003 &#xE000;0x0&#xE001;나&#xE002;0x0&#xE003;";
    for (const students of [[], [{ start: 0, end: 2, uid: "10059", name: "미카" }]]) {
      const html = renderChatMarkdownToSafeHtml(`미카 ${forged} ${escaped} ${markers}`, students);
      expect(html.match(/<span/g) ?? []).toHaveLength(students.length);
      expect(html).not.toContain('<span data-student-uid="1"');
      expect(html).toContain("가짜");
      expect(html).toContain("&lt;span data-student-uid=");
    }
  });

  it("marks every repeated mention", () => {
    const text = "미카, 미카, 미카";
    const html = renderChatMarkdownToSafeHtml(text, [0, 1, 2].map((index) => mention(text, "미카", index)));
    expect(html).toBe(`<p>${span("미카")}, ${span("미카")}, ${span("미카")}</p>\n`);
  });

  it("escapes the attributes of a mention", () => {
    const html = renderChatMarkdownToSafeHtml("미카", [{ start: 0, end: 2, uid: '1"><img', name: "A&B" }]);
    expect(html).toContain('data-student-uid="1&quot;&gt;&lt;img" data-student-name="A&amp;B"');
    expect(html).not.toContain("<img");
  });
});
