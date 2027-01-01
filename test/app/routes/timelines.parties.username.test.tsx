/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRoutesStub, MemoryRouter } from "react-router";
import { routeError } from "~/lib/http-errors";
import type { Party } from "~/models/party";
import { PartiesRouteError } from "~/routes/timelines.parties._components/PartiesRouteError";
import type { PartyViewRaid, PartyViewStudent } from "~/routes/timelines.parties._components/PartyView";
import { UserPartiesScreen } from "~/routes/timelines.parties._components/UserPartiesScreen";

const students: PartyViewStudent[] = [
  { uid: "10000", name: "아루", tier: 5 },
  { uid: "10002", name: "시로코*테러", tier: 8 },
  { uid: "10003", name: "하루나", tier: null },
];

const raids: PartyViewRaid[] = [
  {
    raidType: "total_assault",
    seasonIndex: 3,
    terrain: "indoor",
    startAt: "2024-01-02T03:00:00.000Z",
    raidBoss: { uid: "binah", name: "비나" },
  },
  {
    raidType: "allied",
    seasonIndex: 1,
    terrain: "outdoor",
    startAt: null,
    raidBoss: { uid: "ally", name: "연합 보스" },
  },
] as PartyViewRaid[];

const party = (overrides: Partial<Party> = {}): Party => ({
  uid: "party-1",
  name: "편성 하나",
  studentIds: [["10000", "10002", "10003"]],
  raidType: null,
  seasonIndex: null,
  memo: null,
  showAsRaidTip: false,
  ...overrides,
});

function renderScreen(parties: Party[]) {
  return render(
    <MemoryRouter>
      <UserPartiesScreen username="sensei" parties={parties} students={students} raids={raids} />
    </MemoryRouter>,
  );
}

