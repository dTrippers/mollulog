import { describe, expect, it } from "@jest/globals";
import { cardGameFixtureView } from "~/domain/event-shop/card-game-fixture";
import {
  addGame,
  clampSweepsDone,
  defaultCardGamePlan,
  hasFullClear,
  pressGameProgressCell,
  removeGame,
  setGameProgress,
  setSweeps,
  setSweepsDone,
  sweepsDoneOf,
  toggleGameDone,
} from "~/domain/event-shop/card-game-plan";

const { floors } = cardGameFixtureView().config;

describe("card game plan edits", () => {
  it("clamps a game's progress to 0..21 and steps back when the last filled cell is pressed again", () => {
    const plan = defaultCardGamePlan();
    expect(setGameProgress(floors, plan, 0, 40).games[0].progress).toBe(21);
    expect(setGameProgress(floors, plan, 0, -3).games[0].progress).toBe(0);
    const at5 = pressGameProgressCell(floors, plan, 0, 5);
    expect(at5.games[0].progress).toBe(5);
    expect(pressGameProgressCell(floors, at5, 0, 5).games[0].progress).toBe(4);
  });

  it("adds a game from the previous progress but never from a full clear, and keeps at least one game", () => {
    const plan = setGameProgress(floors, defaultCardGamePlan(), 0, 21);
    expect(addGame(floors, plan).games.map(({ progress }) => progress)).toEqual([21, 20]);
    expect(removeGame(defaultCardGamePlan(), 0).games).toHaveLength(1);
    expect(removeGame(addGame(floors, plan), 0).games).toHaveLength(1);
  });

  it("keeps the done sweeps within the sweeps", () => {
    const plan = setSweepsDone(setSweeps(defaultCardGamePlan(), 7), 5);
    expect(plan).toMatchObject({ sweeps: 7, sweepsDone: 5 });
    expect(sweepsDoneOf(setSweeps(plan, 3))).toBe(3);
    expect(clampSweepsDone(setSweeps(plan, 3))).toMatchObject({ sweeps: 3, sweepsDone: 3 });
    expect(setSweepsDone(plan, 99).sweepsDone).toBe(7);
    expect(setSweeps(plan, Number.NaN).sweeps).toBe(0);
  });

  it("keeps the sweeps done while the sweep count passes through a smaller number", () => {
    // 19 sweeps with 10 done, then the last digit is deleted (1) and 7 is typed (17).
    const start = setSweepsDone(setSweeps(defaultCardGamePlan(), 19), 10);
    const passing = setSweeps(start, 1);
    expect(sweepsDoneOf(passing)).toBe(1);
    expect(clampSweepsDone(passing)).toMatchObject({ sweeps: 1, sweepsDone: 1 });
    const end = setSweeps(passing, 17);
    expect(end).toMatchObject({ sweeps: 17, sweepsDone: 10 });
    expect(sweepsDoneOf(end)).toBe(10);
    expect(clampSweepsDone(end)).toBe(end);
    // The sweeps done never go above the sweeps once the plan is saved.
    expect(clampSweepsDone(setSweeps(start, 0))).toMatchObject({ sweeps: 0, sweepsDone: 0 });
  });

  it("marks a game settled and knows when a game is a full clear", () => {
    const plan = toggleGameDone(defaultCardGamePlan(), 0);
    expect(plan.games[0].done).toBe(true);
    expect(hasFullClear(floors, plan)).toBe(false);
    expect(hasFullClear(floors, setGameProgress(floors, plan, 0, 21))).toBe(true);
  });
});
