import { describe, expect, it } from "@jest/globals";
import { EMPTY_RECRUITMENT_STACKS } from "~/domain/pyroxene-recruitment-goal";
import { createRandomSource } from "~/domain/recruitment-sampling";
import {
  canRunUntilTargets,
  chooseExchange,
  createSimulationSession,
  getCompletionPulls,
  getObtainedPull,
  pullHundred,
  pullTen,
  resetSession,
  type SessionContext,
  type SimulationSession,
  setActivePickup,
  setStartStack,
  startAutoRun,
  stepAutoRun,
  stopAutoRun,
  toggleTarget,
} from "~/domain/recruitment-simulation-session";
import type { RecruitmentTypeEnum } from "~/graphql/graphql";
import { buildFixtureSnapshot } from "./recruitment-simulation-fixture";

const snapshot = buildFixtureSnapshot({
  pickups: [
    { uid: "a", initialTier: 3, recruitmentType: "limited" as RecruitmentTypeEnum },
    { uid: "b", initialTier: 3, recruitmentType: "limited" as RecruitmentTypeEnum },
    { uid: "c", initialTier: 3, recruitmentType: "fes" as RecruitmentTypeEnum },
  ],
});
const callCharge: SessionContext = { snapshot, ruleSet: "call_charge_v1" };
const legacy: SessionContext = { snapshot, ruleSet: "legacy_points" };

// A session with exactly `targets`: the one a new session picks by itself is taken out first.
function start(context = callCharge, targets: string[] = []): SimulationSession {
  let session = createSimulationSession(context, EMPTY_RECRUITMENT_STACKS);
  for (const uid of session.targets) session = toggleTarget(session, context, uid);
  for (const uid of targets) session = toggleTarget(session, context, uid);
  return session;
}

// A run to the end: the targets are certain to come within the pull ceiling, so the loop is bounded.
function runToEnd(session: SimulationSession, context: SessionContext, seed: number) {
  const random = createRandomSource(seed);
  let current = startAutoRun(session);
  for (let step = 0; step < 400 && current.status === "running"; step += 1) {
    current = stepAutoRun(current, context, random).session;
  }
  return current;
}

