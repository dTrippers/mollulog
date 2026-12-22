/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { FutureTimeline } from "~/components/v2/features/futures/FutureTimeline";
import type { FutureViewContent } from "~/components/v2/features/futures/types";
import type { FutureContentGroup } from "~/domain/futures/content-timeline-grouping";

const NOW = "2026-12-22T00:00:00.000Z";

function makeContent(overrides: Partial<FutureViewContent> = {}): FutureViewContent {
  return {
    uid: "summer-event",
    name: "여름 하늘의 프로미스",
    contentType: "event",
    runType: "first",
    since: "2026-12-20T00:00:00.000Z",
    until: "2026-12-30T00:00:00.000Z",
    endless: false,
    confirmed: true,
    isSpoiler: false,
    tags: [],
    minigameType: null,
    eventImage: null,
    raid: null,
    link: "/events/summer-event",
    linkable: true,
    navigationState: null,
    recruitmentGroupUid: null,
    recruitmentPeriod: null,
    students: [],
    opinion: null,
    resultEditLink: null,
    simulatorLink: null,
    studentAnalysisFavoriteKey: null,
    pendingFavoriteKey: null,
    ...overrides,
  } as FutureViewContent;
}

function renderTimeline(content: FutureViewContent, revealed: string[] = []) {
  const groups = [{ groupDate: null, contents: [content] }] as unknown as FutureContentGroup<FutureViewContent>[];
  return render(
    <MemoryRouter>
      <FutureTimeline
        groups={groups}
        now={NOW}
        timeZone="Asia/Seoul"
        signedIn={false}
        revealedSpoilers={new Set(revealed)}
        dismissedBanners={new Set()}
        onRevealSpoiler={jest.fn()}
        onHideSpoiler={jest.fn()}
        onDismissBanner={jest.fn()}
        onOpenOpinion={jest.fn()}
        onOpenContent={jest.fn()}
      />
    </MemoryRouter>,
  );
}

describe("FutureTimeline simulator link", () => {
  it("links to the content's simulator when the content has one", () => {
    renderTimeline(makeContent({ simulatorLink: "/events/summer-event/recruitment-simulator" }));

    expect(screen.getByRole("link", { name: "모집 시뮬레이션" }).getAttribute("href")).toBe(
      "/events/summer-event/recruitment-simulator",
    );
  });

  it("shows no link when the simulator does not accept the content", () => {
    renderTimeline(makeContent());

    expect(screen.queryByRole("link", { name: "모집 시뮬레이션" })).toBeNull();
  });

  it("puts the link on the row of the result entry link when both show", () => {
    renderTimeline(
      makeContent({
        simulatorLink: "/events/summer-event/recruitment-simulator",
        resultEditLink: "/recruitment-results/summer",
      }),
    );

    const simulator = screen.getByRole("link", { name: "모집 시뮬레이션" });
    const result = screen.getByRole("link", { name: "모집 결과 데이터 상세 입력" });
    expect(simulator.parentElement).toBe(result.parentElement);
  });

  it("does not show the link on a hidden spoiler card until it is revealed", () => {
    const spoiler = makeContent({ isSpoiler: true, simulatorLink: "/events/summer-event/recruitment-simulator" });
    const hidden = renderTimeline(spoiler);
    expect(screen.queryByRole("link", { name: "모집 시뮬레이션" })).toBeNull();
    hidden.unmount();

    renderTimeline(spoiler, ["summer-event"]);
    expect(screen.getByRole("link", { name: "모집 시뮬레이션" })).toBeTruthy();
  });
});
