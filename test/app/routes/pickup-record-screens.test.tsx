/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, data } from "react-router";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import type { UtcIsoString } from "~/lib/date-time";
import { matchesPickupEventSearch, type PickupEventOption } from "~/routes/$username.pickups._components/PickupEventPicker";
import PickupHistoryImporter from "~/routes/$username.pickups._components/PickupHistoryImporter";
import PickupHistoryList from "~/routes/$username.pickups._components/PickupHistoryList";
import PickupStats from "~/routes/$username.pickups._components/PickupStats";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

const since = "2026-10-01T02:00:00.000Z" as UtcIsoString;
const earlier = "2026-09-01T02:00:00.000Z" as UtcIsoString;

const stats = {
  trial: 300,
  tier3Count: 12,
  tier3RateCount: 300,
  pickupCount: 2,
  pickupRateCount: 300,
  hasFesRecord: false,
};

const history = (uid: string, eventSince: UtcIsoString, overrides: Record<string, unknown> = {}) => ({
  uid,
  event: { events: [{ uid: `event-${uid}`, name: `이벤트 ${uid}` }], eventImage: null, type: "pickup", since: eventSince },
  recruitedStudents: [],
  exchangedStudents: [],
  stats: { totalTrial: 100, tier3Count: 0, pickupCount: 0 },
  comment: null,
  ...overrides,
});

function renderList(props: Partial<React.ComponentProps<typeof PickupHistoryList>> = {}, deleteAction?: () => unknown) {
  const Stub = createRoutesStub([
    {
      path: "/@sensei/pickups",
      HydrateFallback: () => null,
      action: deleteAction ?? (() => ({})),
      Component: () => (
        <PickupHistoryList username="sensei" histories={[]} unavailableRecords={[]} editable {...props} />
      ),
    },
  ]);
  return render(<Stub initialEntries={["/@sensei/pickups"]} />);
}

beforeEach(() => {
  installLayoutTestEnv();
});

describe("PickupStats", () => {
  it("shows dashes instead of zeros when there is no record", () => {
    render(<PickupStats stats={{ ...stats, trial: 0, tier3Count: 0, pickupCount: 0 }} recordCount={0} unavailableCount={0} />);

    expect(screen.getAllByText("기록 없음")).toHaveLength(3);
    expect(screen.queryByText(/0\.5배/)).toBeNull();
  });

  it("shows the Fes 0.5x notice only when a Fes record is included", () => {
    const { rerender } = render(<PickupStats stats={stats} recordCount={3} unavailableCount={0} />);
    expect(screen.queryByText("페스 기간에 모집한 ★3 학생은 확률을 0.5배로 계산했어요.")).toBeNull();

    rerender(<PickupStats stats={{ ...stats, hasFesRecord: true }} recordCount={3} unavailableCount={0} />);
    expect(screen.getByText("페스 기간에 모집한 ★3 학생은 확률을 0.5배로 계산했어요.")).toBeTruthy();
  });

  it("says how many records are left out of the totals", () => {
    render(<PickupStats stats={stats} recordCount={3} unavailableCount={2} />);

    expect(screen.getByText("불러오지 못한 기록 2건은 통계에 포함되지 않았어요.")).toBeTruthy();
  });
});

