import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getProvisionalRecruitmentStudentKey } from "~/domain/recruitment-identity";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, useLoaderData, useNavigate, useOutletContext } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getNestedContentComments } from "~/models/content.server";
import { getFavoritedCounts, getUserFavoritedStudents } from "~/models/favorite-students";
import { getPostByTimelineContentUid } from "~/models/post";
import { getEventMinigameType } from "~/models/event-content";
import {
  getRecruitmentGroupByUidStrict,
  getRecruitmentPoolStudents,
  normalizeRecruitmentGroupPeriod,
} from "~/models/recruitment";
import { getHideRecruitmentOpinions } from "~/models/sensei";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";
import { getTimelineContent } from "~/models/timeline-dates.server";
import { getEventShopPortalData } from "~/routes/events.$uid._components/event-shop-availability";
import { buildEventScreens, type EventLayoutContext } from "~/routes/events.$uid._components/event-screens";
import EventIndex, { loader } from "~/routes/events.$uid._index";
import { getPostgresRecruitmentGroupRows } from "~/db/postgres/timeline-content-recruitment-groups";
import { recruitmentRowsFor } from "../../helpers/recruitment-pages";

jest.mock("~/db/postgres/timeline-content-recruitment-groups", () => ({
  getPostgresConfirmedRecruitmentGroupRows: jest.fn(),
  getPostgresRecruitmentGroupRows: jest.fn(),
}));

beforeEach(() => {
  jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(recruitmentRowsFor([["future-event", "group-a"]]));
});

jest.mock("react-router", () => {
  const actual = jest.requireActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({ children, to, state, className }: { children: ReactNode; to: string; state?: unknown; className?: string }) =>
      createElement(
        "a",
        { href: to, className, "data-link-state": state === undefined ? undefined : JSON.stringify(state) },
        children,
      ),
    useLoaderData: jest.fn(),
    useNavigate: jest.fn(),
    useOutletContext: jest.fn(),
    useFetcher: jest.fn(() => ({ submit: jest.fn() })),
    useRevalidator: jest.fn(() => ({ revalidate: jest.fn() })),
  };
});

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(),
}));

jest.mock("~/components/v2/layout", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  const actual = jest.requireActual<typeof import("~/components/v2/layout")>("~/components/v2/layout");
  return {
    ...actual,
    PageMain: ({ children }: { children: ReactNode }) => createElement("main", null, children),
    PageAside: ({ children }: { children: ReactNode }) => createElement("aside", null, children),
    PanelSheet: ({ children }: { children: ReactNode }) => createElement("section", null, children),
  };
});
jest.mock("~/components/v2/features/students/RecruitmentStudentCard", () => ({ RecruitmentStudentCard: () => null }));
jest.mock("~/components/v2/features/resources/ResourceThumb", () => ({ ResourceThumb: () => null }));
jest.mock("~/contexts/TimeZoneProvider", () => ({ useDisplayTimeZone: () => "UTC" }));
jest.mock("../../../app/routes/events.$uid._components/EventOpinions", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return { EventOpinions: () => createElement("div", { "data-testid": "comments" }, "comments") };
});
jest.mock("~/models/event-content", () => {
  const actual = jest.requireActual<typeof import("~/models/event-content")>("~/models/event-content");
  return {
    ...actual,
    getEventContentsList: jest.fn(async () => []),
    getEventMinigameType: jest.fn<typeof getEventMinigameType>().mockResolvedValue(null),
  };
});
jest.mock("../../../app/routes/events.$uid._components/event-shop-availability", () => ({
  getEventShopPortalData: jest.fn<typeof getEventShopPortalData>().mockResolvedValue({
    status: "ready",
    since: "2030-01-10T00:00:00.000Z",
    until: "2030-01-20T00:00:00.000Z",
    currencies: [],
  }),
}));

jest.mock("~/models/content.server", () => ({
  getNestedContentComments: jest.fn(),
}));

