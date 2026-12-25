import { describe, expect, it } from "@jest/globals";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RelationshipResultBlock } from "~/components/v2/features/relationship/RelationshipResultBlock";
import { getRelationshipRequiredGifts, getRelationshipShortfallSummary } from "~/domain/relationship-gifts";

function renderResult(overrides: Partial<Parameters<typeof RelationshipResultBlock>[0]> = {}) {
  // Rank 34 to 50 with 10 gifts of 240 EXP and 5 of 180 EXP.
  const result = getRelationshipShortfallSummary({
    currentLevel: 34,
    currentExp: null,
    targetLevel: 50,
    giftExp: 10 * 240 + 5 * 180,
  });
  return renderToStaticMarkup(
    createElement(RelationshipResultBlock, {
      state: "ready",
      result,
      targetLevel: 50,
      requiredGifts: getRelationshipRequiredGifts(result?.remainingExp ?? 0),
      holdMessage: "현재 랭크와 목표 랭크를 입력하면 계산할 수 있어요.",
      onRetry: () => undefined,
      ...overrides,
    }),
  );
}

function cellTexts(markup: string): string[] {
  return [...markup.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((match) => match[1]?.replace(/<[^>]*>/g, "") ?? "");
}

describe("RelationshipResultBlock", () => {
  it("shows the reached rank, the next rank and the EXP still missing from the same result", () => {
    const markup = renderResult();

    expect(markup).toContain("도달 랭크");
    expect(markup.replace(/<[^>]*>/g, "")).toContain("다음 랭크까지 325 EXP");
    expect(markup).toContain("목표 50랭크까지");
    expect(markup).toContain("16,845");
    expect(markup).toContain("EXP 남음");
  });

  it("fills the eight fixed cells from the EXP still missing after the entered gifts", () => {
    const texts = cellTexts(renderResult());

    expect(texts).toHaveLength(8);
    expect(texts.map((text) => text.replace(/^.*?(\d[\d,]*[개번])$/, "$1"))).toEqual([
      "422개",
      "281개",
      "211개",
      "141개",
      "94개",
      "71개",
      "1,123번",
      "674번",
    ]);
    expect(texts[6]).toContain("카페");
    expect(texts[7]).toContain("스케줄");
  });

  it("names the reaction level of a gift cell for assistive technology", () => {
    expect(renderResult()).toContain("선호 2단계");
  });

  it("draws the progress of the gifts in the relationship color", () => {
    const markup = renderResult();

    expect(markup).toMatch(/<progress value="3300" max="20145" aria-label="선물로 채운 EXP"/);
    expect(markup).toContain("bg-v2-relationship");
  });

  it("shows a reached target with the exceeding EXP and zero in every cell", () => {
    const result = getRelationshipShortfallSummary({
      currentLevel: 49,
      currentExp: null,
      targetLevel: 50,
      giftExp: 2_000,
    });
    const markup = renderResult({ result, requiredGifts: getRelationshipRequiredGifts(0) });

    expect(markup).toContain("도달 완료");
    expect(markup).toContain("260 EXP 초과");
    expect(markup).not.toContain("EXP 남음");
    expect(cellTexts(markup).map((text) => text.replace(/^.*?(\d[\d,]*[개번])$/, "$1"))).toEqual([
      "0개",
      "0개",
      "0개",
      "0개",
      "0개",
      "0개",
      "0번",
      "0번",
    ]);
  });

  it("labels the highest rank without inventing a next-rank amount", () => {
    const result = getRelationshipShortfallSummary({
      currentLevel: 100,
      currentExp: null,
      targetLevel: 100,
      giftExp: 0,
    });
    const markup = renderResult({ result, targetLevel: 100, requiredGifts: getRelationshipRequiredGifts(0) });

    expect(markup).toContain("최고 랭크");
    expect(markup).not.toContain("다음 랭크까지");
  });

  it("holds the calculation with the missing input named and never shows a zero count", () => {
    const markup = renderResult({
      result: null,
      holdMessage: "현재 랭크를 입력하면 계산할 수 있어요.",
      requiredGifts: getRelationshipRequiredGifts(0),
    });

    expect(markup).toContain("현재 랭크를 입력하면 계산할 수 있어요.");
    expect(markup).toContain('aria-label="계산 보류"');
    expect(markup).not.toContain("도달 랭크");
    expect(cellTexts(markup).every((text) => text.endsWith("-"))).toBe(true);
    expect(markup).not.toMatch(/>0[개번]</);
  });

  it("distinguishes the loading state from a recoverable failure", () => {
    const loading = renderResult({ state: "loading", result: null });
    const failure = renderResult({ state: "error", result: null });

    expect(loading).toContain("계산 결과 불러오는 중");
    expect(failure).toContain("선물 정보를 불러오지 못해 계산할 수 없어요.");
    expect(failure).toContain("다시 시도");
    expect(failure).not.toContain("필요 선물");
  });
});
