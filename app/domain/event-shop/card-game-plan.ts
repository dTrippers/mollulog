import {
  type CardGameFloor,
  type CardGamePlan,
  cardGameTotalProgress,
  clampCardGameProgress,
  firstFullClearIndex,
} from "./card-game";

// Edits of the play plan, kept pure so the sheet's controls and their rules are testable.

export function defaultCardGamePlan(): CardGamePlan {
  return { games: [{ progress: 0, done: false }], sweeps: 0, sweepsDone: 0 };
}

export function hasFullClear(floors: readonly CardGameFloor[], plan: CardGamePlan): boolean {
  return firstFullClearIndex(plan.games, cardGameTotalProgress(floors)) >= 0;
}

export function setGameProgress(
  floors: readonly CardGameFloor[],
  plan: CardGamePlan,
  index: number,
  progress: number,
): CardGamePlan {
  const games = plan.games.map((game, at) =>
    at === index ? { ...game, progress: clampCardGameProgress(floors, progress) } : game,
  );
  // Sweeps stay in the plan while no game is a full clear; they only apply once one is.
  return { ...plan, games };
}

// Choosing the filled last cell again steps one back, so a progress can be lowered by pressing the cell it ends on.
export function pressGameProgressCell(
  floors: readonly CardGameFloor[],
  plan: CardGamePlan,
  index: number,
  cell: number,
): CardGamePlan {
  const current = plan.games[index]?.progress ?? 0;
  return setGameProgress(floors, plan, index, current === cell ? cell - 1 : cell);
}

export function toggleGameDone(plan: CardGamePlan, index: number): CardGamePlan {
  return { ...plan, games: plan.games.map((game, at) => (at === index ? { ...game, done: !game.done } : game)) };
}

// A new game starts from the previous game's progress, but never from a full clear: that would be a second full clear.
export function addGame(floors: readonly CardGameFloor[], plan: CardGamePlan): CardGamePlan {
  const total = cardGameTotalProgress(floors);
  const last = plan.games[plan.games.length - 1];
  const progress = Math.min(last?.progress ?? 0, total - 1);
  return { ...plan, games: [...plan.games, { progress, done: false }] };
}

export function removeGame(plan: CardGamePlan, index: number): CardGamePlan {
  if (plan.games.length <= 1) return plan;
  return { ...plan, games: plan.games.filter((_, at) => at !== index) };
}

// The sweeps done stay as entered while the sweep count is edited: typing 19 → 1 → 17 passes through 1 sweep, and must not
// forget the 10 already done. Where the count is read or saved, `sweepsDoneOf` and `clampSweepsDone` cap it by the sweeps.
export function setSweeps(plan: CardGamePlan, sweeps: number): CardGamePlan {
  const next = Math.max(0, Math.floor(Number.isFinite(sweeps) ? sweeps : 0));
  return { ...plan, sweeps: next };
}

export function sweepsDoneOf(plan: CardGamePlan): number {
  return Math.min(plan.sweepsDone, plan.sweeps);
}

// The plan as it is saved: no more sweeps done than planned.
export function clampSweepsDone(plan: CardGamePlan): CardGamePlan {
  return plan.sweepsDone > plan.sweeps ? { ...plan, sweepsDone: plan.sweeps } : plan;
}

export function setSweepsDone(plan: CardGamePlan, sweepsDone: number): CardGamePlan {
  const next = Math.max(0, Math.min(plan.sweeps, Math.floor(Number.isFinite(sweepsDone) ? sweepsDone : 0)));
  return { ...plan, sweepsDone: next };
}