jest.mock("~/models/favorite-students", () => ({
  getFavoritedCounts: jest.fn(),
  getUserFavoritedStudents: jest.fn(),
  favoriteStudent: jest.fn(),
  unfavoriteStudent: jest.fn(),
}));

jest.mock("~/models/post", () => ({
  getPostByTimelineContentUid: jest.fn(),
}));

jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupByUidStrict: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
  normalizeRecruitmentGroupPeriod: jest.fn(),
}));

jest.mock("~/models/sensei", () => ({
  getHideRecruitmentOpinions: jest.fn(),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getEventScheduleRows: jest.fn(async () => []),
  getTimelineContentsByUids: jest.fn(async () => []),
}));
jest.mock("~/models/timeline-dates.server", () => ({
  getTimelineContent: jest.fn(),
  // The rule's dates are tested with `timeline-dates.server`; here a group's pages keep the dates they are read with.
  getDatedRecruitmentGroupTimelineContents: jest.fn((...args: unknown[]) =>
    (
      jest.requireActual("~/models/recruitment-pages.server") as {
        getRecruitmentGroupTimelineContents: (...args: unknown[]) => unknown;
      }
    ).getRecruitmentGroupTimelineContents(...args),
  ),
}));

const env = {} as Env;
const ctx = {} as ExecutionContext;
const mockedUseLoaderData = useLoaderData as jest.MockedFunction<typeof useLoaderData>;
const mockedUseNavigate = useNavigate as jest.MockedFunction<typeof useNavigate>;
const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetNestedContentComments = getNestedContentComments as jest.MockedFunction<typeof getNestedContentComments>;
const mockedGetFavoritedCounts = getFavoritedCounts as jest.MockedFunction<typeof getFavoritedCounts>;
const mockedGetUserFavoritedStudents = getUserFavoritedStudents as jest.MockedFunction<typeof getUserFavoritedStudents>;
const mockedGetPostByTimelineContentUid = getPostByTimelineContentUid as jest.MockedFunction<
  typeof getPostByTimelineContentUid
>;
const mockedGetRecruitmentGroupByUidStrict = getRecruitmentGroupByUidStrict as jest.MockedFunction<
  typeof getRecruitmentGroupByUidStrict
>;
const mockedGetRecruitmentPoolStudents = getRecruitmentPoolStudents as jest.MockedFunction<typeof getRecruitmentPoolStudents>;
const mockedNormalizeRecruitmentGroupPeriod = normalizeRecruitmentGroupPeriod as jest.MockedFunction<
  typeof normalizeRecruitmentGroupPeriod
>;
const mockedGetHideRecruitmentOpinions = getHideRecruitmentOpinions as jest.MockedFunction<
  typeof getHideRecruitmentOpinions
>;
const mockedGetTimelineContent = getTimelineContent as jest.MockedFunction<typeof getTimelineContent>;

const recruitmentPeriod = {
  startAt: "2030-01-11T00:00:00.000Z",
  endAt: "2030-01-21T00:00:00.000Z",
};

const pickupRecruitment = {
  favoriteKey: "pickup-student",
  entryKey: "pickup-student",
  studentUid: "pickup-student",
  studentName: "픽업 학생",
  pickup: true,
  recruitmentType: "limited",
  since: "2030-01-10T00:00:00.000Z",
  until: "2030-01-20T00:00:00.000Z",
  favorited: false,
  favoritedCount: 0,
  student: null,
};

const timelineContent = {
  uid: "future-event",
  name: "미래 이벤트",
  nameI18n: {},
  startAt: "2030-01-10T00:00:00.000Z",
  endAt: "2030-01-20T00:00:00.000Z",
  endless: false,
  imageUrl: null,
  imageBlurhash: null,
  videos: [],
  contentType: "event",
  runType: "first",
  occurrence: null,
  contentUid: "event-1",
  shopContentUid: null,
  recruitmentGroupUid: "group-a",
  recruitmentGroupStudentUids: null,
  confirmed: true,
  isSpoiler: false,
  tags: [],
  earnablePyroxene: null,
  featuredUntil: null,
};