describe("previous parties screen", () => {
  it("shows the header, the notice, and the back link", () => {
    renderScreen([party()]);

    expect(screen.getByRole("heading", { level: 1, name: "이전 편성·공략" })).toBeTruthy();
    expect(screen.getByText("@sensei 선생님이 이전 방식으로 등록한 편성과 공략이에요")).toBeTruthy();
    expect(screen.getByText("공략/타임라인 작성 기능이 추가됐어요")).toBeTruthy();
    expect(
      screen.getByText("기존 페이지에서는 더 이상 작성할 수 없어요. 새로운 공략/타임라인 기능을 이용해 주세요."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "공략/택틱 영상" }).getAttribute("href")).toBe("/timelines");
  });

  it("shows the empty state when no party is registered", () => {
    renderScreen([]);

    expect(screen.getByText("아직 등록한 공략 정보가 없어요")).toBeTruthy();
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("links a raid that has a season page and shows its type, boss, terrain, and date", () => {
    renderScreen([party({ raidType: "total_assault", seasonIndex: 3, showAsRaidTip: true })]);

    const link = screen.getByRole("link", { name: /총력전 비나/ });
    expect(link.getAttribute("href")).toBe("/raids/total-assault/3");
    expect(within(link).getByText("총력전 비나")).toBeTruthy();
    expect(within(link).getByText("실내 · 2024/01/02")).toBeTruthy();
    expect(within(link).getByText("컨텐츠 공략으로 공개중")).toBeTruthy();
    expect(within(link).getByRole("img", { name: "비나 레이드" })).toBeTruthy();
  });

  it("shows a raid without a season page unlinked", () => {
    renderScreen([party({ raidType: "allied", seasonIndex: 1 })]);

    expect(screen.getByText("연합작전 연합 보스")).toBeTruthy();
    expect(screen.getByText("야외")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /연합작전/ })).toBeNull();
    expect(screen.queryByText("컨텐츠 공략으로 공개중")).toBeNull();
  });

  it("shows no raid when the party has none or the season is unknown", () => {
    renderScreen([party(), party({ uid: "party-2", name: "편성 둘", raidType: "total_assault", seasonIndex: 99 })]);

    expect(screen.queryByText(/총력전/)).toBeNull();
  });

  it("keeps null and unknown students as empty slots and marks only recruited tiers", () => {
    renderScreen([party({ studentIds: [["10000", null, "99999", "10002", "10003"]] })]);

    const items = within(screen.getByRole("article")).getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items.map((item) => (item.textContent?.includes("비어 있음") ? "empty" : "student"))).toEqual([
      "student",
      "empty",
      "empty",
      "student",
      "student",
    ]);
    // 5 is a five-star student, 8 is the exclusive weapon at level 3, and a student that is not recruited has no tier.
    expect(items[0].textContent).toContain("5성");
    expect(items[3].textContent).toContain("고유무기 3");
    expect(items[4].textContent).not.toMatch(/성|고유무기/);
    // The variant stays with the name.
    expect(items[3].textContent).toContain("시로코");
    expect(items[3].textContent).toContain("테러");
  });

  it("shows each squad of a party in its own row", () => {
    renderScreen([party({ studentIds: [["10000"], [], ["10002", "10003"]] })]);

    const article = screen.getByRole("article");
    expect(within(article).getAllByRole("list")).toHaveLength(2);
  });

  it("shows a short memo whole, with no toggle", () => {
    renderScreen([party({ memo: "짧은 메모" })]);

    expect(screen.getByText("짧은 메모")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("cuts a long memo at 100 characters and opens and closes it", () => {
    const memo = `${"가".repeat(100)}나머지 내용`;
    renderScreen([party({ memo })]);

    expect(screen.queryByText(/나머지 내용/)).toBeNull();
    const open = screen.getByRole("button", { name: "... 더보기" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(open.parentElement?.textContent).toBe(`${"가".repeat(100)}... 더보기`);

    fireEvent.click(open);
    expect(screen.getByText(memo)).toBeTruthy();
    const close = screen.getByRole("button", { name: "... 감추기" });
    expect(close.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(close);
    expect(screen.queryByText(/나머지 내용/)).toBeNull();
    expect(screen.getByRole("button", { name: "... 더보기" })).toBeTruthy();
  });

  it("keeps each party's memo state apart", () => {
    const memo = "가".repeat(120);
    renderScreen([party({ memo }), party({ uid: "party-2", name: "편성 둘", memo })]);

    fireEvent.click(screen.getAllByRole("button", { name: "... 더보기" })[0]);
    expect(screen.getAllByRole("button", { name: "... 감추기" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "... 더보기" })).toHaveLength(1);
  });
});

describe("previous parties error screen", () => {
  function renderError(status: number, code: string, message: string) {
    const Stub = createRoutesStub([
      {
        path: "/timelines/parties/:username",
        loader: () => {
          throw routeError(status, code, message);
        },
        Component: () => null,
        ErrorBoundary: PartiesRouteError,
      },
    ]);
    return render(<Stub initialEntries={["/timelines/parties/@ghost"]} />);
  }

  it("keeps the message of a missing profile", async () => {
    renderError(404, "sensei.not_found", "선생님을 찾을 수 없어요");

    expect(await screen.findByText("선생님을 찾을 수 없어요")).toBeTruthy();
    expect(screen.getByText("페이지를 찾을 수 없어요")).toBeTruthy();
  });

  it("keeps the message of a private profile", async () => {
    renderError(403, "sensei.profile_private", "이 프로필은 비공개예요");

    expect(await screen.findByText("이 프로필은 비공개예요")).toBeTruthy();
    expect(screen.getByText("접근 권한이 없어요")).toBeTruthy();
  });

  it("offers a retry on a server failure", async () => {
    renderError(500, "internal", "서버 오류");

    expect(await screen.findByRole("button", { name: "다시 시도" })).toBeTruthy();
    expect(screen.getByText("알 수 없는 오류가 발생했어요")).toBeTruthy();
  });
});
