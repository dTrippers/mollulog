import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { V2Page } from "~/components/v2/layout";
import type { AnswerBlock } from "~/models/al1s-question-contract";
import { AnswerBlocks } from "~/routes/chat._components/AnswerBlocks";
import { renderChatMarkdownToSafeHtml, renderMarkdownToSafeHtml } from "~/lib/markdown.server";

describe("chat answer blocks", () => {
  it("renders only the chat markdown allowlist for untrusted content", () => {
    const html = renderChatMarkdownToSafeHtml("<script>alert(1)</script>안전 **강조** [링크](https://example.com) ![이미지](https://example.com/a.png)\n\n<ul onclick=alert(1)><li>원문 HTML</li></ul>");
    expect(html).toContain("<strong>강조</strong>");
    expect(html).toContain("안전");
    expect(html).toContain("링크");
    expect(html).not.toMatch(/<(?:script|a|img|ul[^>]*onclick)/i);
    expect(html).not.toContain("alert(1)");
  });

  it("renders chat bold before Korean particles and inside list items", () => {
    const html = renderChatMarkdownToSafeHtml([
      "**이로하(수영복)**의 편성률이 더 높습니다.",
      "**수영복 이부키**를 선택할 수 있습니다.",
      "**시로&쿠로**에서 확인했습니다.",
      "- **이로하(수영복)**의 편성률",
    ].join("\n\n"));

    expect(html).toContain("<strong>이로하(수영복)</strong>의 편성률이 더 높습니다.");
    expect(html).toContain("<strong>수영복 이부키</strong>를 선택할 수 있습니다.");
    expect(html).toContain("<strong>시로&amp;쿠로</strong>에서 확인했습니다.");
    expect(html).toMatch(/<li>\s*<strong>이로하\(수영복\)<\/strong>의 편성률\s*<\/li>/);
    expect(html).not.toContain("**");
  });

  it("keeps spaced and unmatched double asterisks literal and leaves post Markdown unchanged", () => {
    const chatHtml = renderChatMarkdownToSafeHtml("2 ** 3\n\nunmatched ** marker");
    expect(chatHtml).toContain("2 ** 3");
    expect(chatHtml).toContain("unmatched ** marker");
    expect(chatHtml).not.toContain("<strong>");

    const postHtml = renderMarkdownToSafeHtml("**이로하(수영복)**의 편성률");
    expect(postHtml).toContain("**이로하(수영복)**의 편성률");
    expect(postHtml).not.toContain("<strong>");
  });

  it("keeps the accessible bar grid compact and renders legacy text unchanged", () => {
    const chart = renderToStaticMarkup(<AnswerBlocks blocks={[{
      type: "bar_chart", title: "사용률", unit: "fraction", categories: ["루나틱", "토먼트"],
      series: [
        { name: "미카", sourceId: "s1", subject: { type: "student", uid: "student-1" }, values: [0.0004, null] },
        { name: "아리스", sourceId: "s2", values: [0.441, 0] },
      ],
    }]} />);
    expect(chart).toContain("aria-hidden=\"true\"");
    expect(chart).toContain("<div class=\"sr-only\"><table><caption>사용률</caption>");
    expect(chart).toContain("grid-cols-[fit-content(6rem)_minmax(0,1fr)_auto]");
    expect(chart).toContain("&lt;0.1%");
    expect(chart).toContain("–");
    expect(renderToStaticMarkup(<AnswerBlocks blocks={[{ type: "plaintext", text: "**기존 평문**" }]} />)).toContain("**기존 평문**");
  });

  it("omits the legend for an unnamed points series and labels its table column", () => {
    const chart = renderToStaticMarkup(<AnswerBlocks blocks={[{
      type: "bar_chart", title: "직접 편성 비율", unit: "percent", categories: ["아코", "히마리"],
      series: [{ name: null, sourceIds: ["s1", "s2"], values: [32.3, 40.1] }],
    }]} />);
    expect(chart).not.toContain("<ul");
    expect(chart).toContain("<th scope=\"col\">값</th>");
    expect(chart).toContain("아코");
    expect(chart).toContain("40.1%");
  });

  it("plays the entrance and the bar growth only for an answer that arrived live", () => {
    const blocks = [
      { type: "plaintext" as const, text: "본문" },
      {
        type: "bar_chart" as const, title: "사용률", unit: "percent" as const, categories: ["루나틱"],
        series: [{ name: null, sourceIds: ["s1"], values: [32.3] }],
      },
    ];
    const live = renderToStaticMarkup(<AnswerBlocks blocks={blocks} reveal />);
    expect(live).toContain("v2-chat-enter");
    expect(live).toContain("--n:1");
    expect(live).toContain("v2-chat-grow");

    const opened = renderToStaticMarkup(<AnswerBlocks blocks={blocks} reveal={false} />);
    expect(opened).not.toContain("v2-chat-enter");
    expect(opened).not.toContain("--n");
  });

  it("colors a single series with the gradient and several series with distinct AI colors", () => {
    const single = renderToStaticMarkup(<AnswerBlocks blocks={[{
      type: "bar_chart", title: "사용률", unit: "percent", categories: ["루나틱"],
      series: [{ name: null, sourceIds: ["s1"], values: [32.3] }],
    }]} />);
    expect(single).toContain("bg-v2-ai-bar");

    const several = renderToStaticMarkup(<AnswerBlocks blocks={[{
      type: "bar_chart", title: "사용률", unit: "percent", categories: ["루나틱"],
      series: [
        { name: "미카", sourceId: "s1", values: [32.3] },
        { name: "아리스", sourceId: "s2", values: [12] },
      ],
    }]} />);
    expect(several).not.toContain("bg-v2-ai-bar");
    expect(several).toContain("bg-v2-ai-hue-sky");
    expect(several).toContain("bg-v2-ai-hue-violet");
  });

  describe("raid party card", () => {
    type CardBlock = Extract<AnswerBlock, { type: "raid_party" }>;
    const card = (overrides: Partial<CardBlock> = {}): CardBlock => ({
      type: "raid_party",
      sourceId: "s1",
      rank: 38_392,
      score: 39_352_561,
      boss: "hod",
      parties: [
        [
          { uid: "10059", name: "미카", studentTier: 5, weaponTier: 2, isAssist: false },
          null,
          { uid: "10000", name: "아로나", studentTier: 3, weaponTier: 0, isAssist: true },
        ],
      ],
      page: {
        raidType: "total_assault",
        seasonIndex: 92,
        defenseType: "light",
        lookup: { type: "student_filter", include: [], exclude: [{ uid: "10059", studentTier: null, weaponTier: null }] },
      },
      ...overrides,
    });
    const render = (blocks: AnswerBlock[], reveal = false) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <V2Page width="wide">
            <AnswerBlocks blocks={blocks} reveal={reveal} />
          </V2Page>
        </MemoryRouter>,
      );
    const hrefs = (html: string) => [...html.matchAll(/href="(\/raids\/[^"]+)"/g)].map((match) => match[1]);

    it("shows the rank, the score with its time, the parties, and the button to the ranks screen", () => {
      const html = render([card()]);
      expect(html).toContain("38,392위");
      expect(html).toContain("점수/시간");
      expect(html).toContain("39,352,561");
      expect(html).toMatch(/\d{2}:\d{2}\.\d{3}/);
      expect(html).toContain("상위권 편성 탐색 →");
      expect(hrefs(html)).toContain("/raids/total-assault/92/ranks?defenseType=light&amp;exclude=10059");
      expect(html).toContain("max-w-[30rem]");
    });

    it("shows the score alone when the card has no boss to place it", () => {
      const { boss: _boss, ...withoutBoss } = card();
      const html = render([withoutBoss as CardBlock]);
      expect(html).toContain("38,392위");
      expect(html).toContain("39,352,561");
      expect(html).not.toMatch(/\d{2}:\d{2}\.\d{3}/);
    });

    it("has no button when the card has no page", () => {
      const { page: _page, ...withoutPage } = card();
      const html = render([withoutPage as CardBlock]);
      expect(html).toContain("38,392위");
      expect(html).not.toContain("상위권 편성 탐색");
      expect(hrefs(html)).toEqual([]);
    });

    it("gives only the last of the cards that lead to the same address the button", () => {
      const html = render([card({ rank: 38_392 }), { type: "markdown", text: "중간" }, card({ rank: 38_395 })]);
      expect(html.match(/상위권 편성 탐색 →/g)).toHaveLength(1);
      expect(html.lastIndexOf("상위권 편성 탐색")).toBeGreaterThan(html.indexOf("38,395위"));
      expect(html.indexOf("상위권 편성 탐색")).toBeGreaterThan(html.indexOf("38,395위"));
    });

    it("keeps the button of each card that leads to a different address", () => {
      const other = card({
        rank: 20_000,
        page: { raidType: "total_assault", seasonIndex: 89, defenseType: "light", lookup: { type: "rank" } },
      });
      expect(hrefs(render([card(), other]))).toEqual([
        "/raids/total-assault/92/ranks?defenseType=light&amp;exclude=10059",
        "/raids/total-assault/89/ranks?defenseType=light&amp;page=2000",
      ]);
    });

    it("plays the entrance only for an answer that arrived live", () => {
      expect(render([card()], true)).toContain("v2-chat-enter");
      expect(render([card()], false)).not.toContain("v2-chat-enter");
    });
  });

  describe("student mentions", () => {
    const seia = { uid: "10100", name: "세이아(수영복)" };
    const mika = { uid: "10059", name: "미카" };
    function markdown(text: string, mentions: Array<[string, { uid: string; name: string }]>): AnswerBlock {
      let from = 0;
      const students = mentions.map(([words, student]) => {
        const start = text.indexOf(words, from);
        from = start + words.length;
        return { start, end: from, ...student };
      });
      return { type: "markdown", text, students, html: renderChatMarkdownToSafeHtml(text, students) };
    }
    const render = (block: AnswerBlock) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <AnswerBlocks blocks={[block]} />
        </MemoryRouter>,
      );
    // Each group that cannot wrap: the words of its chip, then what stays on its line.
    const groups = (html: string) =>
      [...html.matchAll(/<span class="whitespace-nowrap"><button.*?<\/button>(.*?)<\/span>/g)].map((match) => match[1]);
    const chipWords = (html: string) =>
      [...html.matchAll(/<button.*?<span>([^<]*)<\/span><\/span><\/button>/g)].map((match) => match[1]);

    it("draws a chip for every mention with the words as written, in paragraphs, bold text and lists", () => {
      const html = render(markdown("**수영복 세이아**를 씁니다.\n\n- 미카, A&B\n- 미카", [
        ["수영복 세이아", seia],
        ["미카", mika],
        ["미카", mika],
      ]));
      expect(chipWords(html)).toEqual(["수영복 세이아", "미카", "미카"]);
      expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(3);
      expect(html).toMatch(/<ul><li>.*A&amp;B<\/li><li>.*<\/li><\/ul>/);
      expect(html).not.toContain("data-student-uid");
      expect(html).not.toContain("**");
    });

    it("keeps the punctuation or particle after a chip on its line, and long text free to wrap", () => {
      const html = render(markdown("**미카**를 쓰고 미카, 미카입니다만은요 끝 **미카)**", [
        ["미카", mika],
        ["미카", mika],
        ["미카", mika],
        ["미카", mika],
      ]));
      expect(groups(html)).toEqual(["를", ",", "입니다만은요", "<strong>)</strong>"]);
      expect(html).toContain("</span> 쓰고 ");
      const long = render(markdown("미카abcdefghij", [["미카", mika]]));
      expect(groups(long)).toEqual(["abcdef"]);
      expect(long).toContain("</span>ghij");
    });

    it("lets two chips joined by a middle dot wrap between them", () => {
      const html = render(markdown("미카·수영복 세이아", [["미카", mika], ["수영복 세이아", seia]]));
      expect(groups(html)[0]).toBe("·");
      expect(html).toContain('·</span><wbr/><span class="whitespace-nowrap">');
    });

    it("keeps today's HTML for an answer without mentions, and shows forged spans as text", () => {
      const text = '**굵게** <span data-student-uid="1" data-student-name="x">가짜</span>';
      const html = render({ type: "markdown", text, html: renderChatMarkdownToSafeHtml(text) });
      expect(html).toContain("<p><strong>굵게</strong> 가짜</p>");
      expect(html).not.toContain("<button");
    });
  });

  describe("popular formation card", () => {
    type ComboBlock = Extract<AnswerBlock, { type: "raid_combo" }>;
    const combo = (overrides: Partial<ComboBlock> = {}): ComboBlock => ({
      type: "raid_combo",
      sourceId: "s1",
      place: 1,
      count: 2800,
      sampleSize: 20_000,
      maxRank: 1234,
      maxScore: 39_352_561,
      difficulty: "torment",
      boss: "hod",
      parties: [[{ uid: "10059", name: "미카" }, null, { uid: "10000", name: null }]],
      page: { raidType: "total_assault", seasonIndex: 92, defenseType: "light" },
      ...overrides,
    });
    const render = (block: ComboBlock) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <V2Page width="wide">
            <AnswerBlocks blocks={[block]} />
          </V2Page>
        </MemoryRouter>,
      );

    it("shows the place, usage share, difficulty, best score and rank, and the button to the formation", () => {
      const html = render(combo());
      for (const text of ["#1", "사용 비율 14%", "토먼트", "최고 점수/시간", "39,352,561", "최고 순위", "1,234위"]) {
        expect(html).toContain(text);
      }
      expect(html).toMatch(/\d{2}:\d{2}\.\d{3}/);
      expect(html).toContain("이 편성 순위 보기 →");
      expect(html).toContain('href="/raids/total-assault/92/ranks?defenseType=light&amp;exactParty=10059%2C10000"');
      expect(html).toContain('aria-label="미카 상세, 미카"');
      expect(html).toContain('aria-label="알 수 없는 학생 상세, 알 수 없는 학생"');
      expect(html).toContain("max-w-[30rem]");
    });

    it("says so when every difficulty was counted", () => {
      const { difficulty: _difficulty, ...every } = combo();
      expect(render(every as ComboBlock)).toContain("전체 난이도");
    });

    it("leaves out a difficulty it cannot name, the time without a boss and the button without a page", () => {
      const { boss: _boss, page: _page, ...bare } = combo({ difficulty: "nightmare" });
      const html = render(bare as ComboBlock);
      expect(html).toContain("사용 비율 14%");
      expect(html).not.toContain("nightmare");
      expect(html).not.toMatch(/\d{2}:\d{2}\.\d{3}/);
      expect(html).not.toContain("이 편성 순위 보기");
    });
  });

  describe("chart faces", () => {
    const chart = (categoryStudents?: Array<string | null>) =>
      renderToStaticMarkup(
        <AnswerBlocks
          blocks={[{
            type: "bar_chart", title: "사용률", unit: "percent", categories: ["미카", "합계"],
            series: [{ name: null, sourceIds: ["s1"], values: [32.3, 40] }],
            ...(categoryStudents ? { categoryStudents } : {}),
          }]}
        />,
      );

    it("shows the student's face before a student label only", () => {
      const html = chart(["10059", null]);
      expect(html.match(/<img[^>]*>/g)).toHaveLength(1);
      expect(html).toMatch(/<img src="[^"]*10059[^"]*" alt="" class="size-5 shrink-0 rounded-full object-cover"/);
      expect(html).toMatch(/<img[^>]*><span class="min-w-0">미카<\/span>/);
      expect(html).toContain("fit-content(7.625rem)");
    });

    it("keeps the chart without faces as narrow as before", () => {
      const html = chart();
      expect(html).not.toContain("<img");
      expect(html).toContain("grid-cols-[fit-content(6rem)_minmax(0,1fr)_auto]");
    });
  });
});
