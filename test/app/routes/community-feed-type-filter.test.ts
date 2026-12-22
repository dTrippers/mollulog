import { describe, expect, it } from "@jest/globals";
import {
  buildFeedPageUrl,
  buildFeedTypeUrl,
  getFeedChipTypes,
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

  it("ignores unknown types", () => {
    expect(parseSelectedPostTypes(params("type=nope&type=event_opinion"))).toEqual(["event_opinion"]);
    expect(parseSelectedPostTypes(params("type=nope"))).toEqual([]);
    expect(parseSelectedPostTypes(params(""))).toEqual([]);
  });

  it("keeps an address that selects every type as it is", () => {
    const all =
      "type=student_review&type=event_opinion&type=youtube_video&type=recruitment_result&type=walkthrough_timeline";
    expect(parseSelectedPostTypes(params(all))).toHaveLength(5);
  });
});

const seesResults = { recruitmentResultsVisible: true };
const noResults = { recruitmentResultsVisible: false };

describe("getFeedChipTypes", () => {
  it("has no chip for walkthroughs, and one for recruitment results only for a viewer who can see them", () => {
    expect(getFeedChipTypes([], seesResults)).toEqual([
      "student_review",
      "event_opinion",
      "youtube_video",
      "recruitment_result",
    ]);
    expect(getFeedChipTypes([], noResults)).toEqual(["student_review", "event_opinion", "youtube_video"]);
  });

  it("keeps the chip of a type that the address already selects, so it can be turned off", () => {
    expect(getFeedChipTypes(["walkthrough_timeline"], noResults)).toContain("walkthrough_timeline");
    expect(getFeedChipTypes(["recruitment_result"], noResults)).toContain("recruitment_result");
  });
});

describe("getFeedQueryPostTypes", () => {
  it("asks for every type, also those without a chip, when none or all of the chips are pressed", () => {
    expect(getFeedQueryPostTypes([], noResults)).toHaveLength(5);
    expect(getFeedQueryPostTypes(["student_review", "event_opinion", "youtube_video"], noResults)).toHaveLength(5);
    expect(
      getFeedQueryPostTypes(["student_review", "event_opinion", "youtube_video", "recruitment_result"], seesResults),
    ).toHaveLength(5);
  });

  it("asks for the pressed types otherwise", () => {
    expect(getFeedQueryPostTypes(["youtube_video"], noResults)).toEqual(["youtube_video"]);
    expect(getFeedQueryPostTypes(["student_review", "event_opinion", "youtube_video"], seesResults)).toHaveLength(3);
    expect(getFeedQueryPostTypes(["walkthrough_timeline"], noResults)).toEqual(["walkthrough_timeline"]);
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

  it("keeps every type pressed when the last one is turned on", () => {
    expect(toggleSelectedPostType(["student_review", "event_opinion"], "youtube_video")).toEqual([
      "student_review",
      "event_opinion",
      "youtube_video",
    ]);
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
