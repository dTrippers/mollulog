/** @jest-environment jsdom */
import "../../layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RelationshipStudentPicker } from "~/components/v2/features/relationship/RelationshipStudentPicker";

const students = [
  { uid: "aru", name: "아루", currentLevel: 20, order: 1, hasSavedState: true },
  { uid: "hoshino", name: "호시노(무장)", currentLevel: 50, order: 2, hasSavedState: true },
  { uid: "mika", name: "미카", currentLevel: null, order: 3, hasSavedState: false },
  { uid: "target-only", name: "하루나", currentLevel: null, order: 4, hasSavedState: true },
];

afterEach(cleanup);

function renderPicker(props: Partial<Parameters<typeof RelationshipStudentPicker>[0]> = {}) {
  const onSelectStudentUid = jest.fn();
  render(
    <RelationshipStudentPicker
      students={students}
      selectedStudentUid={null}
      nullableSemantics={false}
      onSelectStudentUid={onSelectStudentUid}
      {...props}
    />,
  );
  return onSelectStudentUid;
}

// The clear-search button is not a student row.
const listed = () =>
  screen
    .queryAllByRole("button")
    .filter((button) => button.getAttribute("aria-label") !== "검색어 지우기")
    .map((button) => button.textContent);

// The search field reports its value after a short pause.
async function search(query: string) {
  fireEvent.change(screen.getByRole("searchbox", { name: "학생 이름으로 찾기" }), { target: { value: query } });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
}

describe("RelationshipStudentPicker", () => {
  it("lists the students with a saved rank, highest rank first", () => {
    renderPicker();

    expect(listed()).toEqual(["호시노(무장)인연 랭크 50", "아루인연 랭크 20"]);
  });

  it("lists the students with any saved state when ranks may be empty", () => {
    renderPicker({ nullableSemantics: true });

    expect(listed()).toEqual(["호시노(무장)인연 랭크 50", "아루인연 랭크 20", "하루나랭크 미입력"]);
  });

  it("lists every student on the first screen only while nothing is saved", () => {
    renderPicker({ showAllWhenNoneSaved: true });
    expect(listed()).toEqual(["호시노(무장)인연 랭크 50", "아루인연 랭크 20"]);

    cleanup();
    const unsaved = students.map((student) => ({ ...student, currentLevel: null, hasSavedState: false }));
    renderPicker({ students: unsaved, showAllWhenNoneSaved: true });
    expect(listed()).toHaveLength(4);
  });

  it("searches every student by name, including the ones without a saved rank", async () => {
    renderPicker();

    await search("미카");
    expect(listed()).toEqual(["미카랭크 미입력"]);
  });

  it("says so when a search finds nobody and when nothing is saved yet", async () => {
    renderPicker({ students: [] });
    expect(screen.getByText("학생 이름을 검색해서 계산을 시작해보세요.")).toBeTruthy();

    await search("없는이름");
    expect(screen.getByText("검색 결과가 없어요")).toBeTruthy();
  });

  it("marks the chosen student and reports a pressed one", () => {
    const onSelect = renderPicker({ selectedStudentUid: "aru" });

    expect(screen.getByRole("button", { name: /^아루/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: /^호시노/ }).getAttribute("aria-current")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^호시노/ }));
    expect(onSelect).toHaveBeenCalledWith("hoshino");
  });

  describe("in a capped list", () => {
    const ROW = 40;
    const VIEW = 200;
    const many = Array.from({ length: 30 }, (_, index) => ({
      uid: `s${index}`,
      name: `학생${index}`,
      currentLevel: 50 - index,
      order: index,
      hasSavedState: true,
    }));

    beforeEach(() => {
      // jsdom has no layout, so the rows get a fixed height inside a list of a fixed height.
      jest.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(VIEW);
      jest.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(many.length * ROW);
      jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const list = this.closest("ul");
        const row = this.closest("li");
        const top = list && row ? [...list.children].indexOf(row) * ROW - list.scrollTop : 0;
        return new DOMRect(0, top, 100, row ? ROW : VIEW);
      });
    });
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("brings the chosen student's row into view, and leaves the list alone when it already shows", () => {
      renderPicker({ students: many, selectedStudentUid: "s20" });
      expect(screen.getByRole("list").scrollTop).toBe(20 * ROW - (VIEW - ROW) / 2);

      cleanup();
      renderPicker({ students: many, selectedStudentUid: "s2" });
      expect(screen.getByRole("list").scrollTop).toBe(0);
    });

    it("starts a search at its first result and returns to the chosen student after it", async () => {
      renderPicker({ students: many, selectedStudentUid: "s20" });

      await search("학생");
      expect(screen.getByRole("list").scrollTop).toBe(0);
      await search("");
      expect(screen.getByRole("list").scrollTop).toBe(20 * ROW - (VIEW - ROW) / 2);
    });
  });
});
