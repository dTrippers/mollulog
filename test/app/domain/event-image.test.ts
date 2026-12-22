import { describe, expect, it } from "@jest/globals";
import { eventImage, timelineContentEventImage } from "~/domain/event-image";
import type { RunType } from "~/domain/timeline-content";
import { eventIconImageUrls, eventLogoImageUrls } from "~/models/assets";

const now = "2026-12-02T00:00:00.000Z";

function row(overrides: {
  contentType: string;
  contentUid: string | null;
  shopContentUid?: string | null;
  runType?: RunType;
  startAt?: string;
}) {
  return {
    shopContentUid: null,
    runType: "first" as RunType,
    startAt: "2026-11-01T02:00:00.000Z",
    ...overrides,
  };
}

describe("timelineContentEventImage", () => {
  it.each([
    // The uids of other rows name no BAQL event image (production rows on 2026-12-02).
    { contentType: "campaign", contentUid: "20261201-1" },
    { contentType: "main_story", contentUid: "2-2-1-1" },
    { contentType: "mini_story", contentUid: "183-vs-227" },
    { contentType: "joint_firing_drill", contentUid: "55" },
    { contentType: "mini_event", contentUid: "60000" },
    { contentType: "pickup", contentUid: "5-5th-fes" },
  ])("has no image for a $contentType row with its own content_uid", (content) => {
    expect(timelineContentEventImage(row(content), now)).toBeNull();
  });

  it("has no image for a row without content_uid or shop_content_uid", () => {
    expect(timelineContentEventImage(row({ contentType: "event", contentUid: null }), now)).toBeNull();
    expect(timelineContentEventImage(row({ contentType: "live", contentUid: null }), now)).toBeNull();
  });

  it("keeps a non-event row's own content_uid over its shop event, so it shows no image", () => {
    const content = row({ contentType: "main_story", contentUid: "2-ex-3-1", shopContentUid: "863" });
    expect(timelineContentEventImage(content, now)).toBeNull();
  });

  it("tries the Korean image, then the Japanese one, for an event whose first run has started", () => {
    const content = row({ contentType: "event", contentUid: "854", startAt: "2026-05-26T02:00:00.000Z" });
    expect(timelineContentEventImage(content, now)).toEqual({ eventUid: "854", locales: ["kr", "jp"] });
    // The start itself counts as started.
    expect(timelineContentEventImage({ ...content, startAt: now }, now)?.locales).toEqual(["kr", "jp"]);
  });

  it.each([
    "rerun",
    "permanent",
  ] as const)("tries the Korean image first for a %s row, even before it starts", (runType) => {
    const content = row({ contentType: "event", contentUid: "811", runType, startAt: "2027-01-01T02:00:00.000Z" });
    expect(timelineContentEventImage(content, now)).toEqual({ eventUid: "811", locales: ["kr", "jp"] });
  });

  it("tries only the Japanese image for an event whose first run has not started", () => {
    const content = row({ contentType: "event", contentUid: "861", startAt: "2026-12-08T02:00:00.000Z" });
    expect(timelineContentEventImage(content, now)).toEqual({ eventUid: "861", locales: ["jp"] });
  });

  it("shows the shop event's image for a row without content_uid, Korean first even before the row starts", () => {
    const started = row({ contentType: "event", contentUid: null, shopContentUid: "854" });
    const upcoming = { ...started, startAt: "2027-01-01T02:00:00.000Z" };
    expect(timelineContentEventImage(started, now)).toEqual({ eventUid: "854", locales: ["kr", "jp"] });
    expect(timelineContentEventImage(upcoming, now)).toEqual({ eventUid: "854", locales: ["kr", "jp"] });
  });
});

describe("event image URLs", () => {
  it("falls back from the Korean file to the Japanese one", () => {
    expect(eventIconImageUrls(eventImage("854", true))).toEqual({
      imageUrl: "https://assets.baql.net/images/events/icon/854_kr.webp",
      fallbackImageUrl: "https://assets.baql.net/images/events/icon/854_jp.webp",
    });
    expect(eventLogoImageUrls(eventImage("854", true))).toEqual({
      imageUrl: "https://assets.baql.net/images/events/logo/854_kr.webp",
      fallbackImageUrl: "https://assets.baql.net/images/events/logo/854_jp.webp",
    });
  });

  it("requests only the Japanese file before a Korean run starts", () => {
    expect(eventIconImageUrls(eventImage("861", false))).toEqual({
      imageUrl: "https://assets.baql.net/images/events/icon/861_jp.webp",
      fallbackImageUrl: null,
    });
    expect(eventLogoImageUrls(eventImage("861", false))).toEqual({
      imageUrl: "https://assets.baql.net/images/events/logo/861_jp.webp",
      fallbackImageUrl: null,
    });
  });

  it("has no URL without an image", () => {
    expect(eventIconImageUrls(null)).toEqual({ imageUrl: null, fallbackImageUrl: null });
  });
});
