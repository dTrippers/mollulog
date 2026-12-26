/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import RaidScoreUtil from "~/routes/utils.raidscore";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

jest.mock("~/models/raid-season.server", () => ({ getKoreanRaidSchedules: jest.fn() }));
jest.mock("~/lib/google-analytics-events.client", () => ({ trackGoogleAnalyticsEventOncePerPage: jest.fn() }));

import { trackGoogleAnalyticsEventOncePerPage } from "~/lib/google-analytics-events.client";

const TIME_TO_SCORE_KEY = "raid-score-util-timeToScore";
const SCORE_TO_TIME_KEY = "raid-score-util-scoreToTime";

const bossOptions = [
  { uid: "binah", name: "비나" },
  { uid: "kaiten", name: "카이텐" },
];

async function renderPage() {
  const Stub = createRoutesStub([{ path: "/utils/raidscore", Component: RaidScoreUtil, loader: () => ({ bossOptions }) }]);
  render(<Stub initialEntries={["/utils/raidscore"]} />);
  await screen.findByRole("heading", { name: "총력전 점수 계산기" });
}

function chooseBoss(name: string) {
  fireEvent.click(screen.getByLabelText("대상 보스"));
  fireEvent.click(screen.getByRole("option", { name }));
}

function fieldValue(label: string) {
  return (screen.getByLabelText(label) as unknown as { value: string }).value;
}

// binah (180 seconds) at lunatic, cleared in 01:39.000.
const BINAH_LUNATIC_SCORE = "53,317,880";

beforeEach(() => {
  installLayoutTestEnv();
  localStorage.clear();
  jest.mocked(trackGoogleAnalyticsEventOncePerPage).mockClear();
});

describe("raid score calculator", () => {
  it("converts a clear time to a score and keeps the inputs for the next visit", async () => {
    await renderPage();
    expect(screen.queryByText("계산된 점수")).toBeNull();

    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("난이도"), { target: { value: "lunatic" } });
    fireEvent.change(screen.getByLabelText("소요 시간"), { target: { value: "01:39.000" } });

    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();
    expect(screen.getByText("계산된 점수")).toBeTruthy();
    expect(trackGoogleAnalyticsEventOncePerPage).toHaveBeenCalledWith("calculator_used", { tool: "raidscore" });
    expect(JSON.parse(localStorage.getItem(TIME_TO_SCORE_KEY) ?? "null")).toEqual({
      boss: "binah",
      difficulty: "lunatic",
      timeString: "01:39.000",
    });
  });

  it("converts a score to a difficulty and time", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "점수 → 시간" }));

    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("점수"), { target: { value: BINAH_LUNATIC_SCORE } });

    expect(await screen.findByText("루나틱 / 01:39.000")).toBeTruthy();
    expect(screen.getByText("계산 결과")).toBeTruthy();
    expect(trackGoogleAnalyticsEventOncePerPage).toHaveBeenCalledWith("calculator_used", { tool: "raidscore" });
    expect(JSON.parse(localStorage.getItem(SCORE_TO_TIME_KEY) ?? "null")).toEqual({
      boss: "binah",
      scoreString: BINAH_LUNATIC_SCORE,
    });
  });

  it("restores the saved inputs of both modes, reading an old boss uid as the current one", async () => {
    localStorage.setItem(
      TIME_TO_SCORE_KEY,
      JSON.stringify({ boss: "binah", difficulty: "lunatic", timeString: "01:39.000" }),
    );
    localStorage.setItem(SCORE_TO_TIME_KEY, JSON.stringify({ boss: "kaiten-fx-mk0", scoreString: "1" }));
    await renderPage();

    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();
    expect(screen.getByLabelText("대상 보스").textContent).toBe("비나");
    expect(fieldValue("난이도")).toBe("lunatic");
    expect(fieldValue("소요 시간")).toBe("01:39.000");

    fireEvent.click(screen.getByRole("button", { name: "점수 → 시간" }));
    expect(await screen.findByLabelText("대상 보스").then((button) => button.textContent)).toBe("카이텐");
    expect(fieldValue("점수")).toBe("1");
  });

  it("does not overwrite the saved inputs before they are restored", async () => {
    const saved = JSON.stringify({ boss: "binah", difficulty: "hard", timeString: "02:00.000" });
    localStorage.setItem(TIME_TO_SCORE_KEY, saved);
    await renderPage();
    expect(await screen.findByDisplayValue("02:00.000")).toBeTruthy();
    expect(localStorage.getItem(TIME_TO_SCORE_KEY)).toBe(saved);
  });

  it("shows the error line of a time out of range, and no result", async () => {
    await renderPage();
    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("난이도"), { target: { value: "lunatic" } });
    fireEvent.change(screen.getByLabelText("소요 시간"), { target: { value: "61:00" } });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("소요 시간은 0 ~ 60분 사이여야 해요");
    expect(screen.queryByText("계산된 점수")).toBeNull();
    expect(trackGoogleAnalyticsEventOncePerPage).not.toHaveBeenCalled();
  });

  it("shows the error line of a score no clear gives", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "점수 → 시간" }));
    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("점수"), { target: { value: "1" } });

    expect((await screen.findByRole("alert")).textContent).toBe("유효하지 않은 점수에요");
    expect(screen.queryByText("계산 결과")).toBeNull();
  });

  it("shows no result while an input does not parse", async () => {
    await renderPage();
    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("난이도"), { target: { value: "lunatic" } });
    fireEvent.change(screen.getByLabelText("소요 시간"), { target: { value: "01:39.000" } });
    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("소요 시간"), { target: { value: "abc" } });
    expect(screen.queryByText("계산된 점수")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears the result and the error line when the input is emptied", async () => {
    await renderPage();
    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("난이도"), { target: { value: "lunatic" } });
    const time = screen.getByLabelText("소요 시간");
    fireEvent.change(time, { target: { value: "01:39.000" } });
    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();
    fireEvent.change(time, { target: { value: "" } });
    expect(screen.queryByText("계산된 점수")).toBeNull();
    fireEvent.change(time, { target: { value: "61:00" } });
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.change(time, { target: { value: "" } });
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "점수 → 시간" }));
    chooseBoss("비나");
    const score = screen.getByLabelText("점수");
    fireEvent.change(score, { target: { value: BINAH_LUNATIC_SCORE } });
    expect(await screen.findByText("루나틱 / 01:39.000")).toBeTruthy();
    fireEvent.change(score, { target: { value: "" } });
    expect(screen.queryByText("계산 결과")).toBeNull();
    fireEvent.change(score, { target: { value: "1" } });
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.change(score, { target: { value: "abc" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps each mode's inputs when switching back and forth, and starts a mode with nothing saved empty", async () => {
    await renderPage();
    chooseBoss("비나");
    fireEvent.change(screen.getByLabelText("난이도"), { target: { value: "lunatic" } });
    fireEvent.change(screen.getByLabelText("소요 시간"), { target: { value: "01:39.000" } });
    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "점수 → 시간" }));
    expect(screen.queryByLabelText("소요 시간")).toBeNull();
    expect(screen.getByLabelText("대상 보스").textContent).toBe("보스 선택");
    expect(fieldValue("점수")).toBe("");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "시간 → 점수" }));
    });
    expect(await screen.findByText(BINAH_LUNATIC_SCORE)).toBeTruthy();
    expect(fieldValue("소요 시간")).toBe("01:39.000");
  });
});
