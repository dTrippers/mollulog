/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { timelineContentEventImage } from "~/domain/event-image";
import type { EventShopMetadata } from "~/models/event-content";
import EventPage from "~/routes/events.$uid";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

jest.mock("~/models/event-content", () => ({
  getEventMetadata: jest.fn(),
  getEventMinigameType: jest.fn(),
  getShopAvailableEvents: jest.fn(),
}));
jest.mock("~/routes/events.$uid._components/event-shop-availability", () => ({
  getEventShopAvailability: jest.fn(),
}));

beforeEach(() => {
  installLayoutTestEnv();
});

afterEach(() => {
  cleanup();
});

function metadata(overrides: Partial<EventShopMetadata>): EventShopMetadata {
  return {
    uid: "steel-continent-malkuth",
    name: "강철의 대륙 말쿠트",
    contentType: "event",
    runType: "first",
    since: "2026-06-09T02:00:00.000Z",
    until: "2026-06-23T02:00:00.000Z",
    contentUid: "854",
    shopContentUid: "854",
    recruitmentGroupUid: null,
    isSpoiler: false,
    shopAvailable: true,
    ...overrides,
  };
}

function renderEventShopPage(eventMetadata: EventShopMetadata) {
  const Stub = createRoutesStub([
    {
      path: "/events/:uid",
      loader: () => ({
        status: "ready" as const,
        eventMetadata,
        eventImage: timelineContentEventImage(
          { ...eventMetadata, startAt: eventMetadata.since },
          "2026-12-02T00:00:00.000Z",
        ),
        minigameType: null,
        minigameUnavailable: false,
        shopAvailability: "ready" as const,
        missionAvailability: "available" as const,
        shopAvailableEvents: [],
        shopEventsUnavailable: false,
      }),
      Component: EventPage,
      HydrateFallback: () => null,
      children: [{ path: "shop", Component: () => null }],
    },
  ]);
  render(<Stub initialEntries={[`/events/${eventMetadata.uid}/shop`]} />);
}

async function headerLogoSources() {
  await screen.findByRole("heading", { name: "강철의 대륙 말쿠트" });
  return [...document.querySelectorAll("img")].map((image) => image.getAttribute("src"));
}

describe("event page header logo", () => {
  it("shows the shop event's logo for a row without content_uid", async () => {
    renderEventShopPage(metadata({ contentUid: null, shopContentUid: "854" }));

    expect(await headerLogoSources()).toContain("https://assets.baql.net/images/events/icon/854_kr.webp");
  });

  it("shows the type icon, not the shop event's logo, for a main story row with its own content_uid", async () => {
    renderEventShopPage(metadata({ uid: "mainstory-s2-ex-3-1", contentType: "main_story", contentUid: "2-ex-3-1", shopContentUid: "863" }));

    const sources = await headerLogoSources();
    expect(sources.filter((source) => source?.includes("/images/events/"))).toEqual([]);
    expect(screen.getByRole("img", { name: "메인 스토리" })).toBeTruthy();
  });

  it("requests only the Japanese logo of an event whose first run has not started", async () => {
    renderEventShopPage(
      metadata({ uid: "dive-into-ocean", contentUid: "861", shopContentUid: null, since: "2026-12-08T02:00:00.000Z" }),
    );

    const sources = (await headerLogoSources()).filter((source) => source?.includes("/images/events/"));
    expect(sources).toEqual(["https://assets.baql.net/images/events/icon/861_jp.webp"]);
  });
});
