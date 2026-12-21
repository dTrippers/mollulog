import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { V2Page } from "~/components/v2/layout";
import CardGameScreen, { type CardGameScreenState } from "~/routes/events.$uid._components/CardGameScreen";
import { evaluateCardGamePlan } from "~/domain/event-shop/card-game";
import { CARD_GAME_FIXTURE_PLANS, cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import { cardGameLocale } from "~/locales/ko";

function render(state: CardGameScreenState, shopUnsettled?: "pending" | "failed", plan = CARD_GAME_FIXTURE_PLANS.A) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <V2Page width="wide">
        <CardGameScreen
          state={state}
          plan={plan}
          onPlanChange={() => undefined}
          shopLink="/events/natsuzora-no-yakusoku-rerun/shop"
          shopUnsettled={shopUnsettled}
        />
      </V2Page>
    </MemoryRouter>,
  );
}

function shortOf(held: number) {
  const view = cardGameFixtureView({ held });
  const short = evaluateCardGamePlan(view, CARD_GAME_FIXTURE_PLANS.A).shopShort;
  if (short == null) throw new Error("the fixture has a shop comparison");
  return short;
}

describe("CardGameScreen", () => {
  it("shows a neutral notice and nothing else when there is no card game data", () => {
    const html = render({ status: "unavailable" });
    expect(html).toContain(cardGameLocale.unavailable);
    expect(html).not.toContain(cardGameLocale.result.title);
  });

  it("shows a notice instead of the screen when the configuration misses a required value", () => {
    const html = render({ status: "invalid" });
    expect(html).toContain(cardGameLocale.invalid);
    expect(html).not.toContain(cardGameLocale.result.title);
  });

  it("renders the five sections on the first render, before any script runs", () => {
    const html = render({ status: "ready", view: cardGameFixtureView({ held: 0 }) });
    expect(html).toContain(cardGameLocale.guide.title);
    expect(html).toContain(cardGameLocale.plan.title);
    expect(html).toContain(cardGameLocale.result.title);
    expect(html).toContain(cardGameLocale.stages.title);
    expect(html).toContain(cardGameLocale.perks.title);
    expect(html).toContain("<table");
    expect(html).toContain(cardGameLocale.result.short(shortOf(0)));
  });

  it("says enough when the held currency covers the requirement, never 0 short", () => {
    const html = render({ status: "ready", view: cardGameFixtureView({ held: 1000 }) });
    expect(html).toContain(cardGameLocale.result.enough);
    expect(html).not.toContain(cardGameLocale.result.short(0));
  });

  it("does not show a shortfall, 0 or enough while the shop calculation is pending or failed", () => {
    const view = cardGameFixtureView({ held: 0 });
    const pending = render({ status: "ready", view }, "pending");
    expect(pending).toContain(cardGameLocale.result.shopPending);
    expect(pending).not.toContain(cardGameLocale.result.short(shortOf(0)));
    expect(pending).not.toContain(cardGameLocale.result.enough);
    const failed = render({ status: "ready", view }, "failed");
    expect(failed).toContain(cardGameLocale.result.shopFailed);
    expect(failed).not.toContain(cardGameLocale.result.short(shortOf(0)));
  });

  it("shows no goal, not enough, when the shop calculator needs none of the shop currency", () => {
    const view = cardGameFixtureView({ held: 0 });
    const noGoal = render({ status: "ready", view: { ...view, shop: view.shop && { ...view.shop, required: 0 } } });
    expect(noGoal).toContain(cardGameLocale.result.shopNoGoal);
    expect(noGoal).not.toContain(cardGameLocale.result.enough);
    expect(noGoal).not.toContain(cardGameLocale.result.short(0));
    const held = render({ status: "ready", view: { ...view, shop: view.shop && { ...view.shop, required: 0, held: 50 } } });
    expect(held).toContain(cardGameLocale.result.shopNoGoal);
    expect(held).not.toContain(cardGameLocale.result.enough);
  });

  it("states the perk activation missions with the credit as its game image", () => {
    const html = render({ status: "ready", view: cardGameFixtureView({ held: 0 }) });
    expect(html).toContain(cardGameLocale.perks.mission);
    expect(html).toMatch(/1~22회[^]*?<img[^>]*alt="크레딧"[^]*?200만~600만/);
  });

  it("names every counted reward image with its exact amount, as a button the keyboard reaches", () => {
    const view = cardGameFixtureView({ held: 0 });
    const html = render({ status: "ready", view });
    const { rewards } = evaluateCardGamePlan(view, CARD_GAME_FIXTURE_PLANS.A);
    const credit = rewards.find(({ resource }) => resource.resourceName === "크레딧");
    // Example A pays 23.4M credits, which the chip shows abbreviated.
    expect(credit?.quantity).toBe(23_400_000);
    for (const { resource, quantity } of rewards) {
      const label = `${resource.resourceName} ${quantity.toLocaleString("ko-KR")}`;
      expect(html).toContain(`<button type="button" aria-label="${label}"`);
    }
    expect(html).toContain('<button type="button" aria-label="크레딧 23,400,000"');
  });

  it("reads the sweeps done after the sweep count, and caps them by the sweeps", () => {
    const text = (html: string) => html.replace(/<[^>]+>/g, "");
    const view = cardGameFixtureView({ held: 0 });
    const done = text(render({ status: "ready", view }, undefined, { ...CARD_GAME_FIXTURE_PLANS.A, sweepsDone: 3 }));
    expect(done).toContain("7회 · 소탕 완료 3회");
    // A done count above the sweeps, as while the sweep count is being retyped, reads as the sweeps.
    const over = text(render({ status: "ready", view }, undefined, { ...CARD_GAME_FIXTURE_PLANS.A, sweeps: 2, sweepsDone: 9 }));
    expect(over).toContain("2회 · 소탕 완료 2회");
    expect(text(render({ status: "ready", view }))).not.toContain("소탕 완료");
  });

  it("names the perk currency the game itself uses in the how-to-play sentence", () => {
    const view = cardGameFixtureView({ held: 0 });
    const name = view.config.perkCostResource?.resourceName;
    if (!name) throw new Error("the fixture has a perk currency");
    expect(render({ status: "ready", view })).toContain(`이고 전부 여는 데 ${name} `);
    expect(render({ status: "ready", view })).not.toContain("전부 여는 데 팸플릿 ");
  });

  it("hides the shop currency when there is no shop comparison", () => {
    const view = cardGameFixtureView({ held: 0 });
    const html = render({ status: "ready", view: { ...view, shop: null } });
    expect(html).not.toContain(cardGameLocale.result.enough);
    expect(html).not.toContain(cardGameLocale.result.short(shortOf(0)));
  });

  it("marks missing missions instead of inventing goals", () => {
    const html = render({ status: "ready", view: cardGameFixtureView({ withMissions: false }) });
    expect(html).toContain(cardGameLocale.result.noMission);
  });
});
