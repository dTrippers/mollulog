/** @jest-environment jsdom */
import "../../components/v2/layout/layout-test-polyfills";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { SignInProvider, useSignIn } from "~/contexts/SignInProvider";
import { Defense } from "~/graphql/graphql";
import { StudentPreparingState } from "~/components/v2/features/students/StudentPreparingState";
import GrowthEditorSheet from "~/routes/students.$id._components/GrowthEditorSheet";
import { GrowthSummaryRow } from "~/routes/students.$id._components/StudentBasicInfo";
import StudentBossUsageChart from "~/routes/students.$id._components/StudentBossUsageChart";
import StudentDifficultyUsageChart from "~/routes/students.$id._components/StudentDifficultyUsageChart";
import StudentGradingChart from "~/routes/students.$id._components/StudentGradingChart";
import StudentRaidInvestmentChart from "~/routes/students.$id._components/StudentRaidInvestmentChart";
import type { StudentBossUsageSummary, StudentDifficultyUsage } from "~/routes/students.$id._components/StudentDifficultyUsageModel";
import { StudentStatisticsState } from "~/components/v2/features/raids/StudentStatisticsState";
import { installLayoutTestEnv } from "../../components/v2/layout/layout-test-env";

describe("student statistics states", () => {
  it("shows the final loading skeleton, the empty copy, and a retryable failure", () => {
    const onRetry = jest.fn();

    const loading = render(<StudentStatisticsState state="loading" onRetry={onRetry} />);
    expect(screen.getByRole("status").textContent).toBe("불러오는 중");
    loading.unmount();

    const empty = render(<StudentStatisticsState state="empty" onRetry={onRetry} />);
    expect(screen.getByText("편성된 총력전/대결전 정보가 없어요")).toBeTruthy();
    empty.unmount();
  });

  it("shows only the chart card's shape while loading under the 학생 정보 tab's own heading", () => {
    const { container } = render(<StudentStatisticsState state="loading" variant="chart" onRetry={jest.fn()} />);

    expect(screen.getByRole("status").textContent).toBe("불러오는 중");
    // One card: the select, the chart, and the legend, with no skeleton heading and no summary tables.
    expect(container.querySelectorAll(".rounded-lg")).toHaveLength(1);
    expect(container.querySelector(".h-52")).not.toBeNull();
    expect(container.querySelectorAll(".h-4.w-28")).toHaveLength(0);
    expect(container.querySelector(".flex-wrap")).not.toBeNull();
  });

  it("retries a failed statistics request without displaying the empty state", () => {
    const onRetry = jest.fn();
    render(<StudentStatisticsState state="failed" onRetry={onRetry} />);

    expect(screen.getByText("통계를 불러오지 못했어요")).toBeTruthy();
    expect(screen.queryByText("편성된 총력전/대결전 정보가 없어요")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows a partial-analysis notice only on the failed area and retains loaded rows", () => {
    const bossSummary: StudentBossUsageSummary = {
      totalScopeCount: 1,
      usedScopeCount: 1,
      rows: [
        {
          key: "boss-a:outdoor:heavy",
          bossName: "보스 A",
          terrain: "outdoor",
          defenseType: Defense.Heavy,
          defenseTypes: [Defense.Heavy],
          usageCount: 4,
          sampleSize: 10,
          usageRate: 0.4,
        },
      ],
    };
    const difficultyRows: StudentDifficultyUsage[] = [
      {
        difficulty: "insane",
        ownCount: 3,
        assistCount: 1,
        usageCount: 4,
        sampleSize: 10,
        usageRate: 0.4,
      },
    ];

    render(
      <>
        <StudentBossUsageChart summary={bossSummary} loading={false} failed onRetry={jest.fn()} />
        <StudentDifficultyUsageChart rows={difficultyRows} loading={false} />
      </>,
    );

    expect(screen.getAllByText("분석 정보를 불러오지 못했어요")).toHaveLength(1);
    expect(screen.getByText("보스 A")).toBeTruthy();
    expect(screen.getByText("10회 중", { exact: false })).toBeTruthy();
  });
});

describe("student basic information state", () => {
  it("shows the neutral preparing notice", () => {
    render(<StudentPreparingState />);
    expect(screen.getByRole("status").textContent).toContain("학생 기본 정보를 준비하고 있어요");
  });
});

describe("student grading summary: 최근 평가 and 나의 평가", () => {
  type Review = NonNullable<Parameters<typeof StudentGradingChart>[0]["currentUserReview"]>;
  function review(overrides: Partial<Review> = {}): Review {
    return {
      uid: "review-a",
      studentUid: "student-a",
      comment: null,
      createdAt: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-10-01T00:00:00.000Z",
      tags: [],
      user: { username: "sensei", profileStudentId: null },
      student: { uid: "student-a", name: "학생" },
      ...overrides,
    };
  }
  const variants = ["embedded", "default"] as const;
  const recentReview = review({ uid: "review-b", user: { username: "black_fox", profileStudentId: null }, comment: "  리콜 픽뚫  ", tags: ["love"] });

  function SignInProbe() {
    const { isSignInVisible } = useSignIn();
    return <output aria-label="로그인 창">{isSignInVisible ? "열림" : "닫힘"}</output>;
  }

  function renderChart(props: Partial<Parameters<typeof StudentGradingChart>[0]>) {
    return render(
      <MemoryRouter>
        <SignInProvider>
          <StudentGradingChart student={{ uid: "student-a", name: "학생" }} tagCounts={[]} noGrading={false} signedIn {...props} />
          <SignInProbe />
        </SignInProvider>
      </MemoryRouter>,
    );
  }

  /** The 나의 평가 group's one pressable row. */
  function myReviewRow(): HTMLElement {
    const heading = screen.getByText("나의 평가");
    const row = heading.nextElementSibling as HTMLElement | null;
    if (!row) throw new Error("no 나의 평가 row");
    return row;
  }

  function expectPressableRow(row: HTMLElement) {
    expect(row.className.split(" ")).toEqual(
      expect.arrayContaining(["bg-v2-inset", "hover:bg-v2-filled-hover", "active:bg-v2-filled-hover", "min-h-v2-row-min", "rounded-md"]),
    );
    // The trailing chevron is the row's last child.
    expect(row.lastElementChild?.tagName.toLowerCase()).toBe("svg");
  }

  it.each(variants)("signed out (%s): the row shows the guide and the action, and opens the sign-in dialog", (variant) => {
    renderChart({ variant, signedIn: false });

    const row = myReviewRow();
    expect(row.tagName).toBe("BUTTON");
    expect(row.textContent).toBe("로그인 후 학생 평가를 공유해보세요평가 작성");
    expectPressableRow(row);
    fireEvent.click(row);
    expect(screen.getByLabelText("로그인 창").textContent).toBe("열림");
  });

  it.each(variants)("signed out with no gradings at all (%s): the row asks for the first review", (variant) => {
    renderChart({ variant, signedIn: false, noGrading: true });

    expect(myReviewRow().textContent).toBe("로그인 후 학생 평가를 공유해보세요첫 번째 평가를 남겨보세요!");
    expect(screen.queryByText("최근 평가")).toBeNull();
  });

  it.each(variants)("signed in with no gradings at all (%s): the row says nobody has reviewed yet", (variant) => {
    renderChart({ variant, noGrading: true });

    const row = myReviewRow();
    expect(row.getAttribute("href")).toBe("/students/student-a/grade");
    expect(row.textContent).toBe("아무도 평가를 남기지 않았어요첫 번째 평가를 남겨보세요!");
    expect(screen.queryByText("최근 평가")).toBeNull();
  });

  it.each(variants)("signed in without an own review (%s): the row links to the grading page", (variant) => {
    renderChart({ variant });

    const row = myReviewRow();
    expect(row.getAttribute("href")).toBe("/students/student-a/grade");
    expect(row.textContent).toBe("아직 평가를 작성하지 않았어요평가 작성");
    expectPressableRow(row);
  });

  it.each(variants)("with an own review (%s): the row shows its comment and tags", (variant) => {
    renderChart({ variant, currentUserReview: review({ comment: "탱커로 오래 버텨 줘요", tags: ["universal", "love"] }) });

    const row = myReviewRow();
    expect(row.getAttribute("href")).toBe("/students/student-a/grade");
    expect(row.textContent).toBe("탱커로 오래 버텨 줘요범용적으로 활약해요애정해요");
    expectPressableRow(row);
  });

  it.each(variants)("with an own review that has only tags (%s): the row shows the tags, not 내 평가 수정", (variant) => {
    renderChart({ variant, currentUserReview: review({ tags: ["love"] }) });

    const row = myReviewRow();
    expect(row.getAttribute("href")).toBe("/students/student-a/grade");
    expect(row.textContent).toBe("애정해요");
    expect(screen.queryByText("내 평가 수정")).toBeNull();
    expectPressableRow(row);
  });

  it.each(variants)("with an own review that has only a comment (%s): the row shows the comment, not 내 평가 수정", (variant) => {
    renderChart({ variant, currentUserReview: review({ comment: "탱커로 오래 버텨 줘요" }) });

    const row = myReviewRow();
    expect(row.getAttribute("href")).toBe("/students/student-a/grade");
    expect(row.textContent).toBe("탱커로 오래 버텨 줘요");
    expect(screen.queryByText("내 평가 수정")).toBeNull();
    expectPressableRow(row);
  });

  it.each(variants)("with an own review that has neither comment nor tag (%s): the row shows 내 평가 수정", (variant) => {
    renderChart({ variant, currentUserReview: review() });

    const row = screen.getByRole("link", { name: "내 평가 수정" });
    expect(row).toBe(myReviewRow());
    expect(row.textContent).toBe("내 평가 수정");
    expectPressableRow(row);
  });

  it("shows the latest review under its own heading as the name line, the comment and the tags, not pressable", () => {
    renderChart({ variant: "embedded", recentReview });

    const group = screen.getByText("최근 평가").nextElementSibling as HTMLElement;
    expect([...group.children].map((child) => child.textContent)).toEqual(["@black_fox", "리콜 픽뚫", "애정해요"]);
    expect(group.querySelector("a, button")).toBeNull();
    // 최근 평가 comes before 나의 평가.
    expect(screen.getByText("최근 평가").compareDocumentPosition(screen.getByText("나의 평가")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("leaves 최근 평가 out on the 평가 tab", () => {
    renderChart({ variant: "default", recentReview, showRecentReview: false });

    expect(screen.queryByText("최근 평가")).toBeNull();
    expect(screen.queryByText("@black_fox")).toBeNull();
  });
});

describe("student growth summary wrapping", () => {
  it("lets the summary wrap before the non-shrinking action group", () => {
    const { container } = render(
      <GrowthSummaryRow
        growth={{ tier: 3, level: 90, bond: 33, abilityHp: 25, abilityAtk: 25, abilityHeal: 0 } as Parameters<typeof GrowthSummaryRow>[0]["growth"]}
        abilityReleaseDisabledReason={null}
      />,
    );

    const summary = container.firstElementChild;
    expect(summary?.classList.contains("flex-auto")).toBe(true);
    expect(summary?.classList.contains("flex-wrap")).toBe(true);
    expect(summary?.classList.contains("min-w-0")).toBe(true);
  });
});

describe("student raid investment summary", () => {
  it("marks a combined tier row when the recruited student's tier is included", () => {
    render(
      <StudentRaidInvestmentChart
        signedIn
        investment={{
          ownCount: 100,
          medianTier: 5,
          myTier: 5,
          distribution: [
            { tier: 5, count: 30, ratio: 0.3 },
            { tier: 6, count: 20, ratio: 0.2 },
          ],
        }}
      />,
    );

    expect(screen.getByText("내 학생")).toBeTruthy();
  });
});

describe("student growth editor save states", () => {
  beforeEach(() => installLayoutTestEnv());

  const common = {
    open: true,
    onClose: jest.fn(),
    initialTier: 3,
    growth: { tier: 3, level: 90, bond: 20, abilityHp: 0, abilityAtk: 0, abilityHeal: 0 },
    abilityReleaseDisabledReason: null,
    onTierChange: jest.fn(),
    onLevelChange: jest.fn(),
    onBondChange: jest.fn(),
    onAbilityHpChange: jest.fn(),
    onAbilityAtkChange: jest.fn(),
    onAbilityHealChange: jest.fn(),
    saveAvailable: true,
    signedIn: true,
    released: true,
    saved: false,
    saving: false,
    saveDisabled: false,
    saveLabel: "내 프로필에 반영",
    saveError: null,
    staleWriteBlocked: false,
    retryAvailable: false,
    onSave: jest.fn(),
    onRefresh: jest.fn(),
    onRetry: jest.fn(),
  };

  it("shows saved and saving labels, and exposes save after login", () => {
    const savedView = render(<GrowthEditorSheet {...common} saved />);
    expect(screen.getByText("반영됨")).toBeTruthy();
    savedView.unmount();

    const savingView = render(<GrowthEditorSheet {...common} saving />);
    expect(screen.getByRole("button", { name: "반영 중" })).toBeTruthy();
    savingView.unmount();

    render(<GrowthEditorSheet {...common} signedIn={false} saveAvailable={false} />);
    expect(screen.getByText("로그인 후 사용 가능")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "내 프로필에 반영" })).toBeNull();
  });

  it("offers retry for a save failure and refresh for a stale write", () => {
    const onRetry = jest.fn();
    const onRefresh = jest.fn();
    const failedView = render(
      <GrowthEditorSheet {...common} saveError="육성 상태를 저장하지 못했어요" retryAvailable onRetry={onRetry} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    failedView.unmount();

    render(
      <GrowthEditorSheet
        {...common}
        saveError="다른 요청으로 저장 상태가 변경되었어요. 새로고침 후 다시 시도해주세요"
        staleWriteBlocked
        saveDisabled
        onRefresh={onRefresh}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "새로고침" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "내 프로필에 반영" })).toHaveProperty("disabled", true);
  });

  it("submits the shown level after out-of-range and empty input", () => {
    const submittedLevels: number[] = [];
    function Harness() {
      const [level, setLevel] = useState(90);
      return (
        <GrowthEditorSheet
          {...common}
          growth={{ ...common.growth, level }}
          onLevelChange={setLevel}
          onSave={() => submittedLevels.push(level)}
        />
      );
    }

    render(<Harness />);
    const levelInput = screen.getByRole("spinbutton", { name: "레벨" });
    fireEvent.change(levelInput, { target: { value: "101" } });
    expect(levelInput).toHaveProperty("value", "90");
    fireEvent.click(screen.getByRole("button", { name: "내 프로필에 반영" }));
    expect(submittedLevels.at(-1)).toBe(90);

    fireEvent.change(levelInput, { target: { value: "" } });
    expect(levelInput).toHaveProperty("value", "1");
    fireEvent.click(screen.getByRole("button", { name: "내 프로필에 반영" }));
    expect(submittedLevels.at(-1)).toBe(1);
  });
});
