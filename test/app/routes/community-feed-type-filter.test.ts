import { describe, expect, it } from "@jest/globals";
import {
  buildFeedPageUrl,
  buildFeedTypeUrl,
  getFeedQueryPostTypes,
  parseFeedPage,
  parseSelectedPostTypes,
  toggleSelectedPostType,
} from "~/routes/community._components/feed-type-filter";

const params = (query: string) => new URLSearchParams(query);

describe("parseSelectedPostTypes", () => {
  it("reads repeated type parameters, once each, in the chips' order", () => {
    expect(parseSelectedPostTypes(params("type=walkthrough_timeline&type=student_review&type=student_review"))).toEqual(
      ["student_review", "walkthrough_timeline"],
    );
  });

  it("ignores unknown types, and an address with none left is the unfiltered feed", () => {
    expect(parseSelectedPostTypes(params("type=nope&type=event_opinion"))).toEqual(["event_opinion"]);
    expect(parseSelectedPostTypes(params("type=nope"))).toEqual([]);
    expect(parseSelectedPostTypes(params(""))).toEqual([]);
  });

  it("reads all five types as the unfiltered feed", () => {
    const all =
      "type=student_review&type=event_opinion&type=youtube_video&type=recruitment_result&type=walkthrough_timeline";
    expect(parseSelectedPostTypes(params(all))).toEqual([]);
    expect(getFeedQueryPostTypes([])).toHaveLength(5);
    expect(getFeedQueryPostTypes(["youtube_video"])).toEqual(["youtube_video"]);
  });
});

describe("toggleSelectedPostType", () => {
  it("narrows the unfiltered feed to the pressed type only", () => {
    expect(toggleSelectedPostType([], "event_opinion")).toEqual(["event_opinion"]);
  });

  it("adds a second type and keeps the chips' order", () => {
    expect(toggleSelectedPostType(["youtube_video"], "student_review")).toEqual(["student_review", "youtube_video"]);
  });

  it("returns to the unfiltered feed when the last selected type is turned off", () => {
    expect(toggleSelectedPostType(["youtube_video"], "youtube_video")).toEqual([]);
  });

  it("returns to the unfiltered feed when the fifth type is turned on", () => {
    expect(
      toggleSelectedPostType(
        ["student_review", "event_opinion", "youtube_video", "recruitment_result"],
        "walkthrough_timeline",
      ),
    ).toEqual([]);
  });
});

describe("buildFeedTypeUrl", () => {
  it("drops page on a type change and keeps other parameters", () => {
    expect(buildFeedTypeUrl(params("type=student_review&page=3&utm=x"), ["student_review", "youtube_video"])).toBe(
      "/community?utm=x&type=student_review&type=youtube_video",
    );
  });

  it("drops the type parameter for the unfiltered feed", () => {
    expect(buildFeedTypeUrl(params("type=student_review&page=2"), [])).toBe("/community");
  });
});

describe("page parameters", () => {
  it("builds the address of the next page with the same filter", () => {
    expect(buildFeedPageUrl(params("type=youtube_video"), 2)).toBe("/community?type=youtube_video&page=2");
    expect(buildFeedPageUrl(params("page=2"), 3)).toBe("/community?page=3");
  });

  it("reads an invalid page as the first", () => {
    expect(parseFeedPage(params("page=abc"))).toBe(1);
    expect(parseFeedPage(params("page=0"))).toBe(1);
    expect(parseFeedPage(params("page=4"))).toBe(4);
    expect(parseFeedPage(params(""))).toBe(1);
  });
});