describe("PickupHistoryList", () => {
  it("shows the empty state with the add button for the owner", async () => {
    renderList();

    expect(await screen.findByText("아직 모집 기록이 없어요")).toBeTruthy();
    expect(screen.getByRole("link", { name: "모집 기록 추가" }).getAttribute("href")).toBe("/@sensei/pickups/edit/new");
  });

  it("hides the add and edit actions from a visitor", async () => {
    renderList({ histories: [history("a", since)] as never, editable: false });

    expect(await screen.findByText("이벤트 a")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "모집 기록 추가" })).toBeNull();
    expect(screen.queryByRole("link", { name: "편집" })).toBeNull();
  });

  it("puts a record that failed to load at its own place in the list", async () => {
    renderList({
      histories: [history("a", earlier)] as never,
      unavailableRecords: [{ uid: "broken", since }],
    });

    const unavailable = await screen.findByRole("alert");
    expect(unavailable.textContent).toContain("이 모집 기록을 불러오지 못했어요");
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    const items = [unavailable, screen.getByText("이벤트 a")];
    expect(items[0].compareDocumentPosition(items[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("confirms before deleting and keeps the failure at the record's card", async () => {
    renderList(
      { histories: [history("a", since), history("b", earlier)] as never },
      () => data({ error: "pickup_history.delete_failed", uid: "a" }, { status: 500 }),
    );

    fireEvent.click((await screen.findAllByRole("button", { name: "삭제" }))[0]);
    expect(await screen.findByText("정말로 이 모집 기록을 삭제할까요?")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "삭제" }).at(-1) as HTMLElement);

    await waitFor(() => expect(screen.getAllByText("모집 기록을 삭제하지 못했어요. 다시 시도해주세요.")).toHaveLength(1));
  });
});

describe("the record screens in English", () => {
  const HANGUL = /[가-힣]/;

  it("writes the statistics in English", () => {
    const { container } = render(
      <SiteLanguageProvider value="en">
        <PickupStats stats={{ ...stats, hasFesRecord: true }} recordCount={3} unavailableCount={2} />
      </SiteLanguageProvider>,
    );

    expect(screen.getByText("Recruitment Statistics")).toBeTruthy();
    expect(screen.getByText("Records that couldn't be loaded and are not in the statistics: 2")).toBeTruthy();
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("marks what a user wrote and a name the game has only in another language", async () => {
    const Stub = createRoutesStub([
      {
        path: "/@sensei/pickups",
        HydrateFallback: () => null,
        Component: () => (
          <SiteLanguageProvider value="en">
            <PickupHistoryList
              username="sensei"
              histories={
                [
                  history("a", since, {
                    event: {
                      events: [{ uid: "event-a", name: "夏の海", nameSegments: [{ value: "夏の海", language: "ja" }] }],
                      eventImage: null,
                      type: "pickup",
                      since,
                    },
                    comment: { uid: "comment", body: "좋은 결과였어요", sensei: { username: "sensei" } },
                  }),
                ] as never
              }
              unavailableRecords={[]}
              editable
            />
          </SiteLanguageProvider>
        ),
      },
    ]);
    render(<Stub initialEntries={["/@sensei/pickups"]} />);

    expect((await screen.findByText("夏の海")).getAttribute("lang")).toBe("ja");
    expect(screen.getByText("좋은 결과였어요").closest("[lang=ko]")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Add record" })).toBeTruthy();
  });

  it("finds an event by its English or Korean names, and keeps a spoiler hidden", () => {
    const event: PickupEventOption = {
      uid: "group",
      name: "Summer Sea",
      searchText: "여름 바다 미카",
      type: "pickup",
      since,
      until: null,
      isSpoiler: false,
      eventImage: null,
      recruitments: [{ student: { uid: "10131", name: "Mika" }, pickup: true }],
    };
    for (const query of ["summer", "MIKA", "여름", "미ㅋ"]) {
      expect(matchesPickupEventSearch(event, query, [])).toBe(true);
    }
    expect(matchesPickupEventSearch(event, "winter", [])).toBe(false);
    for (const query of ["summer", "여름"]) {
      expect(matchesPickupEventSearch({ ...event, isSpoiler: true }, query, [])).toBe(false);
    }
  });

  it("reads pasted data by the Korean names of the students", () => {
    const imported: unknown[] = [];
    render(
      <SiteLanguageProvider value="en">
        <PickupHistoryImporter
          tier3Students={[{ uid: "10131", name: "Mika", koreanName: "미카" }]}
          onClose={() => {}}
          onImport={(result) => imported.push(result)}
        />
      </SiteLanguageProvider>,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "External Data" }), { target: { value: "8 1 1 미카" } });
    fireEvent.click(screen.getByRole("button", { name: "Fill in values" }));

    expect(imported).toEqual([{ totalCount: 10, tier3Count: 1, tier3StudentIds: ["10131"] }]);
  });
});