const recruitmentGroup = {
  uid: "group-a",
  startAt: "2030-01-11T00:00:00.000Z",
  endAt: "2030-01-21T00:00:00.000Z",
  recruitments: [],
};

function loaderArgs() {
  return {
    params: { uid: "future-event" },
    request: new Request("https://mollulog.net/events/future-event"),
    context: { cloudflare: { env, ctx } },
    url: new URL("https://mollulog.net/events/future-event"),
    pattern: "/events/:uid",
  } satisfies import("react-router").LoaderFunctionArgs;
}

type EventIndexLoaderData = Exclude<Awaited<ReturnType<typeof loader>>, Response>;

async function loadEventData(): Promise<EventIndexLoaderData> {
  const result = await loader(loaderArgs());
  if (result instanceof Response) {
    throw new Error(`Expected event data, received response ${result.status}`);
  }
  return result;
}

// The event layout hands the overview its screens, the events for the selector, and the period for the artwork.
function mockLayout(screens: Parameters<typeof buildEventScreens>[0]) {
  const layout: EventLayoutContext = {
    screens: buildEventScreens(screens),
    events: [],
    period: { runType: null, period: "01/10 ~ 01/20", status: { kind: "upcoming", text: "1일 후 시작" } },
  };
  jest.mocked(useOutletContext).mockReturnValue(layout);
}

