/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";
import { default as EventsIndex } from "~/routes/events._index";
import { formatSchedulePeriod, getScheduleBadge } from "~/routes/events._index._components/event-schedule";
import type { RunType } from "~/models/timeline-content";
import type { EventListItem, EventListSchedule } from "~/views/events";

const track = jest.fn();
jest.mock("~/lib/google-analytics-events.client", () => ({
  ...jest.requireActual<typeof import("~/lib/google-analytics-events.client")>("~/lib/google-analytics-events.client"),
  trackGoogleAnalyticsEvent: (...args: unknown[]) => track(...args),
}));
jest.mock("~/views/events", () => ({ getEventList: jest.fn() }));

const now = "2026-06-13T00:00:00.000Z";

function schedule(
  runType: RunType,
  since: string,
  until: string | null,
  status: EventListSchedule["status"],
): EventListSchedule {
  return { runType, since, until, status };
}

function event(uid: string, name: string, schedules: EventListItem["schedules"]): EventListItem {
  return {
    uid,
    name,
    imageUrl: null,
    fallbackImageUrl: null,
    timelineImageUrl: null,
    timelineImageBlurhash: null,
    latestTimelineUid: `timeline-${uid}`,
    schedules,
  };
}

const pastEvent = event("past", "지난 이벤트", {
  first: schedule("first", "2025-12-26T03:00:00.000Z", "2026-01-02T03:00:00.000Z", "past"),
});
const runningEvent = event("running", "강철대륙 공략전", {
  first: schedule("first", "2025-05-01T03:00:00.000Z", "2025-05-15T03:00:00.000Z", "past"),
  rerun: schedule("rerun", "2026-06-10T03:00:00.000Z", "2026-06-24T03:00:00.000Z", "current"),
  permanent: schedule("permanent", "2026-06-12T03:00:00.000Z", null, "current"),
});
const upcomingEvent = event("upcoming", "다가오는 이벤트", {
  rerun: schedule("rerun", "2026-06-20T03:00:00.000Z", "2026-07-04T03:00:00.000Z", "upcoming"),
});
const noScheduleEvent = event("none", "일정 없는 이벤트", {});

function renderEvents(events: EventListItem[]) {
  const router = createMemoryRouter([{ path: "/events", Component: EventsIndex, loader: () => ({ events, now }) }], {
    initialEntries: ["/events"],
  });
  return render(<RouterProvider router={router} />);
}

function cardOf(name: string): HTMLElement {
  const link = screen.getByRole("heading", { name }).closest("a");
  if (!link) throw new Error(`no card link for ${name}`);
  return link;
}

describe("event schedule period", () => {
  it("shows the end date alone when both dates are in the same year", () => {
    expect(
      formatSchedulePeriod({ runType: "first", since: "2026-06-10T03:00:00.000Z", until: "2026-06-24T03:00:00.000Z" }),
    ).toBe("2026/06/10 ~ 06/24");
  });

  it("adds the end year when the period crosses a year, in Asia/Seoul", () => {
    expect(
      formatSchedulePeriod({ runType: "first", since: "2023-12-26T03:00:00.000Z", until: "2024-01-02T03:00:00.000Z" }),
    ).toBe("2023/12/26 ~ 2024/01/02");
    // 2026-12-31 16:00 UTC is already 2027-01-01 in Korea.
    expect(
      formatSchedulePeriod({ runType: "rerun", since: "2026-12-20T03:00:00.000Z", until: "2026-12-31T16:00:00.000Z" }),
    ).toBe("2026/12/20 ~ 2027/01/01");
  });

  it("shows the start date alone for a permanent run or a run with no end", () => {
    expect(formatSchedulePeriod({ runType: "permanent", since: "2026-06-12T03:00:00.000Z", until: null })).toBe(
      "2026/06/12",
    );
    expect(formatSchedulePeriod({ runType: "first", since: "2026-06-12T03:00:00.000Z", until: null })).toBe(
      "2026/06/12",
    );
  });

  it("marks only runs that are not over, and no permanent run that is already open", () => {
    expect(getScheduleBadge(schedule("rerun", now, "2026-06-24T00:00:00.000Z", "current"))).toBe("current");
    expect(getScheduleBadge(schedule("rerun", now, "2026-06-24T00:00:00.000Z", "upcoming"))).toBe("upcoming");
    expect(getScheduleBadge(schedule("first", now, "2026-06-24T00:00:00.000Z", "past"))).toBeNull();
    expect(getScheduleBadge(schedule("permanent", now, null, "current"))).toBeNull();
    expect(getScheduleBadge(schedule("permanent", "2026-06-20T00:00:00.000Z", null, "upcoming"))).toBe("upcoming");
  });
});

