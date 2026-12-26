import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import type { AnswerLink } from "~/models/al1s-question-contract";
import { AnswerLinks } from "~/routes/chat._components/AnswerLinks";

function render(links: AnswerLink[]) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <AnswerLinks links={links} />
    </MemoryRouter>,
  );
}

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);

describe("chat answer links", () => {
  it("opens the screen each link names", () => {
    const html = render([
      { type: "student", uid: "20061", name: "카스미(수영복)", view: "profile" },
      { type: "student", uid: "10059", name: "미카", view: "statistics" },
      { type: "event", uid: "summer-sky-promise", eventUid: "848", name: "여름 하늘의 프로미스" },
      { type: "raid", raidType: "elimination", seasonIndex: 38, bossName: "게부라", boss: "geburah", view: "students" },
      { type: "raid", raidType: "total_assault", seasonIndex: 90, bossName: "드럼통 게", view: "overview" },
      { type: "page", page: "recruit_recommendation" },
    ]);
    expect(hrefs(html)).toEqual([
      "/students/20061",
      "/students/10059/statistics",
      "/events/summer-sky-promise",
      "/raids/grand-assault/38/students",
      "/raids/total-assault/90",
      "/ai/recruit",
    ]);
    expect(html).toContain("대결전 · 학생 메타");
    expect(html).toContain("총력전 · 시즌 90");
    expect(html).toContain("events/icon/848_kr.webp");
  });

  it("shows nothing when no link has a page", () => {
    expect(
      render([{ type: "raid", raidType: "allied", seasonIndex: 1, bossName: "세트의 분노", view: "overview" }]),
    ).toBe("");
  });
});