beforeEach(() => {
  // Before the event below, whose recruitment period notice disappears once it has ended.
  jest.useFakeTimers({ now: new Date("2030-01-01T00:00:00.000Z") });
  jest.clearAllMocks();
  mockedGetActiveSensei.mockResolvedValue(null);
  mockedGetHideRecruitmentOpinions.mockResolvedValue(true);
  mockedGetNestedContentComments.mockResolvedValue([] as never);
  mockedGetFavoritedCounts.mockResolvedValue([]);
  mockedGetUserFavoritedStudents.mockResolvedValue([]);
  mockedGetPostByTimelineContentUid.mockResolvedValue(null);
  mockedGetTimelineContent.mockResolvedValue(timelineContent as never);
  mockedGetRecruitmentGroupByUidStrict.mockResolvedValue(recruitmentGroup as never);
  mockedGetRecruitmentPoolStudents.mockResolvedValue([]);
  mockedNormalizeRecruitmentGroupPeriod.mockReturnValue(recruitmentPeriod);
  mockedUseNavigate.mockReturnValue((() => undefined) as ReturnType<typeof useNavigate>);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("event recruitment period notice loader", () => {
  it("includes the normalized recruitment period and hides results from a guest", async () => {
    const result = await loadEventData();

    expect(result.eventContent).toMatchObject({
      recruitmentPeriod,
      recruitments: [],
    });
    expect(mockedGetRecruitmentGroupByUidStrict).toHaveBeenCalledWith(env, "group-a");
    expect(result).toMatchObject({
      hideRecruitmentOpinions: true,
      canFilterRecruitmentOpinions: true,
    });
    expect(mockedGetHideRecruitmentOpinions).toHaveBeenCalledWith(env, null, { ctx });
    expect(mockedGetNestedContentComments).toHaveBeenCalledWith(env, "future-event", null, {
      hideRecruitmentOpinions: true,
      ctx,
    });
  });

  it("lists as shared-point siblings the other pages of the page's group, without the group in their column", async () => {
    jest.mocked(getPostgresRecruitmentGroupRows).mockImplementation(
      recruitmentRowsFor([
        ["future-event", "group-a"],
        ["sibling-event", "group-a"],
      ]),
    );
    jest
      .mocked(getTimelineContentsByUids)
      .mockResolvedValueOnce([{ ...timelineContent, uid: "sibling-event", name: "동시 개최 이벤트", recruitmentGroupUid: null }] as never);

    const result = await loadEventData();

    expect(result.siblingEvents.map((sibling) => sibling.uid)).toEqual(["sibling-event"]);
  });

  it("shows results to a signed-in viewer whose stored setting is off", async () => {
    mockedGetActiveSensei.mockResolvedValue({ id: 7, username: "sensei" } as never);
    mockedGetHideRecruitmentOpinions.mockResolvedValue(false);

    const result = await loadEventData();

    expect(result.hideRecruitmentOpinions).toBe(false);
  });

  it("passes the stored setting, not the session copy, to the event comment read", async () => {
    const currentUser = { id: 7, username: "sensei", hideRecruitmentOpinions: false };
    mockedGetActiveSensei.mockResolvedValue(currentUser as never);

    const result = await loadEventData();

    expect(result).toMatchObject({
      hideRecruitmentOpinions: true,
      canFilterRecruitmentOpinions: true,
    });
    expect(mockedGetNestedContentComments).toHaveBeenCalledWith(env, "future-event", currentUser, {
      hideRecruitmentOpinions: true,
      ctx,
    });
  });

  it("returns the genuine comment query failure state without exposing classifier state", async () => {
    mockedGetNestedContentComments.mockRejectedValue(new Error("database unavailable"));

    const result = await loadEventData();

    expect(result.commentsUnavailable).toBe(true);
    expect(result.allComments).toEqual([]);
  });

  it("redirects live events to their dedicated route", async () => {
    mockedGetTimelineContent.mockResolvedValue({
      ...timelineContent,
      contentType: "live",
      recruitmentGroupUid: null,
    } as never);

    const response = await loader(loaderArgs());

    if (!(response instanceof Response)) throw new Error("Expected a permanent redirect response");
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/lives/future-event");
    expect(mockedGetNestedContentComments).not.toHaveBeenCalled();
  });

  it("returns the explicit unavailable state when the strict recruitment lookup fails", async () => {
    const error = new Error("BAQL unavailable");
    mockedGetRecruitmentGroupByUidStrict.mockRejectedValue(error);

    const result = await loadEventData();

    expect(result.recruitmentUnavailable).toBe(true);
    expect(result.canFilterRecruitmentOpinions).toBe(false);
    expect(result.eventContent.recruitments).toEqual([]);
  });

  it("drops the recruitment read before a later failure, so only the unavailable state shows", async () => {
    // The page's recruitment is read first; the read of the contents that share its group then fails.
    jest.mocked(getTimelineContentsByUids).mockRejectedValueOnce(new Error("database unavailable"));

    const result = await loadEventData();

    expect(result.recruitmentUnavailable).toBe(true);
    expect(result.canFilterRecruitmentOpinions).toBe(false);
    expect(result.eventContent.recruitmentPeriod).toBeNull();
    expect(result.eventContent.recruitments).toEqual([]);
    expect(result.siblingEvents).toEqual([]);
  });

  it("does not make overview recruitment availability depend on recruitment pool students", async () => {
    mockedGetRecruitmentPoolStudents.mockRejectedValue(new Error("unused recruitment pool failure"));

    const result = await loadEventData();

    expect(result.recruitmentUnavailable).toBe(false);
    expect(result.eventContent.recruitments).toEqual([]);
    expect(mockedGetRecruitmentPoolStudents).not.toHaveBeenCalled();
  });
});

describe("event recruitment period notice presentation", () => {
  it("renders the recruitment period with its difference and the shared-point siblings in the recruitment facts", () => {
    mockedUseLoaderData.mockReturnValue({
      eventContent: {
        name: "미래 이벤트",
        since: "2030-01-10T00:00:00.000Z",
        until: "2030-01-20T00:00:00.000Z",
        imageUrl: null,
        type: "event",
        runType: "first",
        endless: false,
        videos: [],
        recruitmentPeriod,
        recruitments: [pickupRecruitment],
      },
      signedIn: false,
      hideRecruitmentOpinions: false,
      canFilterRecruitmentOpinions: true,
      allComments: [],
      commentsUnavailable: false,
      eventUid: "future-event",
      siblingEvents: [{ uid: "sibling-event", name: "동시 개최 이벤트" }],
      shopPortal: { status: "ready", since: "2030-01-10T00:00:00.000Z", until: "2030-01-20T00:00:00.000Z", currencies: [] },
      recruitmentUnavailable: false,
      minigameType: null,
      minigameUnavailable: false,
    } as never);

    mockLayout({
      uid: "future-event",
      simulatorAvailability: "available",
      minigameType: null,
      shopAvailability: "ready",
      missionAvailability: "available",
      activeTab: "overview",
      linkState: undefined,
    });

    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EventIndex)));
    const periodIndex = markup.indexOf("01/11 ~ 01/21");
    const siblingIndex = markup.indexOf("천장 공유");

    expect(markup).toContain("모집 기간");
    expect(periodIndex).toBeGreaterThanOrEqual(0);
    expect(markup).toContain("이벤트보다 1일 늦게 끝나요");
    expect(siblingIndex).toBeGreaterThan(periodIndex);
    expect(markup).toContain('href="/events/sibling-event"');
    expect(markup).not.toContain('role="alert"');
  });

  it("shows only the unavailable notice, not the recruitment lists, when the recruitment read failed", () => {
    mockedUseLoaderData.mockReturnValue({
      eventContent: {
        name: "미래 이벤트",
        since: "2030-01-10T00:00:00.000Z",
        until: "2030-01-20T00:00:00.000Z",
        imageUrl: null,
        type: "event",
        runType: "first",
        endless: false,
        videos: [],
        recruitmentPeriod,
        recruitments: [pickupRecruitment, { ...pickupRecruitment, favoriteKey: "limited", studentUid: "limited", pickup: false }],
      },
      signedIn: false,
      hideRecruitmentOpinions: false,
      canFilterRecruitmentOpinions: false,
      allComments: [],
      commentsUnavailable: false,
      eventUid: "future-event",
      siblingEvents: [],
      shopPortal: { status: "ready", since: "2030-01-10T00:00:00.000Z", until: "2030-01-20T00:00:00.000Z", currencies: [] },
      recruitmentUnavailable: true,
      minigameType: null,
      minigameUnavailable: false,
    } as never);
    mockLayout({
      uid: "future-event",
      simulatorAvailability: "available",
      minigameType: null,
      shopAvailability: "ready",
      missionAvailability: "available",
      activeTab: "overview",
      linkState: undefined,
    });

    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EventIndex)));

    expect(markup).toContain("모집 정보를 불러오지 못했어요");
    expect(markup).not.toContain("픽업 대상 학생");
    expect(markup).not.toContain("픽업 외 모집 가능");
  });

  it("states the premium dash rule instead of one end date, since the end depends on the player's sign-up", () => {
    mockedUseLoaderData.mockReturnValue({
      eventContent: {
        name: "미래 이벤트",
        since: "2030-01-10T00:00:00.000Z",
        until: "2030-01-20T00:00:00.000Z",
        imageUrl: null,
        type: "event",
        runType: "first",
        endless: false,
        videos: [],
        recruitmentPeriod: { ...recruitmentPeriod, recruitmentType: "premium_dash" },
        recruitments: [pickupRecruitment],
      },
      signedIn: false,
      hideRecruitmentOpinions: false,
      canFilterRecruitmentOpinions: true,
      allComments: [],
      commentsUnavailable: false,
      eventUid: "future-event",
      siblingEvents: [{ uid: "sibling-event", name: "동시 개최 이벤트" }],
      shopPortal: { status: "ready", since: "2030-01-10T00:00:00.000Z", until: "2030-01-20T00:00:00.000Z", currencies: [] },
      recruitmentUnavailable: false,
      minigameType: null,
      minigameUnavailable: false,
    } as never);

    mockLayout({
      uid: "future-event",
      simulatorAvailability: "available",
      minigameType: null,
      shopAvailability: "ready",
      missionAvailability: "available",
      activeTab: "overview",
      linkState: undefined,
    });

    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EventIndex)));

    expect(markup).toContain("프리미엄 대시");
    expect(markup).toContain("28일간");
    expect(markup).toMatch(/이벤트 시작일\(01\/10\)과 블루 아카이브 최초\s+가입일 중 늦은 날부터/);
    // The event start plus 28 days is only right for players who signed up before the event.
    expect(markup).not.toContain("~ 02/07");
  });

  it("lists the other screens in the event menu and dims the ones the event cannot use", () => {
    mockedUseLoaderData.mockReturnValue({
      eventContent: {
        name: "미래 이벤트",
        since: "2030-01-10T00:00:00.000Z",
        until: "2030-01-20T00:00:00.000Z",
        imageUrl: null,
        type: "event",
        runType: "first",
        endless: false,
        videos: [],
        recruitmentPeriod: null,
        recruitments: [pickupRecruitment],
      },
      signedIn: false,
      hideRecruitmentOpinions: false,
      canFilterRecruitmentOpinions: false,
      allComments: [],
      commentsUnavailable: false,
      eventUid: "future-event",
      siblingEvents: [],
      shopPortal: { status: "no-data", since: "2030-01-10T00:00:00.000Z", until: "2030-01-20T00:00:00.000Z", currencies: [] },
      recruitmentUnavailable: false,
      minigameType: "card_flip",
      minigameUnavailable: false,
    } as never);

    mockLayout({
      uid: "future-event",
      simulatorAvailability: "none",
      minigameType: "card_flip",
      shopAvailability: "no-data",
      missionAvailability: "available",
      activeTab: "overview",
      linkState: undefined,
    });

    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(EventIndex)));

    expect(markup).toContain('aria-label="이벤트 메뉴"');
    for (const title of ["상점 계산기", "모집 시뮬레이션"]) {
      expect(markup).toContain(title);
    }
    expect(markup.match(/aria-disabled="true"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(markup).not.toMatch(/href="\/events\/future-event\/(?:shop|recruitment-simulator|shop\/card-flip)"/);
  });
});

