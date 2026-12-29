/**
 * @jest-environment jsdom
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import type { CallChargeDrawResult } from "~/domain/recruitment-call-charge-simulation";
import type { RecruitmentRuleSet } from "~/domain/recruitment-cost";
import type { RecruitmentStacks } from "~/domain/recruitment-simulation";
import type { PickupSimulationStudent, RecruitmentPoolSnapshot } from "~/domain/recruitment-simulator";
import EventRecruitmentSimulator from "~/routes/events.$uid.recruitment-simulator";

type PlannerStacks = { kind: "stacks"; stacks: RecruitmentStacks } | { kind: "none" } | { kind: "failed" };
type MockDraw = (args: {
  pickupUid: string;
  stacks: RecruitmentStacks;
}) => { results: CallChargeDrawResult[]; stacks: RecruitmentStacks; scope: "regular" | "limited" | null };

let mockSnapshot: RecruitmentPoolSnapshot;
let mockRuleSet: RecruitmentRuleSet;
let mockFreePulls: number;
let mockPlannerStacks: PlannerStacks;
let mockDraw: MockDraw;
const mockTrack = jest.fn();

jest.mock("~/domain/recruitment-simulation", () => ({
  ...jest.requireActual<typeof import("~/domain/recruitment-simulation")>("~/domain/recruitment-simulation"),
  drawRecruitmentSimulationTenPull: jest.fn((args: Parameters<MockDraw>[0]) => mockDraw(args)),
}));
jest.mock("react-router", () => ({
  useLoaderData: jest.fn(() => ({
    snapshot: mockSnapshot,
    ruleSet: mockRuleSet,
    freePulls: mockFreePulls,
    plannerStacks: mockPlannerStacks,
  })),
}));
jest.mock("~/components/v2/layout", () => {
  const { createElement: h } = jest.requireActual<typeof import("react")>("react");
  return { PageMain: ({ children }: { children: ReactNode }) => h("main", null, children) };
});
// The route file also holds the loader, which reads the session and the planner on the server.
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/views/event-detail-translation", () => ({ readTranslatedSimulator: jest.fn() }));
jest.mock("~/models/pyroxene-planner", () => ({ getLatestPyroxeneOwnedResource: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: jest.fn() }));
jest.mock("~/models/forecast-release-dates.server", () => ({
  getKoreanRecruitmentPoolStudents: jest.fn(),
}));
jest.mock("~/models/recruitment", () => ({ getAllHistoricalRecruitmentGroupsOrThrow: jest.fn() }));
jest.mock("~/models/timeline-dates.server", () => ({ getTimelineContent: jest.fn() }));
jest.mock("~/models/recruitment-pages.server", () => ({
  pageSimulationGroup: jest.fn(),
  pageSimulationPeriod: jest.fn(),
  readPageRecruitments: jest.fn(),
}));
jest.mock("~/lib/google-analytics-events.client", () => ({
  trackGoogleAnalyticsEvent: (...args: unknown[]) => mockTrack(...args),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
  window.matchMedia = jest.fn((query: string) => ({
    matches: query.includes("min-width"),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

function student(
  uid: string,
  name: string,
  recruitmentType: PickupSimulationStudent["recruitmentType"] = "usual" as PickupSimulationStudent["recruitmentType"],
): PickupSimulationStudent {
  return {
    uid,
    name,
    initialTier: 3,
    attackType: "explosive" as PickupSimulationStudent["attackType"],
    defenseType: "heavy_armor" as PickupSimulationStudent["defenseType"],
    role: "striker" as PickupSimulationStudent["role"],
    recruitmentType,
  };
}

function snapshot(pickupStudents = [student("kisaki", "키사키(수영복)"), student("shun", "슌(수영복)")]) {
  return {
    recruitmentGroupUid: "group-1",
    recruitmentType: "usual" as RecruitmentPoolSnapshot["recruitmentType"],
    startAt: "2030-01-01T00:00:00.000Z",
    pickupStudents,
    nonPickupStudentsByTier: { tier1: [], tier2: [], tier3: [] },
  } satisfies RecruitmentPoolSnapshot;
}

const filler = { ...student("filler", "필러"), initialTier: 1 };

// Ten one-star slots, with the given slots replaced, and the stack of the pickup's kind moved by `charge`.
function draw(
  { pickupUid, stacks }: { pickupUid: string; stacks: RecruitmentStacks },
  slots: Record<number, Partial<CallChargeDrawResult>> = {},
  charge?: number,
) {
  const scope = mockSnapshot.pickupStudents.find((pickup) => pickup.uid === pickupUid)?.recruitmentType === "limited"
    ? ("limited" as const)
    : ("regular" as const);
  return {
    results: Array.from({ length: 10 }, (_, index) => ({
      rarity: 1 as const,
      pickup: false,
      student: filler,
      adjustment: null,
      resetCharge: false,
      ...slots[index],
    })),
    stacks: { ...stacks, [scope]: charge ?? Math.min(stacks[scope] + 10, 200) },
    scope,
  };
}

const kisakiPull = (slot = 0): Record<number, Partial<CallChargeDrawResult>> => ({
  [slot]: { rarity: 3, pickup: true, student: mockSnapshot.pickupStudents[0] },
});

function renderScreen() {
  return render(<EventRecruitmentSimulator />);
}

const settle = () =>
  act(() => {
    jest.advanceTimersByTime(500);
  });
const bar = () => document.querySelector<HTMLElement>(".v2-floating-inverse") as HTMLElement;
// The buttons are in the empty results card (wide screens) and in the bar (narrow ones) until the first pull. CSS shows one
// of the two, and jsdom has no CSS, so the tests name the place they press.
const startCard = () => screen.getByText("아직 모집 결과가 없어요").parentElement as HTMLElement;
const tenPull = () => within(bar()).getByRole("button", { name: "10회 모집" });
const toggleTarget = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}\\(수영복\\) 선택`) }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockSnapshot = snapshot();
  mockRuleSet = "call_charge_v1";
  mockFreePulls = 0;
  mockPlannerStacks = { kind: "none" };
  mockDraw = (args) => draw(args);
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe("event recruitment simulator screen", () => {
  it("says there is nothing to simulate for an event without pickup students", () => {
    mockSnapshot = snapshot([]);
    renderScreen();

    expect(screen.getByText("시뮬레이션할 픽업 학생이 없어요")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "10회 모집" })).toBeNull();
  });

  it("starts with the first pickup as the target, no results and no summary", () => {
    renderScreen();

    expect(screen.getByRole("button", { name: /^키사키\(수영복\) 선택, .*목표 1순위/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^슌\(수영복\) 선택, .*목표/ })).toBeNull();
    // Only the heading over the students asks for a target.
    expect(screen.getAllByText("목표 학생을 선택해주세요")).toHaveLength(1);
    expect(screen.getByText("아직 모집 결과가 없어요")).toBeTruthy();
    expect(within(bar()).queryByText(/회$/)).toBeNull();
    expect(within(bar()).getByRole("button", { name: /^픽업 학생: 키사키\(수영복\)/ })).toBeTruthy();
  });

  it("is left without a target when the first one is taken out, and asks for a target", () => {
    renderScreen();

    toggleTarget("키사키");

    expect(screen.getAllByText("목표 학생을 선택해주세요")).toHaveLength(3);
    expect((within(bar()).getByRole("button", { name: "모두 얻을 때까지" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("starts from the empty results card and carries on in the bar, with the focus on the same button", () => {
    renderScreen();
    expect(screen.getByRole("heading", { name: "목표 학생을 선택해주세요" })).toBeTruthy();

    const hundred = within(startCard()).getByRole("button", { name: "100회 모집" });
    hundred.focus();
    fireEvent.click(hundred);

    expect(screen.queryByText("아직 모집 결과가 없어요")).toBeNull();
    expect(within(bar()).getByText("100회")).toBeTruthy();
    expect(document.activeElement).toBe(within(bar()).getByRole("button", { name: "100회 모집" }));
    expect(screen.getByRole("heading", { name: "목표 학생" })).toBeTruthy();
  });

  it("starts again from the first pickup of another event's recruitment, with no result or target of the first", () => {
    const { rerender } = renderScreen();
    toggleTarget("키사키");
    toggleTarget("슌");
    fireEvent.click(tenPull());
    expect(screen.getByText("1~10회")).toBeTruthy();

    // A client navigation to another event keeps the route component and changes only its data.
    mockSnapshot = {
      ...snapshot([student("hina", "히나(수영복)"), student("iori", "이오리(수영복)")]),
      recruitmentGroupUid: "group-2",
    };
    rerender(<EventRecruitmentSimulator />);

    expect(screen.getByText("아직 모집 결과가 없어요")).toBeTruthy();
    expect(screen.queryByText("1~10회")).toBeNull();
    expect(screen.getByRole("button", { name: /^히나\(수영복\) 선택, .*목표 1순위/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^슌\(수영복\) 선택/ })).toBeNull();
  });

  it("recruits ten on the first click even after a start stack was typed and the field never blurred", () => {
    renderScreen();

    fireEvent.change(screen.getByRole("spinbutton", { name: "시작 모집 스택" }), { target: { value: "37" } });
    fireEvent.click(tenPull());

    expect(screen.getByText("1~10회")).toBeTruthy();
    expect(within(bar()).getByText("10회")).toBeTruthy();
    // The stack the run started from, plus ten.
    expect(within(bar()).getByRole("button", { name: /^픽업 학생: 키사키\(수영복\), 모집 스택 47/ })).toBeTruthy();
  });

  it("starts from the stacks of the planner and says so in the help", () => {
    mockPlannerStacks = { kind: "stacks", stacks: { regular: 57, limited: 23 } };
    renderScreen();

    expect((screen.getByRole("spinbutton", { name: "시작 모집 스택" }) as HTMLInputElement).value).toBe("57");

    fireEvent.click(screen.getByRole("button", { name: "스택 설명" }));
    expect(within(screen.getByRole("dialog", { name: "스택 설명" })).getByText("청휘석 플래너에서 불러왔어요.")).toBeTruthy();
  });

  it("says when the planner's stacks could not be read, instead of showing stacks of 0 as if they were read", () => {
    mockPlannerStacks = { kind: "failed" };
    renderScreen();

    expect(screen.getByText("청휘석 플래너에서 스택을 불러오지 못했어요")).toBeTruthy();
    expect((screen.getByRole("spinbutton", { name: "시작 모집 스택" }) as HTMLInputElement).value).toBe("0");
  });

  it("does not use the planner's stacks for a signed-out visitor, and says nothing about them", () => {
    renderScreen();

    expect(screen.queryByText(/플래너/)).toBeNull();
    expect((screen.getByRole("spinbutton", { name: "시작 모집 스택" }) as HTMLInputElement).value).toBe("0");
  });

  it("keeps the results and both stacks when the pickup changes, and clears them only after the reset dialog", () => {
    mockSnapshot = snapshot([student("kisaki", "키사키(수영복)"), student("shun", "슌(수영복)", "limited" as never)]);
    renderScreen();
    toggleTarget("슌");
    fireEvent.click(tenPull());
    fireEvent.click(tenPull());
    expect(screen.getByText("11~20회")).toBeTruthy();

    fireEvent.click(within(bar()).getByRole("button", { name: /^픽업 학생:/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^슌/ }));

    expect(screen.getByText("1~10회")).toBeTruthy();
    expect(screen.getByText("11~20회")).toBeTruthy();
    expect(within(bar()).getByText("20회")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "결과를 모두 지울까요?" })).toBeNull();

    fireEvent.click(within(bar()).getByRole("button", { name: "초기화" }));
    const dialog = screen.getByRole("dialog", { name: "결과를 모두 지울까요?" });
    expect(within(dialog).getByText(/모집 결과 20회가 사라지고/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    settle();
    expect(screen.getByText("11~20회")).toBeTruthy();

    fireEvent.click(within(bar()).getByRole("button", { name: "초기화" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "결과를 모두 지울까요?" })).getByRole("button", { name: "초기화" }));
    settle();
    expect(screen.getByText("아직 모집 결과가 없어요")).toBeTruthy();
    // The targets stay.
    expect(screen.getByRole("button", { name: /^키사키\(수영복\) 선택, .*목표 1순위/ })).toBeTruthy();
  });

  it("repeats until the targets are obtained and then stops by itself, and a stop works at any time", () => {
    let draws = 0;
    mockDraw = (args) => draw(args, ++draws === 3 ? kisakiPull(4) : {});
    renderScreen();

    fireEvent.click(within(bar()).getByRole("button", { name: "모두 얻을 때까지" }));
    expect(within(bar()).getByRole("button", { name: "중지" })).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(draws).toBe(3);
    expect(within(bar()).getByRole("button", { name: "모두 얻을 때까지" })).toBeTruthy();
    expect(within(bar()).getByRole("img", { name: "목표 학생을 모두 얻음" })).toBeTruthy();
    expect(within(bar()).getByText("30회")).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith("recruitment_simulated", { mode: "until_target" });

    // A new run that is stopped part-way.
    fireEvent.click(within(bar()).getByRole("button", { name: "초기화" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "초기화" }));
    draws = -100;
    fireEvent.click(within(bar()).getByRole("button", { name: "모두 얻을 때까지" }));
    act(() => {
      jest.advanceTimersByTime(1100);
    });
    fireEvent.click(within(bar()).getByRole("button", { name: "중지" }));
    const stoppedAt = within(bar()).getByText(/^\d+회$/).textContent;
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(within(bar()).getByText(/^\d+회$/).textContent).toBe(stoppedAt);
    expect(within(bar()).getByRole("img", { name: "중지됨" })).toBeTruthy();
  });

  it("recruits a hundred at once, and counts it apart from a ten-pull", () => {
    renderScreen();

    fireEvent.click(within(bar()).getByRole("button", { name: "100회 모집" }));

    expect(within(bar()).getByText("100회")).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith("recruitment_simulated", { mode: "hundred_pull" });
    fireEvent.click(tenPull());
    expect(mockTrack).toHaveBeenCalledWith("recruitment_simulated", { mode: "ten_pull" });
  });

  it("marks the card of a target with its pull count and the stack it reset", () => {
    mockDraw = (args) => draw(args, { 4: { ...kisakiPull(4)[4], resetCharge: true } }, 0);
    renderScreen();

    fireEvent.click(tenPull());
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(screen.getByRole("img", { name: /★3 키사키\(수영복\), 픽업, 스택 0으로 초기화, 목표 학생/ })).toBeTruthy();
    expect(screen.getAllByText(/5회째/).length).toBeGreaterThan(0);
    // The run's place goes by the pull the target came at (1 - 0.993^5), not by the ten pulls recruited.
    expect(screen.getByText("상위 3%")).toBeTruthy();
  });

  it("shows the legacy rule's exchange after 200 pulls and recruits the exchanged student as a target", () => {
    mockRuleSet = "legacy_points";
    mockDraw = (args) => ({ ...draw(args), scope: null });
    renderScreen();
    toggleTarget("슌");

    fireEvent.click(within(bar()).getByRole("button", { name: "100회 모집" }));
    fireEvent.click(within(bar()).getByRole("button", { name: "100회 모집" }));

    expect(screen.getByText("200회 모집 포인트 교환")).toBeTruthy();
    expect(screen.queryByRole("spinbutton", { name: "시작 특별 스택" })).toBeNull();
  });

  it("names the stack kind of each pickup only when the kinds are mixed", () => {
    mockSnapshot = snapshot([student("kisaki", "키사키(수영복)"), student("shun", "슌(수영복)", "limited" as never)]);
    renderScreen();

    expect(screen.getByRole("button", { name: /^키사키\(수영복\) 선택, 모집 스택/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^슌\(수영복\) 선택, 특별 스택/ })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "시작 모집 스택" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "시작 특별 스택" })).toBeTruthy();
  });

  it("opens the stack help from the keyboard, closes it with Escape or Tab, and gives focus back to its button", () => {
    renderScreen();
    const trigger = screen.getByRole("button", { name: "스택 설명" });

    trigger.focus();
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "스택 설명" })).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("dialog", { name: "스택 설명" }), { key: "Tab" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("updates the open stack help while the run goes on, and keeps it open", () => {
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: "스택 설명" }));
    const help = screen.getByRole("dialog", { name: "스택 설명" });
    expect(within(help).getByText("100까지 100회", { selector: "span" })).toBeTruthy();

    fireEvent.click(tenPull());

    expect(within(screen.getByRole("dialog", { name: "스택 설명" })).getByText("100까지 90회", { selector: "span" })).toBeTruthy();
  });

  it("shows new results at once while the effects are skipped", () => {
    renderScreen();
    fireEvent.click(tenPull());
    expect(document.querySelectorAll(".opacity-100").length).toBe(10);

    const skip = screen.getByRole("switch", { name: "연출 건너뛰기" });
    expect(skip.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(skip);
    expect(skip.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(tenPull());

    expect(screen.getByText("11~20회")).toBeTruthy();
    expect(document.querySelectorAll(".opacity-100").length).toBe(0);
  });

  it("finds a student outside the pickups and takes the student as a target", () => {
    mockSnapshot = {
      ...snapshot(),
      nonPickupStudentsByTier: { tier1: [], tier2: [], tier3: [student("hina", "히나(수영복)")] },
    };
    renderScreen();

    fireEvent.click(screen.getByRole("button", { name: "픽업 외 학생" }));
    const dialog = screen.getByRole("dialog", { name: "목표 학생을 선택해주세요" });
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "픽업 외 학생 검색" }), { target: { value: "없는" } });
    settle();
    expect(within(dialog).getByText("검색 결과가 없어요.")).toBeTruthy();
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "픽업 외 학생 검색" }), { target: { value: "히나" } });
    settle();
    fireEvent.click(within(dialog).getByRole("button", { name: /^히나\(수영복\) 선택/ }));

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("button", { name: /^히나\(수영복\) 선택, 픽업 외 학생, 목표 2순위/ })).toBeTruthy();
  });

  it("stops the repeat timer when the screen unmounts", () => {
    const spy = jest.spyOn(window, "clearInterval");
    const { unmount } = renderScreen();
    fireEvent.click(within(bar()).getByRole("button", { name: "모두 얻을 때까지" }));

    unmount();

    expect(spy).toHaveBeenCalled();
    expect(() => jest.advanceTimersByTime(3000)).not.toThrow();
  });
});

describe("event recruitment simulator screen in English", () => {
  const spoken = () =>
    Array.from(document.querySelectorAll("[aria-label], [alt], [placeholder], [title]"), (element) =>
      ["aria-label", "alt", "placeholder", "title"].map((name) => element.getAttribute(name) ?? "").join(" "),
    ).join(" ");

  it("writes no Korean before a run, after it, and in its dialogs", () => {
    mockSnapshot = snapshot([student("kisaki", "Kisaki (Swimsuit)"), student("shun", "Shun (Swimsuit)")]);
    mockDraw = (args) =>
      draw(
        args,
        Object.fromEntries(Array.from({ length: 10 }, (_, slot) => [slot, { student: { ...filler, name: "Filler" } }])),
      );
    render(
      <SiteLanguageProvider value="en">
        <EventRecruitmentSimulator />
      </SiteLanguageProvider>,
    );
    const expectTranslated = () => expect(`${document.body.textContent} ${spoken()}`).not.toMatch(/[가-힣]/);
    expectTranslated();

    fireEvent.click(within(bar()).getByRole("button", { name: "10 pulls" }));
    settle();
    expect(within(bar()).getByText("10 pulls", { selector: "b" })).toBeTruthy();
    expectTranslated();

    fireEvent.click(screen.getByRole("button", { name: "About Recruitment Charge" }));
    expectTranslated();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    fireEvent.click(screen.getByRole("button", { name: "Add student" }));
    expectTranslated();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    fireEvent.click(within(bar()).getByRole("button", { name: "Reset" }));
    expectTranslated();
  });
});
