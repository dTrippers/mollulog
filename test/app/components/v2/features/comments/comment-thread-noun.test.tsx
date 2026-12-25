/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { CommentThread, formatRelativePast } from "~/components/v2/features/comments/CommentThread";
import type { UtcIsoString } from "~/lib/date-time";
import type { NestedComment } from "~/models/content";
import { stubCoarsePointer } from "./pointer-media-stub";

const NOW = "2026-12-20T12:00:00.000Z" as UtcIsoString;

const own: NestedComment = {
  uid: "c1",
  body: "내 글",
  visibility: "public",
  pinned: false,
  createdAt: "2026-12-20T11:00:00.000Z",
  sensei: { me: true, username: "arona", profileStudentId: null },
  subcomments: [
    {
      uid: "r1",
      body: "내 답글",
      visibility: "public",
      pinned: false,
      createdAt: "2026-12-20T11:30:00.000Z",
      sensei: { me: true, username: "arona", profileStudentId: null },
    },
  ],
};

const actions = { canReply: true, onReply: jest.fn(), onUpdate: jest.fn(), onDelete: jest.fn() };

function renderThread(noun?: "opinion" | "comment") {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <CommentThread comments={[own]} now={NOW} submitting={false} actions={actions} noun={noun} />
      ),
    },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

describe("CommentThread noun", () => {
  let confirm: jest.SpiedFunction<typeof window.confirm>;
  beforeEach(() => {
    stubCoarsePointer(false);
    // jsdom has no layout, so it does not define scrollIntoView (an opened editor scrolls itself into view).
    Element.prototype.scrollIntoView = jest.fn();
    confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  });
  afterEach(() => confirm.mockRestore());

  it("calls an entry of a feed post a comment (댓글) in every label", () => {
    renderThread("comment");
    // The top-level entry and the reply each have their own menu; only the top-level entry's labels follow the noun.
    expect(screen.getAllByRole("button", { name: "댓글 수정" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "댓글 삭제" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "댓글 메뉴" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /의견/ })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "댓글 삭제" })[0]);
    expect(confirm).toHaveBeenCalledWith("댓글을 삭제할까요?");

    fireEvent.click(screen.getAllByRole("button", { name: "댓글 수정" })[0]);
    expect(screen.getByRole("textbox", { name: "댓글 수정" })).toBeTruthy();
    expect(screen.getByPlaceholderText("댓글을 수정해주세요")).toBeTruthy();
  });

  it("keeps 의견 on event and student pages, which do not pass a noun", () => {
    renderThread();
    expect(screen.getAllByRole("button", { name: "의견 수정" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "의견 삭제" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "의견 메뉴" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /댓글/ })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "의견 삭제" })[0]);
    expect(confirm).toHaveBeenCalledWith("의견을 삭제할까요?");

    fireEvent.click(screen.getAllByRole("button", { name: "의견 수정" })[0]);
    expect(screen.getByRole("textbox", { name: "의견 수정" })).toBeTruthy();
    expect(screen.getByPlaceholderText("의견을 수정해주세요")).toBeTruthy();
  });

  it("keeps the reply wording of 답글 whichever noun the thread uses", () => {
    renderThread("comment");
    // The second edit button belongs to the reply.
    fireEvent.click(screen.getAllByRole("button", { name: "댓글 수정" })[1]);
    expect(screen.getByRole("textbox", { name: "답글 수정" })).toBeTruthy();
    expect(screen.getByPlaceholderText("답글을 수정해주세요")).toBeTruthy();
  });
});

describe("formatRelativePast", () => {
  const at = (iso: string) => formatRelativePast(iso as UtcIsoString, NOW);

  it("reads 방금 for less than a minute, not 1분 전", () => {
    expect(at("2026-12-20T12:00:00.000Z")).toBe("방금");
    expect(at("2026-12-20T11:59:30.000Z")).toBe("방금");
    expect(at("2026-12-20T11:59:00.001Z")).toBe("방금");
    // A timestamp slightly ahead of now (clock skew) is also just now.
    expect(at("2026-12-20T12:00:20.000Z")).toBe("방금");
  });

  it("keeps minutes, hours and days from the first full unit", () => {
    expect(at("2026-12-20T11:59:00.000Z")).toBe("1분 전");
    expect(at("2026-12-20T11:30:00.000Z")).toBe("30분 전");
    expect(at("2026-12-20T11:00:00.000Z")).toBe("1시간 전");
    expect(at("2026-12-19T12:00:00.000Z")).toBe("1일 전");
  });
});
