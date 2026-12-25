/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FormField } from "~/components/v2/primitives/FormField";
import { StudentSelect } from "~/components/v2/features/students/StudentSelect";

const students = [
  { uid: "10000", name: "호시노" },
  { uid: "10001", name: "호시노(수영복)" },
  { uid: "10002", name: "아리스" },
  { uid: "10003", name: "시로코*테러", altNames: ["쿠로코"] },
];

function renderSelect(props: Partial<React.ComponentProps<typeof StudentSelect>> = {}) {
  return render(
    <form>
      <FormField label="프로필 학생" optional hint="하나만 고를 수 있어요" error={props["aria-invalid"] ? "오류" : undefined}>
        {(control) => (
          <StudentSelect
            {...control}
            name="profileStudentId"
            students={students}
            placeholder="프로필 학생 선택"
            {...props}
          />
        )}
      </FormField>
    </form>,
  );
}

function hiddenValue(container: HTMLElement) {
  return (container.querySelector('input[name="profileStudentId"]') as HTMLInputElement).value;
}

async function openList() {
  const trigger = screen.getByRole("button", { name: /프로필 학생/ });
  fireEvent.click(trigger);
  await screen.findByRole("listbox");
  return trigger;
}

describe("StudentSelect", () => {
  it("shows the placeholder and an empty hidden input while nothing is chosen", () => {
    const { container } = renderSelect();

    expect(screen.getByText("프로필 학생 선택")).toBeTruthy();
    expect(hiddenValue(container)).toBe("");
    expect(container.querySelector('input[name="profileStudentId"]')?.getAttribute("type")).toBe("hidden");
  });

  it("shows the chosen student with the variant and carries the uid in the hidden input", () => {
    const { container } = renderSelect({ defaultValue: "10001" });

    const trigger = screen.getByRole("button", { name: /프로필 학생/ });
    expect(within(trigger).getByText("호시노")).toBeTruthy();
    expect(within(trigger).getByText("수영복")).toBeTruthy();
    expect(hiddenValue(container)).toBe("10001");
  });

  it("ignores a default that is not in the list", () => {
    const { container } = renderSelect({ defaultValue: "99999" });

    expect(screen.getByText("프로필 학생 선택")).toBeTruthy();
    expect(hiddenValue(container)).toBe("");
  });

  it("names the trigger by the label and the chosen student, and passes the field's aria props to it", () => {
    renderSelect({ defaultValue: "10002", "aria-invalid": true });

    const trigger = screen.getByRole("button", { name: "프로필 학생 아리스" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-invalid")).toBe("true");
    const describedBy = trigger.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(describedBy).toContain(screen.getByText("오류").id);
    expect(describedBy).toContain(screen.getByText("하나만 고를 수 있어요").id);
  });

  it("opens a searchable list with every student, each named with its variant", async () => {
    renderSelect();
    const trigger = await openList();

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.getAttribute("aria-label"))).toEqual([
      "호시노",
      "호시노(수영복)",
      "아리스",
      "시로코(테러)",
    ]);
    expect(options.every((option) => option.getAttribute("aria-selected") === "false")).toBe(true);
    // The search field takes the focus, so the user can type at once.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "학생 이름 검색" })));
  });

  it("filters by name and by an initial consonant or a half-typed syllable, as the 1.x select does", async () => {
    renderSelect();
    await openList();
    const search = screen.getByRole("searchbox", { name: "학생 이름 검색" });

    fireEvent.change(search, { target: { value: "아리" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    expect(screen.getByRole("option", { name: "아리스" })).toBeTruthy();

    fireEvent.change(search, { target: { value: "ㅎ" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    expect(screen.getByRole("option", { name: "호시노(수영복)" })).toBeTruthy();

    fireEvent.change(search, { target: { value: "시ㄹ" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    expect(screen.getByRole("option", { name: "시로코(테러)" })).toBeTruthy();

    fireEvent.change(search, { target: { value: "없는 이름" } });
    await waitFor(() => expect(screen.queryAllByRole("option")).toHaveLength(0));
    expect(screen.getByText("검색 결과가 없어요")).toBeTruthy();
  });

  it("finds a student by the name on screen and by an alias", async () => {
    renderSelect();
    await openList();
    const search = screen.getByRole("searchbox", { name: "학생 이름 검색" });

    for (const text of ["시로코(테러)", "시로코*테러", "쿠로코"]) {
      fireEvent.change(search, { target: { value: text } });
      await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
      expect(screen.getByRole("option", { name: "시로코(테러)" })).toBeTruthy();
      fireEvent.change(search, { target: { value: "" } });
      await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(4));
    }
  });

  it("moves to the first match when the arrow key follows the typing at once", async () => {
    renderSelect();
    await openList();
    const search = screen.getByRole("searchbox", { name: "학생 이름 검색" });
    await waitFor(() => expect(document.activeElement).toBe(search));

    fireEvent.change(search, { target: { value: "아리스" } });
    fireEvent.keyDown(search, { key: "ArrowDown" });

    const option = screen.getByRole("option", { name: "아리스" });
    expect(screen.getAllByRole("option")).toEqual([option]);
    expect(document.activeElement).toBe(option);
    // The delayed search of the field changes nothing afterwards.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(document.activeElement).toBe(option);
  });

  it("leaves the arrow keys to the search field while composing or with a modifier key", async () => {
    renderSelect();
    await openList();
    const search = screen.getByRole("searchbox", { name: "학생 이름 검색" });
    await waitFor(() => expect(document.activeElement).toBe(search));

    for (const init of [{ isComposing: true }, { shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      // `fireEvent` returns false when the handler took the key.
      expect(fireEvent.keyDown(search, { key: "ArrowDown", ...init })).toBe(true);
      expect(document.activeElement).toBe(search);
    }
  });

  it("puts the first match in the tab order when the search leaves the chosen student out", async () => {
    renderSelect({ defaultValue: "10002" });
    await openList();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "호시노" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
    expect(screen.getAllByRole("option").map((option) => option.tabIndex)).toEqual([0, -1]);
  });

  it("chooses a student by click, closes the list, returns the focus and fills the hidden input", async () => {
    const onChange = jest.fn();
    const { container } = renderSelect({ onChange });
    const trigger = await openList();

    fireEvent.click(screen.getByRole("option", { name: "호시노(수영복)" }));

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onChange).toHaveBeenCalledWith("10001");
    expect(hiddenValue(container)).toBe("10001");
    expect(within(trigger).getByText("수영복")).toBeTruthy();
    expect(document.activeElement).toBe(trigger);
  });

  it("marks the chosen student in the list and keeps the search empty when it opens again", async () => {
    renderSelect({ defaultValue: "10002" });
    await openList();

    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.getAttribute("aria-selected"))).toEqual(["false", "false", "true", "false"]);
    // Only the chosen student is in the tab order.
    expect(options.map((option) => option.tabIndex)).toEqual([-1, -1, 0, -1]);
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  });

  it("moves between the search field and the options with the arrow keys, Home and End", async () => {
    renderSelect();
    await openList();
    const search = screen.getByRole("searchbox", { name: "학생 이름 검색" });
    const options = screen.getAllByRole("option");
    await waitFor(() => expect(document.activeElement).toBe(search));

    fireEvent.keyDown(search, { key: "ArrowUp" });
    expect(document.activeElement).toBe(search);
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[0]);
    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[1]);
    fireEvent.keyDown(options[1], { key: "End" });
    expect(document.activeElement).toBe(options[3]);
    fireEvent.keyDown(options[3], { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[3]);
    fireEvent.keyDown(options[3], { key: "Home" });
    expect(document.activeElement).toBe(options[0]);
    fireEvent.keyDown(options[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(search);
  });

  it("closes on Escape and gives the focus back to the trigger without changing the choice", async () => {
    const { container } = renderSelect({ defaultValue: "10000" });
    const trigger = await openList();

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(hiddenValue(container)).toBe("10000");
  });

  it("closes when the trigger is pressed again", async () => {
    renderSelect();
    const trigger = await openList();

    fireEvent.click(trigger);

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("has no control that clears the choice", async () => {
    renderSelect({ defaultValue: "10000" });
    await openList();

    expect(screen.queryByRole("button", { name: /해제|지우기|비우기|삭제/ })).toBeNull();
  });
});