describe("recruitment simulation session", () => {
  it("starts with the first pickup as the target, nothing recruited, and that pickup to recruit", () => {
    const session = createSimulationSession(callCharge, EMPTY_RECRUITMENT_STACKS);

    expect(session.targets).toEqual(["a"]);
    expect(session.run).toMatchObject({ rows: [], total: 0, tier3: 0, stacks: EMPTY_RECRUITMENT_STACKS });
    expect(session.activeUid).toBe("a");
    expect(session.status).toBe("idle");
    expect(canRunUntilTargets(session)).toBe(true);
  });

  it("can be left without a target by taking the first one out, and then cannot run until a target", () => {
    const session = start();

    expect(session.targets).toEqual([]);
    expect(session.activeUid).toBe("a");
    expect(canRunUntilTargets(session)).toBe(false);
  });

  it("adds targets in the order they are picked and takes one out when it is picked again", () => {
    const context = callCharge;
    let session = toggleTarget(start(), context, "c");
    session = toggleTarget(session, context, "a");
    expect(session.targets).toEqual(["c", "a"]);
    expect(session.activeUid).toBe("c");

    session = toggleTarget(session, context, "c");
    expect(session.targets).toEqual(["a"]);
    expect(session.activeUid).toBe("a");
  });

  it("makes a ten-pull and a hundred-pull of ten results a row, counting the pulls and the three-stars", () => {
    const random = createRandomSource(1);
    const ten = pullTen(start(), callCharge, random);
    expect(ten.added).toHaveLength(1);
    expect(ten.session.run.total).toBe(10);
    expect(ten.session.run.rows[0]).toMatchObject({
      type: "pull",
      id: "pull-1",
      start: 1,
      pickupUid: "a",
      pickupChanged: true,
    });

    const hundred = pullHundred(ten.session, callCharge, random);
    expect(hundred.added).toHaveLength(10);
    expect(hundred.session.run.total).toBe(110);
    const rows = hundred.session.run.rows;
    expect(rows.map((row) => (row.type === "pull" ? row.start : null))).toEqual([
      1, 11, 21, 31, 41, 51, 61, 71, 81, 91, 101,
    ]);
    const tier3 = rows
      .flatMap((row) => (row.type === "pull" ? row.results : []))
      .filter((result) => result.rarity === 3);
    expect(hundred.session.run.tier3).toBe(tier3.length);
  });

  it("does not make a manual pull while an automatic recruitment runs", () => {
    const running = startAutoRun(start(callCharge, ["a"]));

    expect(pullTen(running, callCharge).added).toEqual([]);
    expect(pullHundred(running, callCharge).added).toEqual([]);
    expect(setActivePickup(running, "b")).toBe(running);
  });

  it("repeats until every target is obtained and then ends by itself, with the pull each target came at", () => {
    const session = runToEnd(start(callCharge, ["a", "c"]), callCharge, 7);

    expect(session.status).toBe("idle");
    const completion = getCompletionPulls(session.run, session.targets);
    expect(completion).not.toBeNull();
    expect(session.run.total).toBe(Math.ceil((completion ?? 0) / 10) * 10);
    expect(getObtainedPull(session.run, "a")).toBeGreaterThan(0);
    expect(getObtainedPull(session.run, "c")).toBeGreaterThan(0);
    expect(canRunUntilTargets(session)).toBe(false);
    // Recruited in the order the targets were picked: the first target is obtained before the second is recruited.
    expect(getObtainedPull(session.run, "a") ?? 0).toBeLessThanOrEqual(getObtainedPull(session.run, "c") ?? 0);
  });

  it("stops an automatic recruitment where it is, and a manual pull after the stop clears the stopped mark", () => {
    let session = startAutoRun(start(callCharge, ["a"]));
    session = stepAutoRun(session, callCharge, createRandomSource(3)).session;
    const stopped = stopAutoRun(session);

    expect(stopped.status).toBe("stopped");
    expect(stepAutoRun(stopped, callCharge).added).toEqual([]);
    expect(stopped.run.total).toBe(session.run.total);
    expect(pullTen(stopped, callCharge, createRandomSource(4)).session.status).toBe("idle");
  });

  it("does not start without a target, or when every target is already obtained", () => {
    expect(startAutoRun(start()).status).toBe("idle");

    const done = runToEnd(start(callCharge, ["a"]), callCharge, 5);
    expect(startAutoRun(done).status).toBe("idle");
  });

  it("ends a running recruitment when the last missing target is taken out", () => {
    const session = startAutoRun(start(callCharge, ["a"]));

    expect(toggleTarget(session, callCharge, "a").status).toBe("idle");
  });

  it("keeps the results, the stacks and the targets when the pickup changes", () => {
    const pulled = pullTen(start(callCharge, ["a", "b"]), callCharge, createRandomSource(9)).session;

    const changed = setActivePickup(pulled, "b");

    expect(changed.activeUid).toBe("b");
    expect(changed.run).toBe(pulled.run);
    expect(changed.targets).toEqual(["a", "b"]);
    const next = pullTen(changed, callCharge, createRandomSource(10)).session;
    expect(next.run.rows[1]).toMatchObject({ pickupUid: "b", pickupChanged: true });
  });

  it("keeps a stack of each kind apart, so a pickup of the other kind starts from its own stack", () => {
    let session = setStartStack(start(), "limited", 50);
    session = setStartStack(session, "regular", 20);
    const next = pullTen(session, callCharge, createRandomSource(2)).session;

    // `a` is a limited pickup: its stack moves (up by ten, or to 0 once a ★3 pickup came), the other one stays.
    expect(next.run.stacks.regular).toBe(20);
    expect(next.run.stacks.limited).not.toBe(50);
  });

  it("changes a start stack only before the first pull", () => {
    const fresh = setStartStack(start(), "regular", 80);
    expect(fresh.startStacks.regular).toBe(80);
    expect(fresh.run.stacks.regular).toBe(80);

    const pulled = pullTen(fresh, callCharge, createRandomSource(1)).session;
    expect(setStartStack(pulled, "regular", 5)).toBe(pulled);
  });

  it("goes back to the start stacks and the first pickup on a reset, and keeps the targets", () => {
    let session = setStartStack(start(callCharge, ["b"]), "limited", 30);
    session = pullHundred(session, callCharge, createRandomSource(6)).session;

    const reset = resetSession(session, callCharge);

    expect(reset.run).toMatchObject({ rows: [], total: 0, tier3: 0, stacks: { regular: 0, limited: 30 } });
    expect(reset.targets).toEqual(["b"]);
    expect(reset.activeUid).toBe("b");
    expect(reset.status).toBe("idle");
  });

  describe("under the legacy rules", () => {
    it("puts an exchange after every 200 pulls, which an automatic recruitment fills with the target it needs", () => {
      const session = runToEnd(start(legacy, ["a", "b"]), legacy, 11);

      expect(session.status).toBe("idle");
      const exchanges = session.run.rows.filter((row) => row.type === "exchange");
      expect(exchanges.map((row) => row.type === "exchange" && row.count)).toEqual(
        Array.from({ length: Math.floor(session.run.total / 200) }, (_, index) => (index + 1) * 200),
      );
      for (const row of exchanges) {
        if (row.type === "exchange" && row.selectedUid) expect(["a", "b"]).toContain(row.selectedUid);
      }
    });

    it("leaves the exchange of a manual recruitment to the user, who takes a pickup student with it", () => {
      let session = start(legacy);
      const random = createRandomSource(13);
      for (let count = 0; count < 2; count += 1) session = pullHundred(session, legacy, random).session;
      const exchange = session.run.rows.find((row) => row.type === "exchange");
      expect(exchange).toMatchObject({ type: "exchange", count: 200, selectedUid: null });

      const chosen = chooseExchange(session, legacy, exchange?.id ?? "", "b");
      expect(getObtainedPull(chosen.run, "b")).toBe(200);
      // A student who is not a pickup cannot be taken with the exchange.
      expect(chooseExchange(session, legacy, exchange?.id ?? "", "t3-0")).toBe(session);
    });

    it("uses an exchange the user left unused before an automatic recruitment makes another pull", () => {
      let session = start(legacy);
      const random = createRandomSource(13);
      for (let count = 0; count < 2; count += 1) session = pullHundred(session, legacy, random).session;
      const missing = ["a", "b", "c"].find((uid) => getObtainedPull(session.run, uid) === null) ?? "";
      expect(missing).not.toBe("");

      const step = stepAutoRun(startAutoRun(toggleTarget(session, legacy, missing)), legacy, random);
      expect(step.added).toEqual([]);
      expect(step.session.status).toBe("idle");
      expect(step.session.run.total).toBe(200);
      expect(getCompletionPulls(step.session.run, step.session.targets)).toBe(200);
    });
  });
});