describe("event page simulator disabled reason", () => {
  const reason = (simulatorAvailability: Parameters<typeof buildEventScreens>[0]["simulatorAvailability"]) =>
    buildEventScreens({
      uid: "future-event",
      simulatorAvailability,
      minigameType: null,
      shopAvailability: "no-data",
      missionAvailability: "available",
      activeTab: "overview",
      linkState: undefined,
    }).find((screen) => screen.key === "simulator");

  it("does not say there is no pickup when a pickup student is only named", () => {
    expect(reason("unresolved-students")).toMatchObject({
      disabled: true,
      disabledReason: "아직 정보가 없는 픽업 학생이 있어요. 정보가 들어오면 바로 열려요.",
    });
    expect(reason("none")?.disabledReason).toBe("모집 시뮬레이션은 픽업이 있는 이벤트에서만 쓸 수 있어요.");
    expect(reason("available")).toMatchObject({ disabled: false });
  });
});

describe("event page 픽업 외 모집 가능 students", () => {
  const featured = {
    recruitmentType: "fes",
    pickup: true,
    rerun: false,
    since: "2030-01-11T00:00:00.000Z",
    until: "2030-01-21T00:00:00.000Z",
    studentName: "이부키(수영복)",
    student: { uid: "20060", name: "이부키(수영복)" },
  };
  const kei = {
    uid: "10135",
    name: "케이",
    initialTier: 3,
    attackType: "mystic",
    defenseType: "composite",
    role: "striker",
    releaseAt: null,
    archiveAt: null,
    recruitments: [],
  };
  const fesGroup = (recruitments: unknown[]) => ({ ...recruitmentGroup, recruitmentType: "fes", recruitments });

  function shownNonPickup(result: EventIndexLoaderData) {
    return result.eventContent.recruitments
      .filter((recruitment) => !recruitment.pickup && recruitment.recruitmentType !== "given")
      .map(({ studentUid, studentName, recruitmentType, rerun, since, until }) => ({
        studentUid,
        studentName,
        recruitmentType,
        rerun,
        since,
        until,
      }));
  }

  it("shows the period row's list, as a 페스 rerun", async () => {
    mockedGetRecruitmentGroupByUidStrict.mockResolvedValue(fesGroup([featured]) as never);
    mockedGetRecruitmentPoolStudents.mockResolvedValue([kei] as never);
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["future-event", "group-a"]], { "future-event:group-a": ["10135"] }));

    const result = await loadEventData();

    expect(shownNonPickup(result)).toEqual([
      {
        studentUid: "10135",
        studentName: "케이",
        recruitmentType: "fes",
        rerun: true,
        since: "2030-01-11T00:00:00.000Z",
        until: "2030-01-21T00:00:00.000Z",
      },
    ]);
    expect(result.eventContent.recruitments.filter((recruitment) => recruitment.pickup)).toHaveLength(1);
  });

  it("shows none for a period row without a list", async () => {
    mockedGetRecruitmentGroupByUidStrict.mockResolvedValue(fesGroup([featured]) as never);

    const result = await loadEventData();

    expect(shownNonPickup(result)).toEqual([]);
    expect(mockedGetRecruitmentPoolStudents).not.toHaveBeenCalled();
  });

  it("shows a featured student named only by name as 신규, with a provisional favorite key and its count", async () => {
    const named = {
      recruitmentType: "fes",
      pickup: true,
      rerun: false,
      since: "2030-01-11T00:00:00.000Z",
      until: "2030-01-21T00:00:00.000Z",
      studentName: "シミコ(マジカル)",
      student: null,
      nameKey: "featured-name gl_1 0 シミコ(マジカル)",
    };
    mockedGetRecruitmentGroupByUidStrict.mockResolvedValue(fesGroup([featured, named]) as never);
    mockedGetActiveSensei.mockResolvedValue({ id: 1, username: "sensei" } as never);
    mockedGetFavoritedCounts.mockResolvedValue([{ studentId: "20060", contentId: "future-event", count: 2 }] as never);

    const result = await loadEventData();

    expect(
      result.eventContent.recruitments.map(
        ({ studentUid, studentName, favoriteKey, entryKey, favorited, favoritedCount, rerun }) => ({
          studentUid,
          studentName,
          favoriteKey,
          entryKey,
          favorited,
          favoritedCount,
          rerun,
        }),
      ),
    ).toEqual([
      {
        studentUid: "20060",
        studentName: "이부키(수영복)",
        favoriteKey: "20060",
        entryKey: "20060",
        favorited: false,
        favoritedCount: 2,
        rerun: false,
      },
      {
        studentUid: null,
        studentName: "シミコ(マジカル)",
        favoriteKey: getProvisionalRecruitmentStudentKey("シミコ(マジカル)"),
        entryKey: "featured-name gl_1 0 シミコ(マジカル)",
        favorited: false,
        favoritedCount: 0,
        rerun: false,
      },
    ]);
    expect(mockedGetFavoritedCounts).toHaveBeenCalledWith(
      env,
      ["20060", getProvisionalRecruitmentStudentKey("シミコ(マジカル)")],
      { ctx },
    );
  });

  it("shows the recruitment failure state when a listed uid names no BAQL student", async () => {
    mockedGetRecruitmentGroupByUidStrict.mockResolvedValue(fesGroup([featured]) as never);
    mockedGetRecruitmentPoolStudents.mockResolvedValue([] as never);
    jest
      .mocked(getPostgresRecruitmentGroupRows)
      .mockImplementation(recruitmentRowsFor([["future-event", "group-a"]], { "future-event:group-a": ["10135"] }));

    const result = await loadEventData();

    expect(result.recruitmentUnavailable).toBe(true);
    expect(result.eventContent.recruitments).toEqual([]);
  });
});
