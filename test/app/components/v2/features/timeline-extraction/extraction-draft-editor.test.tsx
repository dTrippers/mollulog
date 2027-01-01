/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { WalkthroughEditorForm } from "~/components/v2/features/walkthroughs/WalkthroughEditorForm";
import { timelineDraftFromExtraction } from "~/domain/timeline-extraction-draft";
import {
  extractionCast,
  extractionContext,
  extractionParty,
} from "../../../../../helpers/timeline-extraction-fixtures";
import { installLayoutTestEnv } from "../../layout/layout-test-env";

const student = { uid: "s1", name: "시로코", role: "striker" as const, initialTier: 3, equipmentSlots: 3 };
const bosses = [
  { uid: "binah", name: "비나", defenseTypes: ["heavy" as const], terrains: ["outdoor" as const], partySize: 6 as const },
];
const draftStorageKey = "walkthrough-timeline:draft:extraction:ex1";

// The editor opened from an extraction that missed a star tier and the student of one EX use.
function openEditor() {
  let uid = 0;
  const initialValue = timelineDraftFromExtraction({
    videoTitle: "비나 토먼트",
    result: {
      casts: [extractionCast(), extractionCast({ videoSec: 20, studentUid: null })],
      parties: [extractionParty([["s1", null]])],
    },
    context: extractionContext,
    partySize: 6,
    knownStudentUids: new Set(["s1"]),
    createUid: () => `uid${uid++}`,
  });
  const action = jest.fn(async () => null);
  const router = createMemoryRouter([
    {
      path: "/",
      action,
      element: (
        <WalkthroughEditorForm
          pageTitle="타임라인 작성"
          initialValue={initialValue}
          students={[student as never]}
          bosses={bosses}
          recruitedSnapshots={{}}
          draftStorageKey={draftStorageKey}
          actionError={null}
          sourceVideo={{ youtubeId: "abcdefghijk", title: "비나 토먼트", channelTitle: "채널" }}
        />
      ),
    },
  ]);
  render(<RouterProvider router={router} />);
  return { action };
}

beforeEach(() => {
  installLayoutTestEnv();
  localStorage.clear();
});

describe("the editor on an extracted draft", () => {
  it("opens it, names what is missing, and does not save it", async () => {
    const { action } = openEditor();

    expect(await screen.findByDisplayValue("비나 토먼트")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "저장" })[0]);

    expect(screen.getByText("파티 1 학생의 성급을 모두 입력해 주세요.")).toBeTruthy();
    expect(screen.getByText("파티 1 타임라인 2단계의 빈 내용을 채우거나 지워 주세요.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("neither shows nor overwrites the draft of another timeline", async () => {
    const other = JSON.stringify({ version: 2, title: "다른 타임라인", visibility: "private" });
    localStorage.setItem("walkthrough-timeline:draft:new", other);
    openEditor();

    expect(await screen.findByDisplayValue("비나 토먼트")).toBeTruthy();
    expect(screen.queryByDisplayValue("다른 타임라인")).toBeNull();
    expect(localStorage.getItem("walkthrough-timeline:draft:new")).toBe(other);
  });
});
