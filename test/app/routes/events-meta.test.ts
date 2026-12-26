import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoutesStub, type MetaDescriptor, type MetaFunction, Outlet } from "react-router";
import { DEFAULT_OPEN_GRAPH_IMAGE_URL } from "~/lib/seo";
import { Layout } from "~/root";
import { meta as eventMeta, handle as eventRouteHandle } from "~/routes/events.$uid._index";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/auth/preference.server", () => ({ getPreference: jest.fn() }));
jest.mock("~/components/features/auth/discord-signin-feedback", () => ({}));
jest.mock("~/components/features/layout", () => ({}));
jest.mock("~/components/primitives", () => ({}));
jest.mock("~/contexts/SignInProvider", () => ({}));
jest.mock("~/contexts/StudentCardPopupProvider", () => ({}));
jest.mock("~/contexts/TimeZoneProvider", () => ({}));
jest.mock("~/domain/recruitment-identity", () => ({}));
jest.mock("~/domain/recruitment-period-notice", () => ({}));
jest.mock("~/lib/google-analytics.client", () => ({}));
jest.mock("~/lib/observability.client", () => ({}));
jest.mock("~/lib/observability.server", () => ({}));
jest.mock("~/lib/seo-crawler", () => ({
  isGoogleSearchCrawler: () => false,
  isNoindexPage: () => false,
  isSenseiProfilePath: () => false,
}));
jest.mock("~/models/content.server", () => ({}));
jest.mock("~/models/favorite-students", () => ({}));
jest.mock("~/models/post", () => ({}));
jest.mock("~/models/recruitment", () => ({}));
jest.mock("~/models/timeline-content.server", () => ({}));
jest.mock("~/views/navigation", () => ({}));
jest.mock("~/views/site-banner", () => ({}));
jest.mock("react-top-loading-bar", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../app/tailwind.css?url", () => "tailwind.css", { virtual: true });
jest.mock("../../../app/routes/events.$uid._components/EventOpinions", () => ({ EventOpinions: () => null }));

function RootLayoutRoute() {
  return createElement(Layout, null, createElement(Outlet));
}

function renderDocumentHead(
  pathname: string,
  imageUrl: string | null = "https://cdn.example.test/event.png",
  hasEventDetailMetadata = true,
) {
  const eventLoaderData = hasEventDetailMetadata
    ? {
        eventContent: {
          name: "이벤트",
          type: "event",
          runType: "first",
          since: "2026-01-01T02:00:00.000Z",
          confirmed: true,
          imageUrl,
        },
      }
    : null;
  const rootLoaderData = {
    darkMode: true,
    siteBanner: null,
    publicEnv: { STAGE: "local", FRONT_SENTRY_DSN: "" },
    requestDiagnostics: { renderId: "test", requestPath: pathname, buildId: "test" },
    staticCrawlerResponse: true,
  };
  const RoutesStub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => rootLoaderData,
      Component: RootLayoutRoute,
      children: [
        {
          id: "event-detail",
          path: "events/:uid",
          loader: () => eventLoaderData,
          handle: eventRouteHandle,
          meta: eventMeta as unknown as MetaFunction,
          Component: () => null,
        },
        {
          id: "other-page",
          path: "*",
          Component: () => null,
        },
      ],
    },
  ]);

  return renderToStaticMarkup(
    createElement(RoutesStub, {
      initialEntries: [pathname],
      hydrationData: { loaderData: { root: rootLoaderData, "event-detail": eventLoaderData } },
    }),
  );
}

function openGraphImageTags(head: string) {
  return head.match(/<meta(?=[^>]*property="og:image")[^>]*>/g) ?? [];
}

describe("event detail Open Graph image metadata", () => {
  it("hides the page header title on the event overview, whose artwork carries the title", () => {
    expect(eventRouteHandle).toHaveProperty("v2HeaderTitleHidden", true);
    expect(eventRouteHandle).not.toHaveProperty("v2Width");
  });

  it("renders the event image exactly once", () => {
    const head = renderDocumentHead("/events/event-1", "https://cdn.example.test/event.png");
    const images = openGraphImageTags(head);

    expect(images).toHaveLength(1);
    expect(images[0]).toContain('content="https://cdn.example.test/event.png"');
  });

  it("renders the default image exactly once when the event image is absent", () => {
    const head = renderDocumentHead("/events/event-1", null);
    const images = openGraphImageTags(head);

    expect(images).toHaveLength(1);
    expect(images[0]).toContain(`content="${DEFAULT_OPEN_GRAPH_IMAGE_URL}"`);
    expect(images[0]).toMatch(/content="[^"]+"/);
  });

  it("keeps the default image on general pages", () => {
    const generalPageHead = renderDocumentHead("/futures");
    expect(openGraphImageTags(generalPageHead)).toEqual([
      `<meta property="og:image" content="${DEFAULT_OPEN_GRAPH_IMAGE_URL}"/>`,
    ]);
  });

  it("keeps the default image on event subpages", () => {
    const head = renderDocumentHead("/events/event-1/shop");

    expect(openGraphImageTags(head)).toEqual([`<meta property="og:image" content="${DEFAULT_OPEN_GRAPH_IMAGE_URL}"/>`]);
  });

  it("keeps the default image when event detail metadata is unavailable", () => {
    const head = renderDocumentHead("/events/missing-event", null, false);

    expect(openGraphImageTags(head)).toEqual([`<meta property="og:image" content="${DEFAULT_OPEN_GRAPH_IMAGE_URL}"/>`]);
  });
});

