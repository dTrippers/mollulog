import { describe, expect, it } from "@jest/globals";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { PyroxeneCalculationMethodContent } from "~/components/features/futures";
import {
  PYROXENE_PICKUP_CHANCE_OPTIONS,
  RECRUITMENT_PERK_TEN_PULL_THRESHOLDS,
  type PyroxeneCalculationAssumptions as CalculationAssumptions,
} from "~/domain/pyroxene-assumptions";

function sampleAssumptions(overrides: Partial<CalculationAssumptions> = {}): CalculationAssumptions {
  return {
    recruitmentRule: { kind: "mixed", firstReworkEventName: "개편 이벤트" },
    pickupChance: "average_pity",
    showsRange: true,
    recruitmentPerks: true,
    freeRecruitment: true,
    ...overrides,
  };
}

function renderMethodContent(overrides: Partial<ComponentProps<typeof PyroxeneCalculationMethodContent>> = {}) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <PyroxeneCalculationMethodContent assumptions={sampleAssumptions()} showRange {...overrides} />
    </MemoryRouter>,
  );
}

describe("PyroxeneCalculationMethodContent", () => {
  it("renders the method sections without the range and links to the pyroxene planner", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PyroxeneCalculationMethodContent
          assumptions={sampleAssumptions()}
          showRange={false}
          changePickupChanceTo="/utils/pyroxene"
        />
      </MemoryRouter>,
    );

    expect(html).toContain("모집 규칙");
    expect(html).toContain("★3 학생 모집 목표");
    expect(html).toContain("모집 특전과 무료 모집");
    expect(html).not.toContain("예상 범위");
    expect(html).toContain('href="/utils/pyroxene"');
    expect(html).toContain("청휘석 플래너에서 변경");
  });

  it("shows all sections, a quiet rule label in the heading, the mixed explanation, and the selected mode", () => {
    const html = renderMethodContent();
    const ruleSection = html.match(/<section class="space-y-1">.*?<\/section>/s)?.[0] ?? "";
    const normalizedHtml = html.replace(/\s+/g, " ");

    expect(html).toContain("모집 규칙");
    expect(ruleSection).toMatch(/<h3 class="font-semibold">모집 규칙<\/h3><span class="[^"]*text-xs[^"]*text-primary[^"]*">모집 개편 반영<\/span>/);
    expect(ruleSection).not.toContain("<svg");
    expect(html).toContain("개편 이벤트부터 개편 후 규칙으로 계산해요.");
    expect(html).toContain("개편 전 규칙에서는 200회마다 픽업 학생과 교환할 수 있다고 보고 계산해요.");
    expect(html).toContain("개편 후 규칙에서는 픽업 학생이 나오기 전까지 100회째 모집에서 50% 확률로, 200회째 모집에서 반드시 픽업 학생을 얻어요.");
    expect(html).toContain("★3 학생 모집 목표");
    // The deprecated average basis is not offered to someone not using it.
    expect(html).not.toContain("평균 (천장 미반영)");
    expect(html).toContain("천장에서 픽업을 확정한다고 보고 평균 횟수를 계산해요.");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("사용 중");
    expect(html).toContain("이벤트에 예상 모집 횟수를 직접 입력했다면 그 횟수로 계산해요.");
    expect(html).toContain("예상 범위");
    expect(html).toContain("실제 결과가 이 범위를 벗어날 확률은 약 20%예요.");
    expect(html).toContain("모집 특전과 무료 모집");
    expect(normalizedHtml).toContain(
      `누적 ${RECRUITMENT_PERK_TEN_PULL_THRESHOLDS.join(", ")}회째에 받는 10회 모집권을 바로 쓴다고 보고 계산해요.`,
    );
    expect(html).toContain("무료 모집이 있는 이벤트는 무료 모집 횟수만큼 청휘석을 덜 쓰는 것으로 계산해요.");
    expect(html).not.toContain("차지");
  });

  it("uses the ceiling-only range explanation and omits range when disabled", () => {
    const ceilingHtml = renderMethodContent({
      assumptions: sampleAssumptions({ pickupChance: "ceil", showsRange: false }),
    });
    expect(ceilingHtml).toContain("천장 모드는 천장까지 모집하는 경우만 계산하므로 범위를 표시하지 않아요.");

    const hiddenRangeHtml = renderMethodContent({ showRange: false });
    expect(hiddenRangeHtml).not.toContain("예상 범위");
  });

  it("omits the inline rule label for no eligible pickup event", () => {
    const html = renderMethodContent({ assumptions: sampleAssumptions({ recruitmentRule: { kind: "none" } }) });
    const ruleSection = html.match(/<section class="space-y-1">.*?<\/section>/s)?.[0] ?? "";

    expect(ruleSection).toContain("계산할 픽업 모집이 아직 없어요.");
    expect(ruleSection).not.toContain("text-primary");
    expect(ruleSection).not.toContain("<svg");
  });

  it("links to the pyroxene planner for integrated-planner settings and supports all goal labels", () => {
    const html = renderMethodContent({ changePickupChanceTo: "/utils/pyroxene" });

    expect(html).toContain('href="/utils/pyroxene"');
    for (const { label, description } of PYROXENE_PICKUP_CHANCE_OPTIONS.filter(({ value }) => value !== "average")) {
      expect(html).toContain(label);
      expect(html).toContain(description);
    }
  });

  it("keeps listing the deprecated average basis for someone using it", () => {
    const html = renderMethodContent({ assumptions: sampleAssumptions({ pickupChance: "average" }) });

    expect(html).toContain("평균 (천장 미반영)");
    expect(html).toContain("픽업 확률대로 뽑았을 때의 평균 횟수로 계산해요.");
  });
});
