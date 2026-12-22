/** @jest-environment jsdom */
import { describe, expect, it, jest } from "@jest/globals";
import "../components/v2/layout/layout-test-polyfills";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { V2Page } from "~/components/v2/layout";
import {
  deriveEventLocationModel,
  type EventLocationModel,
  type EventLocationPlan,
} from "~/domain/event-shop/event-location";
import type { EventLocationApState } from "~/lib/event-shop/plan-context";
import { eventLocationLocale } from "~/locales/ko";
import { transformEventLocation } from "~/models/event-location-content";
import EventLocationScreen, { type EventLocationScreenState } from "~/routes/events.$uid._components/EventLocationScreen";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../domain/fixtures/event-location-862";

const data = (missions: unknown = eventLocationMissionsSource) =>
  transformEventLocation(
    eventLocationBaqlSource as never,
    missions as never,
    eventLocationStageTotalRewardsSource as never,
  );
function modelOf(missions?: unknown): EventLocationModel {
  const result = data(missions);
  if (result.status !== "available") throw new Error("the fixture must be available");
  const model = deriveEventLocationModel(result.config);
  if (!model) throw new Error("the fixture must have a model");
  return model;
}

const plan28: EventLocationPlan = { targetRuns: 28, doneRuns: 0, opartsUid: "110" };
const ready = (missions?: unknown): EventLocationScreenState => ({ status: "ready", model: modelOf(missions) });
const ap140: EventLocationApState = { status: "ready", ap: 140 };

function markup(state: EventLocationScreenState, plan = plan28, ap: EventLocationApState | null = ap140) {
  return renderToStaticMarkup(
          <MemoryRouter><V2Page width="wide">
        <EventLocationScreen state={state} plan={plan} onPlanChange={() => undefined} ap={ap} />
      </V2Page></MemoryRouter>
  );
}

function Interactive({ initial = plan28, ap = ap140 }: { initial?: EventLocationPlan; ap?: EventLocationApState }) {
  const [plan, setPlan] = useState(initial);
  return (
          <MemoryRouter><V2Page width="wide">
        <EventLocationScreen state={ready()} plan={plan} onPlanChange={setPlan} ap={ap} />
      </V2Page></MemoryRouter>
      );
}

const t = eventLocationLocale;