describe("event detail title", () => {
  type MetaArgs = Parameters<typeof eventMeta>[0];

  function titleOf(event: { name: string; type?: string; runType: string | null; since: string; confirmed: boolean }) {
    const tags = eventMeta({
      data: { eventContent: { type: "event", ...event, imageUrl: null } },
      location: { pathname: "/events/event-1" },
      matches: [],
    } as unknown as MetaArgs);
    return (tags ?? []).flatMap((tag) => ("title" in tag ? [tag.title] : []))[0];
  }

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-24T00:00:00.000Z"));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ["first", "여름 하늘의 프로미스(2025년 12월) - 블루 아카이브 이벤트 정보 | 몰루로그", "2025-12-16T02:00:00.000Z"],
    [
      "rerun",
      "여름 하늘의 프로미스 복각(2026년 12월) - 블루 아카이브 이벤트 정보 | 몰루로그",
      "2026-12-22T02:00:00.000Z",
    ],
    [
      "permanent",
      "여름 하늘의 프로미스 상설화(2026년 12월) - 블루 아카이브 이벤트 정보 | 몰루로그",
      "2026-12-01T02:00:00.000Z",
    ],
  ])("tells a %s run apart by its run and month", (runType, title, since) => {
    expect(titleOf({ name: "여름 하늘의 프로미스", runType, since, confirmed: true })).toBe(title);
  });

  it("reads the month on the Korean server and joins a name's lines", () => {
    expect(
      titleOf({ name: "Pray-Ball!\n~노려라!~", runType: "first", since: "2026-01-31T19:00:00.000Z", confirmed: true }),
    ).toBe("Pray-Ball! ~노려라!~(2026년 2월) - 블루 아카이브 이벤트 정보 | 몰루로그");
  });

  it("marks an unannounced date ahead as 예상, but not a past row that was never marked announced", () => {
    const event = { name: "월화몽소", runType: "permanent", confirmed: false };
    expect(titleOf({ ...event, since: "2027-02-02T02:00:00.000Z" })).toContain("월화몽소 상설화(2027년 2월 예상)");
    expect(titleOf({ ...event, since: "2022-02-02T02:00:00.000Z" })).toContain("월화몽소 상설화(2022년 2월)");
  });

  it("calls a page of a recruitment alone 모집 정보", () => {
    const event = { name: "픽업 모집", type: "pickup", runType: "first", confirmed: true };
    expect(titleOf({ ...event, since: "2026-12-08T02:00:00.000Z" })).toBe(
      "픽업 모집(2026년 12월) - 블루 아카이브 모집 정보 | 몰루로그",
    );
  });

  it.each([
    ["first", "Summer Sky's Promise (December 2026)", "event"],
    ["rerun", "Summer Sky's Promise Rerun (December 2026)", "event"],
    ["permanent", "Summer Sky's Promise Recap (December 2026)", "event"],
    ["first", "Summer Sky's Promise (December 2026)", "pickup"],
  ])("titles the English page of a %s run of an %s page", (runType, name, type) => {
    const tags = eventMeta({
      data: {
        eventContent: {
          name: "Summer Sky's\nPromise",
          type,
          runType,
          since: "2026-12-22T02:00:00.000Z",
          confirmed: true,
          imageUrl: null,
        },
      },
      location: { pathname: "/events/event-1" },
      matches: [{ id: "root", loaderData: { language: "en" } }],
    } as unknown as MetaArgs) as MetaDescriptor[];
    const subject = type === "pickup" ? "Recruitment" : "Event";

    expect(tags).toContainEqual({ title: `${name} - Blue Archive ${subject} Info | MolluLog` });
    expect(tags).toContainEqual(
      expect.objectContaining({ rel: "canonical", href: "https://mollulog.net/en/events/event-1" }),
    );
    expect(JSON.stringify(tags)).not.toMatch(/[가-힣]/);
  });

  it.each([
    [[{ value: "데카그라마톤", language: "ko" }]],
    [["Name unavailable"]],
  ])("titles the English page without a name that is Korean only or could not be read", (nameSegments) => {
    const tags = eventMeta({
      data: {
        eventContent: {
          name: "데카그라마톤",
          nameSegments,
          type: "event",
          runType: "rerun",
          since: "2026-04-22T02:00:00.000Z",
          confirmed: true,
          imageUrl: null,
        },
      },
      location: { pathname: "/events/event-1" },
      matches: [{ id: "root", loaderData: { language: "en" } }],
    } as unknown as MetaArgs) as MetaDescriptor[];

    expect(tags).toContainEqual({ title: "Blue Archive Event Info (April 2026) | MolluLog" });
    expect(tags).toContainEqual({
      name: "description",
      content: "Pick-Ups and rewards for a Blue Archive event, on the Korean server in April 2026.",
    });
    expect(JSON.stringify(tags)).not.toMatch(/[가-힣]|unavailable/);
  });

  it("says in the English description that the month is the Korean server's, and whether it is expected", () => {
    const describedAs = (since: string, confirmed: boolean) =>
      (
        eventMeta({
          data: { eventContent: { name: "Event", type: "event", runType: "first", since, confirmed, imageUrl: null } },
          location: { pathname: "/events/event-1" },
          matches: [{ id: "root", loaderData: { language: "en" } }],
        } as unknown as MetaArgs) as MetaDescriptor[]
      ).flatMap((tag) => ("name" in tag && tag.name === "description" ? [tag.content] : []))[0];

    expect(describedAs("2026-12-22T02:00:00.000Z", true)).toContain("on the Korean server in December 2026.");
    expect(describedAs("2027-02-02T02:00:00.000Z", true)).toContain("coming to the Korean server in February 2027.");
    expect(describedAs("2027-02-02T02:00:00.000Z", false)).toContain("expected on the Korean server in February 2027.");
  });
});
