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

  /** The visible face's state: the rank's color, and whether a check follows the rank. */
  function requirementState(title: string) {
    const face = visibleRequirement(title);
    const svgs = [...face.querySelectorAll("svg")];
    return {
      text: face.textContent,
      color: (face.parentElement?.className.split(" ") ?? []).filter((name) => name.startsWith("text-v2-")),
      check: svgs.length === 2 && (svgs[1]?.getAttribute("class") ?? "").includes("text-v2-success"),
    };
  }

  it("shows the requirement without a rank in the secondary color, with no check", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    expect(requirementState("첫 화")).toEqual({ text: "2", color: ["text-v2-fg-secondary"], check: false });
    requirementName("첫 화", "인연 랭크 2");
  });

  it("marks a met episode with a green check after the rank and dims an unmet one, with no 달성 or 필요 text", () => {
    const { rerender } = render(<StudentRelationshipStoryList stories={stories} bond={5} />);

    expect(requirementState("첫 화")).toEqual({ text: "2", color: ["text-v2-fg-secondary"], check: true });
    requirementName("첫 화", "인연 랭크 2 달성");
    expect(requirementState("셋째 화")).toEqual({ text: "10", color: ["text-v2-fg-tertiary"], check: false });
    requirementName("셋째 화", "인연 랭크 10 필요");
    expect(requirementState("일곱째 화")).toEqual({ text: "30", color: ["text-v2-fg-tertiary"], check: false });
    requirementName("일곱째 화", "인연 랭크 30 필요");
    // The heart keeps its color in every state.
    expect(visibleRequirement("셋째 화").querySelector("svg")?.getAttribute("class")).toContain("text-v2-relationship");

    rerender(<StudentRelationshipStoryList stories={stories} bond={30} />);

    expect(requirementState("셋째 화")).toEqual({ text: "10", color: ["text-v2-fg-secondary"], check: true });
    expect(requirementState("일곱째 화")).toEqual({ text: "30", color: ["text-v2-fg-secondary"], check: true });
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

describe("StudentRelationshipStoryList 메모리얼 로비", () => {
  /** The row's own grid cells: on one line the episode, title, 인연 랭크 and 청휘석; the title line wraps the first two. */
  function cellsOf(title: string): Element[] {
    const row = rowOf(title);
    const titleLine = row.firstElementChild;
    if (!titleLine) throw new Error(`no title line for ${title}`);
    return [...titleLine.children, ...[...row.children].slice(1)];
  }

  it("lays every row on four columns, 화 | title | 인연 랭크 | 청휘석", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    const list = screen.getByRole("list");
    expect(list.className).toContain(
      "@min-[28rem]/relationship-stories:grid-cols-[max-content_minmax(0,1fr)_max-content_max-content]",
    );
    for (const title of ["첫 화", "셋째 화", "일곱째 화"]) {
      expect(cellsOf(title)).toHaveLength(4);
      expect(rowOf(title).children).toHaveLength(3);
    }
  });

  it("puts 메모리얼 로비 right after the title in the title cell, so every row ends at its 청휘석 cell", () => {
    render(<StudentRelationshipStoryList stories={stories} bond={null} />);

    const lobby = within(rowOf("셋째 화")).getByText("메모리얼 로비");
    const title = within(rowOf("셋째 화")).getByText("셋째 화");
    expect(lobby.parentElement).toBe(title.parentElement);
    expect(title.nextElementSibling).toBe(lobby);
    // The title cell is the second cell of the row, before the 인연 랭크 and 청휘석 cells.
    expect(cellsOf("셋째 화")[1]).toBe(title.parentElement);
    expect(cellsOf("셋째 화")[3]?.textContent).not.toContain("메모리얼 로비");
    expect(within(rowOf("첫 화")).queryByText("메모리얼 로비")).toBeNull();
    expect(cellsOf("첫 화")[3]?.textContent).toBe("1,200");
  });

  it("switches between the two-line and one-line rows by the section's width, not the screen's", () => {
    render(<StudentRelationshipStorySection stories={stories} status="available" bond={null} />);

    const section = screen.getByRole("region", { name: "인연 스토리" });
    expect(section.className).toContain("@container/relationship-stories");
    const list = within(section).getByRole("list");
    expect(list.className).not.toMatch(/(^|\s)md:/);
    expect(rowOf("첫 화").firstElementChild?.className).toContain("@min-[28rem]/relationship-stories:contents");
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
