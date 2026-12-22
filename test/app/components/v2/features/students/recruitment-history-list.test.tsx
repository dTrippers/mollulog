/** @jest-environment jsdom */
import "../../layout/layout-test-polyfills";
import { afterEach, describe, expect, it } from "@jest/globals";
import { BookOpenIcon, CalendarDaysIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import {
  formatRecruitmentPeriod,
  type RecruitmentHistoryEntry,
  RecruitmentHistoryList,
} from "~/components/v2/features/students/RecruitmentHistoryList";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";

afterEach(cleanup);

function entry(overrides: Partial<RecruitmentHistoryEntry>): RecruitmentHistoryEntry {
  return {
    uid: "pickup",
    name: "픽업 모집",
    imageUrl: null,
    since: "2021-11-09T02:00:00.000Z",
    until: "2021-11-16T02:00:00.000Z",
    endless: false,
    contentType: "pickup",
    pickup: true,
    ...overrides,
  };
}

describe("formatRecruitmentPeriod", () => {
  it("shows the period with the end's month and day when it ends in the same year", () => {
    expect(formatRecruitmentPeriod(entry({}), "Asia/Seoul")).toBe("2021/11/09 ~ 11/16");
  });

  it("gives the end its year when the period crosses a year", () => {
    expect(
      formatRecruitmentPeriod(entry({ since: "2023-12-26T02:00:00.000Z", until: "2024-01-02T02:00:00.000Z" }), "Asia/Seoul"),
    ).toBe("2023/12/26 ~ 2024/01/02");
  });

  it("reads the year in the display time zone", () => {
    // 2024-12-31T16:00Z is already 2025/01/01 in Seoul, so the period ends in the same year there.
    const crossing = entry({ since: "2024-12-24T16:00:00.000Z", until: "2024-12-31T16:00:00.000Z" });
    expect(formatRecruitmentPeriod(crossing, "UTC")).toBe("2024/12/24 ~ 12/31");
    expect(formatRecruitmentPeriod(crossing, "Asia/Seoul")).toBe("2024/12/25 ~ 2025/01/01");
  });

  it("shows only the start date when the recruitment has no end", () => {
    expect(formatRecruitmentPeriod(entry({ until: null }), "Asia/Seoul")).toBe("2021/11/09");
  });

  it("shows only the start date for an endless content, whose end is only when it leaves the timeline", () => {
    // 호시노 "아카이브 모집" (archive-pickup-1): endless, with a timeline end of 2025-09-30.
    const archive = entry({ since: "2025-09-23T02:00:00.000Z", until: "2025-09-30T02:00:00.000Z", endless: true });
    expect(formatRecruitmentPeriod(archive, "Asia/Seoul")).toBe("2025/09/23");
  });
});

describe("RecruitmentHistoryList", () => {
  const recruitments = [
    entry({ uid: "pickup", since: "2021-11-09T02:00:00.000Z", until: "2021-11-16T02:00:00.000Z" }),
    entry({
      uid: "archive-pickup-1",
      name: "아카이브 모집",
      since: "2025-09-23T02:00:00.000Z",
      until: "2025-09-30T02:00:00.000Z",
      endless: true,
    }),
    entry({
      uid: "mainstory",
      name: "1부 Vol.1 대책위원회 편\n제3장: 그 꿈이 남기고 간 흔적들 (Part 3)",
      since: "2025-01-16T02:00:00.000Z",
      until: "2025-01-23T02:00:00.000Z",
    }),
  ];

  function renderList() {
    return render(
      <MemoryRouter>
        <TimeZoneProvider timeZone="Asia/Seoul">
          <RecruitmentHistoryList recruitments={recruitments} />
        </TimeZoneProvider>
      </MemoryRouter>,
    );
  }

  it("lists the recruitments newest first, each with its period or, without an end, its start date", () => {
    renderList();

    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("time")?.textContent)).toEqual([
      "2025/09/23",
      "2025/01/16 ~ 01/23",
      "2021/11/09 ~ 11/16",
    ]);
    expect(rows.map((row) => row.querySelector("time")?.getAttribute("datetime"))).toEqual([
      "2025-09-23T02:00:00.000Z",
      "2025-01-16T02:00:00.000Z",
      "2021-11-09T02:00:00.000Z",
    ]);
  });

  it("keeps the line break of a name from game data", () => {
    renderList();

    const name = screen.getByText((_, element) => element?.textContent === "1부 Vol.1 대책위원회 편\n제3장: 그 꿈이 남기고 간 흔적들 (Part 3)" && element.tagName === "SPAN");
    expect(name.className).toContain("whitespace-pre-line");
  });

  it("places the period beside the name only from a 28rem section, and below it in a narrower one", () => {
    const { container } = renderList();

    const section = container.querySelector("section");
    expect(section?.className).toContain("@container/recruitment-history");
    const time = container.querySelector("time");
    // Narrow: the name and the period line stack in one column; from 28rem they share a row with the period flush right.
    expect(time?.parentElement?.parentElement?.className.split(" ")).toEqual(
      expect.arrayContaining(["flex-col", "@min-[28rem]/recruitment-history:flex-row"]),
    );
    expect(time?.className).toContain("@min-[28rem]/recruitment-history:text-right");
  });

  it("marks only the pickup rows with 픽업, after the period below 28rem and before it from 28rem", () => {
    render(
      <MemoryRouter>
        <TimeZoneProvider timeZone="Asia/Seoul">
          <RecruitmentHistoryList
            recruitments={[
              entry({ uid: "featured", name: "페스 모집", since: "2025-01-23T02:00:00.000Z", until: "2025-01-30T02:00:00.000Z" }),
              entry({
                uid: "listed",
                name: "페스 모집",
                since: "2024-02-06T02:00:00.000Z",
                until: "2024-02-13T02:00:00.000Z",
                pickup: false,
              }),
            ]}
          />
        </TimeZoneProvider>
      </MemoryRouter>,
    );

    const [featured, listed] = within(screen.getByRole("list")).getAllByRole("listitem");
    const label = within(featured).getByText("픽업");
    expect(within(listed).queryByText("픽업")).toBeNull();
    // In the DOM, as in a narrow column, the label follows the period; from 28rem it moves before it.
    expect(label.previousElementSibling?.tagName).toBe("TIME");
    expect(label.className.split(" ")).toEqual(
      expect.arrayContaining(["@min-[28rem]/recruitment-history:order-first", "bg-v2-inset", "min-h-5", "px-1.5", "text-v2-fg-secondary", "font-medium"]),
    );
    // The whole row name reads with the period and the label, so a screen reader hears whether it is a pickup.
    expect(within(featured).getByRole("link").textContent).toBe("페스 모집2025/01/23 ~ 01/30픽업");
  });

  it("shows the content-type icon in the inset box of a row without an image, named by the content type, and the image otherwise", () => {
    const iconPath = (Icon: typeof SparklesIcon) => render(<Icon />).container.querySelector("path")?.getAttribute("d");
    const expected = { pickup: iconPath(SparklesIcon), main_story: iconPath(BookOpenIcon), event: iconPath(CalendarDaysIcon) };
    cleanup();
    render(
      <MemoryRouter>
        <TimeZoneProvider timeZone="Asia/Seoul">
          <RecruitmentHistoryList
            recruitments={[
              entry({ uid: "pickup", contentType: "pickup", since: "2021-11-09T02:00:00.000Z" }),
              entry({ uid: "main-story", contentType: "main_story", since: "2021-11-08T02:00:00.000Z" }),
              entry({ uid: "event", contentType: "event", since: "2021-11-07T02:00:00.000Z", pickup: false }),
              entry({ uid: "with-image", contentType: "event", since: "2021-11-06T02:00:00.000Z", imageUrl: "https://assets.example/a.webp" }),
            ]}
          />
        </TimeZoneProvider>
      </MemoryRouter>,
    );

    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    const boxes = rows.slice(0, 3).map((row) => row.querySelector("a > span[role='img']"));
    expect(boxes.map((box) => box?.getAttribute("aria-label"))).toEqual(["픽업 모집", "메인 스토리", "이벤트"]);
    for (const box of boxes) expect(box?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(boxes.map((box) => box?.querySelector("path")?.getAttribute("d"))).toEqual([
      expected.pickup,
      expected.main_story,
      expected.event,
    ]);
    for (const box of boxes) {
      expect(box?.className.split(" ")).toEqual(expect.arrayContaining(["bg-v2-inset", "text-v2-fg-tertiary", "h-9", "w-16"]));
    }
    expect(rows[3]?.querySelector("a > img")).not.toBeNull();
    expect(rows[3]?.querySelector("a > span[role='img']")).toBeNull();
  });

  it("gives each row a hover and pressed background over its padded row", () => {
    renderList();

    const link = within(screen.getByRole("list")).getAllByRole("link")[0];
    expect(link?.className.split(" ")).toEqual(
      expect.arrayContaining([
        "-mx-v2-row-x",
        "px-v2-row-x",
        "py-v2-row-y",
        "rounded-md",
        "hover:bg-v2-hover",
        "active:bg-v2-filled-hover",
      ]),
    );
    expect(screen.getByRole("list").className).toContain("gap-v2-list-gap");
  });
});