describe("EventLocationScreen", () => {
  it("shows a neutral notice and nothing else when there is no event location data", () => {
    const html = markup({ status: "unavailable" });
    expect(html).toContain(t.unavailable);
    expect(html).not.toContain(t.result.title);
  });

  it("shows a notice instead of the screen when the configuration misses a required value", () => {
    const html = markup({ status: "invalid" });
    expect(html).toContain(t.invalid);
    expect(html).not.toContain(t.result.title);
  });

  it("renders the four sections on the first render, before any script runs", () => {
    const html = markup(ready());
    for (const title of [t.guide.title, t.plan.title, t.result.title, t.total.title]) expect(html).toContain(title);
    expect(html).toContain(t.guide.repeatNote);
    expect(html).toContain(t.guide.visitorNote(5));
    expect(html).toContain("0.2~1%");
  });

  it("writes the numbers of the 28-run plan: 14,000 event points and 140 AP", () => {
    const html = markup(ready());
    expect(html).toContain("14,000");
    expect(html).toContain("140");
    expect(html).toContain(t.result.bars(28, 8));
    expect(html).toContain(t.total.progress(14000, 15000));
  });

  it("gives a screen reader the runs of each rank and the ranks that open a memory", () => {
    render(<Interactive initial={{ targetRuns: 28, doneRuns: 4, opartsUid: "110" }} />);
    const name = screen.getByRole("img", { name: /랭크 8 도달/ }).getAttribute("aria-label") ?? "";
    expect(name).toContain(t.result.barTitle(3, 3, 1, 2));
    expect(name).toContain(`${t.result.barTitle(2, 2, 2, 0)}, ${t.result.memoryMark}`);
    expect(name.split(t.result.memoryMark)).toHaveLength(5);
  });

  it("names only the memories the plan reaches as open", () => {
    render(<Interactive initial={{ targetRuns: 1, doneRuns: 0, opartsUid: "110" }} />);
    const name = screen.getByRole("img", { name: /랭크 2 도달/ }).getAttribute("aria-label") ?? "";
    expect(name.split(t.result.memoryMark)).toHaveLength(2);
    expect(name).toContain(`${t.result.barTitle(2, 2, 0, 0)}, ${t.result.memoryMark}`);
  });

  it("says why there is no AP instead of showing 0", () => {
    for (const [ap, text] of [
      [{ status: "pending" }, t.result.apPending],
      [{ status: "failed" }, t.result.apFailed],
      [{ status: "unobtainable" }, t.result.apUnobtainable],
      [{ status: "manual" }, t.result.apManual],
    ] as const) {
      expect(markup(ready(), plan28, ap)).toContain(text);
    }
  });

  it("names the missing mission information and leaves the mission row out", () => {
    const html = markup(ready([]));
    expect(html).toContain(t.result.noMission);
    expect(html).not.toContain(t.result.missions);
    expect(markup(ready())).not.toContain(t.result.noMission);
  });

  it("says there are no rewards for an empty plan", () => {
    const html = markup(ready(), { targetRuns: 0, doneRuns: 0, opartsUid: null });
    expect(html).toContain(t.result.none);
  });

  it("shows the main rewards first and all 45 on demand, with the state in the button", () => {
    render(<Interactive />);
    const list = () => screen.getAllByRole("list").at(-1) as HTMLElement;
    expect(within(list()).getAllByRole("listitem")).toHaveLength(10);
    const toggle = screen.getByRole("button", { name: t.total.showAll(45) });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(within(list()).getAllByRole("listitem")).toHaveLength(45);
    expect(screen.getByRole("button", { name: t.total.collapse }).getAttribute("aria-expanded")).toBe("true");
  });

  describe("the plan controls", () => {
    it("changes the target with the shortcuts, which press when they match", () => {
      render(<Interactive initial={{ targetRuns: 0, doneRuns: 0, opartsUid: null }} />);
      const target = screen.getByRole("spinbutton", { name: t.plan.targetRuns }) as HTMLInputElement;
      expect(target.value).toBe("0");
      fireEvent.click(screen.getByRole("button", { name: t.plan.rankShortcut(6) }));
      expect(target.value).toBe("15");
      expect(screen.getByRole("button", { name: t.plan.rankShortcut(6) }).getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByRole("button", { name: t.plan.rankShortcut(7) }).getAttribute("aria-pressed")).toBe("false");
      fireEvent.click(screen.getByRole("button", { name: t.plan.allRewards }));
      expect(target.value).toBe("30");
    });

    it("takes a target of any size, with no upper limit", () => {
      render(<Interactive />);
      const target = screen.getByRole("spinbutton", { name: t.plan.targetRuns }) as HTMLInputElement;
      expect(target.getAttribute("max")).toBeNull();
      fireEvent.change(target, { target: { value: "10000000" } });
      fireEvent.blur(target);
      expect(target.value.replaceAll(",", "")).toBe("10000000");
      expect(screen.getByText(t.total.progress(5_000_000_000, 15000))).toBeTruthy();
    });

    it("lets the runs done pass the target and counts only the runs of the plan as done", () => {
      render(<Interactive initial={{ targetRuns: 10, doneRuns: 0, opartsUid: "110" }} />);
      const done = screen.getByRole("spinbutton", { name: t.plan.doneRuns }) as HTMLInputElement;
      expect(done.getAttribute("max")).toBeNull();
      fireEvent.change(done, { target: { value: "12" } });
      fireEvent.blur(done);
      expect(done.value).toBe("12");
    });

    it("chooses the oparts to collect from the two the data names", () => {
      render(<Interactive />);
      const group = screen.getByRole("group", { name: t.plan.oparts });
      const options = within(group).getAllByRole("radio") as HTMLInputElement[];
      expect(options).toHaveLength(2);
      expect(options[0].checked).toBe(true);
      fireEvent.click(options[1]);
      expect((within(group).getAllByRole("radio") as HTMLInputElement[])[1].checked).toBe(true);
    });

    it("sends the edited plan to the owner of the state", () => {
      const onPlanChange = jest.fn();
      render(
                  <MemoryRouter><V2Page width="wide">
            <EventLocationScreen state={ready()} plan={plan28} onPlanChange={onPlanChange} ap={ap140} />
          </V2Page></MemoryRouter>
      );
      fireEvent.click(screen.getByRole("button", { name: t.plan.rankShortcut(5) }));
      expect(onPlanChange).toHaveBeenCalledWith({ ...plan28, targetRuns: 10 });
    });
  });
});
