import { describe, expect, it } from "@jest/globals";
import {
  formatFeedPostTime,
  getFeedPickupSummary,
  getFeedPostTimestamp,
  getFeedPostTypeLabel,
  getLatestFeedComments,
  getPickupAvatarSummary,
  groupFeedPosts,
} from "~/components/v2/features/feed/feed-model";
import type { NestedCommunityComment } from "~/models/community";

describe("getPickupAvatarSummary", () => {
  it("shows up to three students in full", () => {
    expect(getPickupAvatarSummary([])).toEqual({ visible: [], remainingCount: 0 });
    expect(getPickupAvatarSummary(["a", "b", "c"])).toEqual({ visible: ["a", "b", "c"], remainingCount: 0 });
  });

  it("shows two avatars and the rest as a count from four students", () => {
    expect(getPickupAvatarSummary(["a", "b", "c", "d"])).toEqual({ visible: ["a", "b"], remainingCount: 2 });
    expect(getPickupAvatarSummary(["a", "b", "c", "d", "e", "f"])).toEqual({ visible: ["a", "b"], remainingCount: 4 });
  });
});

describe("getFeedPostTimestamp", () => {
  const base = { displayAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" };

  it("marks a user post updated after it was displayed as edited", () => {
    expect(
      getFeedPostTimestamp({ origin: "user", ...base, updatedAt: "2026-11-02T00:00:00Z" }, "Asia/Seoul").edited,
    ).toBe(true);
    expect(getFeedPostTimestamp({ origin: "user", ...base }, "Asia/Seoul").edited).toBe(false);
  });

  it("never marks a curated post as edited", () => {
    expect(
      getFeedPostTimestamp({ origin: "curated", ...base, updatedAt: "2026-11-02T00:00:00Z" }, "Asia/Seoul").edited,
    ).toBe(false);
  });
});

describe("getFeedPostTypeLabel", () => {
  it("labels the post types", () => {
    expect(getFeedPostTypeLabel("student_review")).toBe("학생 평가");
    expect(getFeedPostTypeLabel("recruitment_result")).toBe("모집 결과");
  });
});

describe("formatFeedPostTime", () => {
  const now = "2026-12-20T12:00:00Z";

  it("reads a post's age for a week", () => {
    expect(formatFeedPostTime("2026-12-20T11:30:00Z", now, "Asia/Seoul")).toBe("30분 전");
    expect(formatFeedPostTime("2026-12-20T11:59:40Z", now, "Asia/Seoul")).toBe("방금");
    expect(formatFeedPostTime("2026-12-20T03:00:00Z", now, "Asia/Seoul")).toBe("9시간 전");
    expect(formatFeedPostTime("2026-12-14T13:00:00Z", now, "Asia/Seoul")).toBe("5일 전");
  });

  it("switches to the date at seven days, in the display time zone", () => {
    expect(formatFeedPostTime("2026-12-13T12:00:00Z", now, "Asia/Seoul")).toBe("2026/12/13");
    // 16:00 UTC is already the next day in Seoul, so the date shown depends on the time zone.
    expect(formatFeedPostTime("2026-12-12T16:00:00Z", now, "Asia/Seoul")).toBe("2026/12/13");
    expect(formatFeedPostTime("2026-12-12T16:00:00Z", now, "UTC")).toBe("2026/12/12");
  });

  it("reads the same text for the same inputs, so the server HTML and the first client render agree", () => {
    expect(formatFeedPostTime("2026-12-20T03:00:00Z", now, "Asia/Seoul")).toBe(
      formatFeedPostTime("2026-12-20T03:00:00Z", now, "Asia/Seoul"),
    );
  });
});

describe("getFeedPickupSummary", () => {
  it("shows up to seven pickup students in full", () => {
    const seven = ["1", "2", "3", "4", "5", "6", "7"];
    expect(getFeedPickupSummary(seven)).toEqual({ visible: seven, remainingCount: 0 });
  });

  it("shows five and the rest as a count from eight", () => {
    expect(getFeedPickupSummary(["1", "2", "3", "4", "5", "6", "7", "8"])).toEqual({
      visible: ["1", "2", "3", "4", "5"],
      remainingCount: 3,
    });
  });
});

describe("groupFeedPosts", () => {
  const post = (uid: string, username: string | null, overrides: Record<string, unknown> = {}) => ({
    uid,
    postType: "student_review" as const,
    origin: (username ? "user" : "curated") as "user" | "curated",
    author: username ? { username } : null,
    sourceName: username ? null : "채널",
    ...overrides,
  });

  it("groups consecutive posts of one author and type", () => {
    const groups = groupFeedPosts([post("1", "a"), post("2", "a"), post("3", "b"), post("4", "a")]);
    expect(groups.map((group) => group.map((item) => item.uid))).toEqual([["1", "2"], ["3"], ["4"]]);
  });

  it("starts a new group when the post type changes", () => {
    const groups = groupFeedPosts([post("1", "a"), post("2", "a", { postType: "event_opinion" })]);
    expect(groups).toHaveLength(2);
  });

  it("groups curated posts of the same source only", () => {
    const groups = groupFeedPosts([post("1", null), post("2", null), post("3", null, { sourceName: "다른 채널" })]);
    expect(groups.map((group) => group.length)).toEqual([2, 1]);
  });

  it("never groups a user's post with a curated post", () => {
    expect(groupFeedPosts([post("1", "a"), post("2", null)])).toHaveLength(2);
  });
});

describe("getLatestFeedComments", () => {
  const comment = (uid: string, createdAt: string, subcomments: NestedCommunityComment[] = []) =>
    ({ uid, createdAt, subcomments }) as unknown as NestedCommunityComment;

  it("returns the newest two comments or replies, oldest first", () => {
    const comments = [
      comment("c1", "2026-12-01T00:00:00Z", [comment("r1", "2026-12-04T00:00:00Z")]),
      comment("c2", "2026-12-02T00:00:00Z"),
      comment("c3", "2026-12-03T00:00:00Z"),
    ];
    expect(getLatestFeedComments(comments).map((item) => item.uid)).toEqual(["c3", "r1"]);
  });

  it("returns what there is when fewer than two", () => {
    expect(getLatestFeedComments([])).toEqual([]);
    expect(getLatestFeedComments([comment("c1", "2026-12-01T00:00:00Z")]).map((item) => item.uid)).toEqual(["c1"]);
  });
});