describe("events list screen", () => {
  beforeEach(() => {
    installLayoutTestEnv();
    track.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("links each card to its latest timeline and lists the runs in 개최, 복각, 상설 order with their badges", async () => {
    renderEvents([runningEvent, upcomingEvent, pastEvent]);

    await screen.findByRole("heading", { name: "강철대륙 공략전" });
    const running = within(cardOf("강철대륙 공략전"));
    expect(cardOf("강철대륙 공략전").getAttribute("href")).toBe("/events/timeline-running");
    const rows = running.getAllByText(/^(개최|복각|상설)$/).map((label) => label.parentElement?.textContent);
    expect(rows).toEqual(["개최2025/05/01 ~ 05/15", "복각2026/06/10 ~ 06/24진행 중", "상설2026/06/12"]);

    const upcoming = within(cardOf("다가오는 이벤트"));
    expect(upcoming.getByText("2026/06/20 ~ 07/04")).toBeTruthy();
    expect(upcoming.getByText("예정")).toBeTruthy();
    expect(upcoming.queryByText("진행 중")).toBeNull();

    const past = within(cardOf("지난 이벤트"));
    expect(past.getByText("2025/12/26 ~ 2026/01/02")).toBeTruthy();
    expect(past.queryByText("진행 중")).toBeNull();
    expect(past.queryByText("예정")).toBeNull();
  });

  it("keeps a missing run as an empty line and says so when an event has no schedule", async () => {
    const { container } = renderEvents([upcomingEvent, noScheduleEvent]);
    await screen.findByRole("heading", { name: "다가오는 이벤트" });

    // Only 복각 exists, so 개최 and 상설 stay as two hidden lines of the same height.
    expect(within(cardOf("다가오는 이벤트")).queryByText("개최")).toBeNull();
    expect(cardOf("다가오는 이벤트").querySelectorAll('div[aria-hidden="true"].h-5')).toHaveLength(2);
    expect(within(cardOf("일정 없는 이벤트")).getByText("GL 서버 일정 정보가 없어요")).toBeTruthy();
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });

  it("narrows to current and upcoming events with the switch, counts them, and reports the filter once", async () => {
    renderEvents([pastEvent, runningEvent, upcomingEvent]);
    expect(await screen.findByText("총 3개")).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "다가오는 이벤트만 보기" }));

    expect(screen.getByText("총 3개 중 2개 표시")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "지난 이벤트" })).toBeNull();
    expect(screen.getByRole("heading", { name: "강철대륙 공략전" })).toBeTruthy();
    expect(track.mock.calls).toEqual([["filter_apply", { scope: "events", filter: "onlyUpcoming" }]]);

    fireEvent.click(screen.getByRole("switch", { name: "다가오는 이벤트만 보기" }));
    expect(screen.getByText("총 3개")).toBeTruthy();
    expect(track).toHaveBeenCalledTimes(2);
  });

  it("filters by name after the typing pauses, and reports the search with the result bucket", async () => {
    renderEvents([pastEvent, runningEvent, upcomingEvent]);
    await screen.findByText("총 3개");
    jest.useFakeTimers();

    fireEvent.change(screen.getByRole("searchbox", { name: "이름으로 찾기" }), { target: { value: "강철" } });
    act(() => {
      jest.advanceTimersByTime(150);
    });

    expect(screen.getByText("총 3개 중 1개 표시")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "다가오는 이벤트" })).toBeNull();
    expect(track).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(track.mock.calls).toEqual([["search", { scope: "events", result_bucket: "1-5" }]]);
  });

  it("says no event matches when a filter leaves nothing", async () => {
    renderEvents([pastEvent, runningEvent]);
    await screen.findByText("총 2개");
    jest.useFakeTimers();

    fireEvent.change(screen.getByRole("searchbox", { name: "이름으로 찾기" }), { target: { value: "없는이름" } });
    act(() => {
      jest.advanceTimersByTime(150);
    });

    expect(screen.getByText("필터 조건에 맞는 이벤트가 없어요.")).toBeTruthy();
    expect(screen.getByText("총 2개 중 0개 표시")).toBeTruthy();
    expect(screen.queryByText("표시할 이벤트가 없어요.")).toBeNull();
  });

  it("says there is no event to show when the list itself is empty", async () => {
    renderEvents([]);

    expect(await screen.findByText("표시할 이벤트가 없어요.")).toBeTruthy();
    expect(screen.getByText("총 0개")).toBeTruthy();
    expect(screen.queryByText("필터 조건에 맞는 이벤트가 없어요.")).toBeNull();
  });
});
