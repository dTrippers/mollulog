/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { RecruitTimeline } from "~/components/v2/features/recruit-recommendation/RecruitTimeline";
import type { RecruitContentView, RecruitPickupView } from "~/components/v2/features/recruit-recommendation/types";
import type { UtcIsoString } from "~/lib/date-time";
import type { RecruitRecommendationStudent } from "~/models/recruit-recommendation-contract";

const now = "2026-11-24T00:00:00.000Z" as UtcIsoString;
const since = "2026-11-25T02:00:00.000Z" as UtcIsoString;
const until = "2026-12-02T02:00:00.000Z" as UtcIsoString;

const toggles: { studentUid: string; favorited: boolean }[] = [];

function pickup(studentUid: string, name: string, variant: string | null): RecruitPickupView {
  return {
    favoriteKey: studentUid,
    studentUid,
    name,
    variant,
    recruitmentLabel: "복각",
    isNew: false,
    since,
    until,
    favorite: {
      count: 12,
      favorited: false,
      ownState: "ready",
      onToggle: (favorited) => toggles.push({ studentUid, favorited }),
    },
  };
}

function judged(studentUid: string): RecruitRecommendationStudent {
  return {
    studentUid,
    tags: [],
    recommendation: {
      verdict: { kind: null, level: 0, evidence: null },
      tileBosses: [],
      bosses: [],
      communityLevel: null,
      growth: null,
      newbie: null,
    },
  };
}

const juri = pickup("10001", "주리", "아르바이트");
const nagusa = pickup("10002", "나구사", null);
const niya = pickup("10003", "니야", null);
const ichika = pickup("10004", "이치카", "수영복");

const content: RecruitContentView = {
  uid: "event-1",
  name: "이벤트",
  contentType: "event",
  runType: "rerun",
  since,
  until,
  endless: false,
  typeLabel: "복각 이벤트",
  mediaSource: { kind: "type" },
  link: "/futures/event-1",
  linkable: false,
  cautionText: null,
  hidden: false,
  pickups: [juri, nagusa, niya, ichika],
};

// jsdom lacks matchMedia, which the evidence panel reads to choose between a popover and a sheet.
function stubMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

function renderTimeline({
  hidden = false,
  onRevealSpoiler = () => {},
}: { hidden?: boolean; onRevealSpoiler?: (uid: string) => void } = {}) {
  stubMatchMedia();
  return render(
    <MemoryRouter>
      <RecruitTimeline
        goal="platinum"
        contents={[
          {
            content: { ...content, hidden },
            recommended: [],
            notRecommended: [{ pickup: juri, student: judged("10001") }],
            pending: [ichika],
            // 니야 was recruited after the last daily computation, so the answer does not have her yet.
            recruited: [
              { pickup: nagusa, student: judged("10002") },
              { pickup: niya, student: null },
            ],
          },
        ]}
        substituteNames={new Map()}
        now={now}
        timeZone="Asia/Seoul"
        onRevealSpoiler={onRevealSpoiler}
      />
    </MemoryRouter>,
  );
}

function thumbOf(name: string): HTMLElement {
  const thumb = screen.getByText(name).closest("li");
  if (!thumb) throw new Error(`no thumbnail for ${name}`);
  return thumb;
}

describe("RecruitTimeline student thumbnails", () => {
  it("opens the evidence and toggles the favorite as two controls with names of their own", () => {
    toggles.length = 0;
    renderTimeline();
    const thumb = thumbOf("주리");
    const open = within(thumb).getByRole("button", { name: "주리(아르바이트) 근거" });
    const favorite = within(thumb).getByRole("button", { name: "주리(아르바이트) 관심 학생에 등록, 12명 등록" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(favorite);
    expect(toggles).toEqual([{ studentUid: "10001", favorited: true }]);
    expect(open.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(open);
    expect(open.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps the favorite toggle on a recruited student the answer does not have yet, without evidence to open", () => {
    renderTimeline();
    const thumb = thumbOf("니야");
    expect(within(thumb).queryByRole("button", { name: /근거/ })).toBeNull();
    expect(within(thumb).getByRole("button", { name: /니야 관심 학생에 등록/ })).toBeTruthy();
  });

  it("keeps the favorite toggle on a student not judged yet, without evidence to open", () => {
    renderTimeline();
    const thumb = thumbOf("이치카");
    expect(within(thumb).queryByRole("button", { name: /근거/ })).toBeNull();
    expect(within(thumb).getByRole("button", { name: "이치카(수영복) 관심 학생에 등록, 12명 등록" })).toBeTruthy();
  });

  it("hides a content with spoilers behind a button that reveals it", () => {
    const revealed: string[] = [];
    renderTimeline({
      hidden: true,
      onRevealSpoiler: (uid) => {
        revealed.push(uid);
      },
    });
    expect(screen.getByText("스포일러가 포함되어 있어요")).toBeTruthy();
    expect(screen.queryByText("주리")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "내용 보기" }));
    expect(revealed).toEqual(["event-1"]);
  });
});
