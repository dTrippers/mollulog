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

function boss(bossUid: string, usage: number, source: "window" | "past") {
  return {
    bossUid,
    bossName: bossUid,
    usage,
    source,
    raidType: "total_assault" as const,
    startAt: "2026-12-01T02:00:00.000Z",
  };
}

function recommended(
  studentUid: string,
  verdict: RecruitRecommendationStudent["recommendation"]["verdict"],
  tileBosses: ReturnType<typeof boss>[],
): RecruitRecommendationStudent {
  const student = judged(studentUid);
  return {
    ...student,
    recommendation: {
      ...student.recommendation,
      verdict,
      tileBosses,
      bosses: tileBosses,
      communityLevel: 2,
      growth: {
        sampleCount: 100,
        distribution: [
          { tier: 4, weaponTier: null, count: 40 },
          { tier: 5, weaponTier: 2, count: 60 },
        ],
        modal: { tier: 5, weaponTier: 2, share: 0.6 },
      },
    },
  };
}

describe("RecruitTimeline student cards", () => {
  function renderCards() {
    stubMatchMedia();
    return render(
      <MemoryRouter>
        <RecruitTimeline
          goal="platinum"
          contents={[
            {
              content,
              recommended: [
                {
                  pickup: juri,
                  student: recommended("10001", { kind: "general", level: 2, evidence: "window" }, [
                    boss("a", 1, "past"),
                    boss("b", 0.8, "window"),
                  ]),
                  aiRecommended: true,
                },
                {
                  pickup: nagusa,
                  student: recommended("10002", { kind: "general", level: 2, evidence: "community" }, [
                    // 69.6% and 69.8% arrive rounded to 0.70 but sit in the 30% list.
                    boss("c", 0.7, "past"),
                    boss("d", 0.7, "past"),
                  ]),
                  aiRecommended: true,
                },
                {
                  pickup: niya,
                  student: recommended("10003", { kind: "boss", level: 2, evidence: "window" }, [boss("e", 0.82, "window")]),
                  aiRecommended: false,
                },
              ],
              notRecommended: [],
              pending: [],
              recruited: [],
            },
          ]}
          substituteNames={new Map()}
          now={now}
          timeZone="Asia/Seoul"
          onRevealSpoiler={() => {}}
        />
      </MemoryRouter>,
    );
  }

  it("titles several bosses by the usage they all reach, and shows one boss with its usage", () => {
    renderCards();
    const juriCard = screen.getByRole("button", { name: "주리(아르바이트) 근거" }).parentElement as HTMLElement;
    expect(within(juriCard).getByText("채용률 70% 이상 보스")).toBeTruthy();
    const nagusaCard = screen.getByRole("button", { name: "나구사 근거" }).parentElement as HTMLElement;
    expect(within(nagusaCard).getByText("채용률 30% 이상 보스")).toBeTruthy();
    const niyaCard = screen.getByRole("button", { name: "니야 근거" }).parentElement as HTMLElement;
    expect(within(niyaCard).getByText("보스 채용률")).toBeTruthy();
    expect(within(niyaCard).getByText("82%")).toBeTruthy();
    expect(within(niyaCard).getByText("높음")).toBeTruthy();
  });

  it("opens the evidence from the card and keeps the heart a separate control", () => {
    toggles.length = 0;
    renderCards();
    const open = screen.getByRole("button", { name: "니야 근거" });
    fireEvent.click(screen.getByRole("button", { name: "니야 관심 학생에 등록, 12명 등록" }));
    expect(toggles).toEqual([{ studentUid: "10003", favorited: true }]);
    expect(open.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(open);
    expect(open.getAttribute("aria-expanded")).toBe("true");
  });
});
