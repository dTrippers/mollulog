/** @jest-environment jsdom */
import { afterEach, describe, expect, it } from "@jest/globals";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { StudentRelationshipStory } from "~/domain/student-relationship-stories";
import StudentRelationshipStoryList, {
  StudentRelationshipStorySection,
} from "~/routes/students.$id._components/StudentRelationshipStoryList";

afterEach(cleanup);

const stories: StudentRelationshipStory[] = [
  { uid: "jp-1", episode: 1, title: "첫 화", favorRank: 2, pyroxeneAmount: 1200, memoryLobby: false },
  { uid: "jp-3", episode: 3, title: "셋째 화", favorRank: 10, pyroxeneAmount: 0, memoryLobby: true },
  { uid: "jp-7", episode: 7, title: "일곱째 화", favorRank: 30, pyroxeneAmount: 40, memoryLobby: false },
];

function rowOf(title: string): HTMLElement {
  const row = screen.getByText(title).closest("li");
  if (!row) throw new Error(`no row for ${title}`);
  return row;
}

/** The requirement cell's visible face: the heart, then the rank and its state. */
function visibleRequirement(title: string): HTMLElement {
  const face = rowOf(title).querySelector<HTMLElement>("[aria-hidden='true']:has(> svg)");
  if (!face) throw new Error(`no requirement for ${title}`);
  // The heart comes before the rank (design-system-v2.md, `text-v2-relationship`).
  expect(face.firstChild?.nodeName.toLowerCase()).toBe("svg");
  return face;
}

/** The requirement's accessible name, read by screen readers only. */
function requirementName(title: string, name: string): HTMLElement {
  const element = within(rowOf(title)).getByText(name);
  expect(element.className.split(" ")).toContain("sr-only");
  return element;
}

describe("StudentRelationshipStoryList", () => {
  it("shows each episode's number, title, requirement and rewards, with no Korean-server mark", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    expect(within(rowOf("첫 화")).getByText("1화")).toBeTruthy();
    expect(within(rowOf("셋째 화")).getByText("메모리얼 로비")).toBeTruthy();
    expect(within(rowOf("일곱째 화")).getByText("7화")).toBeTruthy();
    expect(screen.queryByText("한국 서버 미출시")).toBeNull();
  });

  it("shows the requirement as the relationship heart and the rank, named 인연 랭크 {n}, without a rank", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    for (const [title, rank] of [
      ["첫 화", 2],
      ["셋째 화", 10],
      ["일곱째 화", 30],
    ] as const) {
      expect(visibleRequirement(title).textContent).toBe(`${rank}`);
      expect(visibleRequirement(title).querySelector("svg")?.getAttribute("class")).toContain("text-v2-relationship");
      requirementName(title, `인연 랭크 ${rank}`);
    }
  });

  it("gives every episode met or not met once a rank is set, and follows a changed rank", () => {
    const { rerender } = render(<StudentRelationshipStoryList stories={stories} bond={5} />);

    expect(visibleRequirement("첫 화").textContent).toBe("2 달성");
    requirementName("첫 화", "인연 랭크 2 달성");
    expect(visibleRequirement("셋째 화").textContent).toBe("10 필요");
    requirementName("셋째 화", "인연 랭크 10 필요");
    expect(visibleRequirement("일곱째 화").textContent).toBe("30 필요");
    requirementName("일곱째 화", "인연 랭크 30 필요");

    rerender(<StudentRelationshipStoryList stories={stories} bond={30} />);

    expect(visibleRequirement("셋째 화").textContent).toBe("10 달성");
    expect(visibleRequirement("일곱째 화").textContent).toBe("30 달성");
    requirementName("일곱째 화", "인연 랭크 30 달성");
  });

  it("shows a pyroxene reward as the currency 3 image named 청휘석 beside the full amount, and nothing without one", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    const pyroxene = within(rowOf("첫 화")).getByRole("img", { name: "청휘석" });
    expect(pyroxene.getAttribute("src")).toBe("https://assets.baql.net/images/resources/currencies/3.webp");
    expect(pyroxene.closest("[title]")?.getAttribute("title")).toBe("청휘석");
    expect(pyroxene.closest("span.relative")?.parentElement?.textContent).toBe("1,200");
    expect(within(rowOf("셋째 화")).queryByRole("img", { name: "청휘석" })).toBeNull();
  });
});

describe("StudentRelationshipStorySection", () => {
  it("shows the heading and the episodes", () => {
    render(<StudentRelationshipStorySection stories={stories} status="available" bond={null} />);

    expect(screen.getByRole("heading", { name: "인연 스토리" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("is left out when there are no episodes", () => {
    const { container } = render(<StudentRelationshipStorySection stories={[]} status="available" bond={5} />);

    expect(container.innerHTML).toBe("");
  });

  it("shows the heading with a failure notice, not an empty list, when the stories failed to load", () => {
    render(<StudentRelationshipStorySection stories={null} status="failed" bond={5} />);

    expect(screen.getByRole("heading", { name: "인연 스토리" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("인연 스토리를 불러오지 못했어요.");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
