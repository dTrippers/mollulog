/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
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
        minigameType: null,
        minigameUnavailable: false,
        shopAvailability: "ready" as const,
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

  it("keeps the logo of the row's own content_uid when it also has a shop_content_uid", async () => {
    renderEventShopPage(metadata({ uid: "mainstory-s2-ex-3-1", contentType: "main_story", contentUid: "2-ex-3-1", shopContentUid: "863" }));

    const sources = await headerLogoSources();
    expect(sources).toContain("https://assets.baql.net/images/events/icon/2-ex-3-1_kr.webp");
    expect(sources).not.toContain("https://assets.baql.net/images/events/icon/863_kr.webp");
  });
});
