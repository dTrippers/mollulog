import {
  getPostgresPlannerStateDocument,
  type PlannerStateDatabase,
  type PlannerStateDatabaseOptions,
  PlannerStateRevisionConflictError,
  updatePostgresPlannerStateDocument,
} from "~/db/postgres/planner-states";
import { type ApPlannerState, normalizeApPlannerState } from "~/domain/ap-planner";
import type { EventShopState } from "~/domain/event-shop-state";
import { DEFAULT_GROWTH_SORT_ORDER, type GrowthSortOrder, isGrowthSortOrder } from "~/domain/growth-planner";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import type { EventLocationPlan } from "~/domain/event-shop/event-location";
import {
  type JankenPlannerEntry,
  normalizeCardGamePlan,
  normalizeEventLocationPlan,
  normalizeJankenPlannerProgress,
  PLANNER_STATE_REVISION_CONFLICT_MESSAGE,
  type PlannerStateDocumentV1,
} from "~/domain/planner-state";

export { PLANNER_STATE_REVISION_CONFLICT_MESSAGE };

export type PlannerState = PlannerStateDocumentV1;
export type PyroxenePlannerState = PlannerStateDocumentV1["pyroxene"];
export type EventShopPlannerStates = PlannerStateDocumentV1["eventShops"];
export type ApPlannerStoredState = ApPlannerState | null;

export class InvalidJankenPlannerEntryError extends Error {
  constructor() {
    super("Invalid planner entry.");
    this.name = "InvalidJankenPlannerEntryError";
  }
}

export class InvalidCardGamePlanError extends Error {
  constructor() {
    super("Invalid card game plan.");
    this.name = "InvalidCardGamePlanError";
  }
}

export class InvalidEventLocationPlanError extends Error {
  constructor() {
    super("Invalid event location plan.");
    this.name = "InvalidEventLocationPlanError";
  }
}

export function isPlannerStateRevisionConflictError(error: unknown): error is PlannerStateRevisionConflictError {
  return error instanceof Error && error.name === "PlannerStateRevisionConflictError";
}

export async function getPlannerState(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  options: PlannerStateDatabaseOptions = {},
): Promise<PlannerState> {
  return getPostgresPlannerStateDocument(env, userId, options);
}

export async function getPyroxenePlannerState(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  options: PlannerStateDatabaseOptions = {},
): Promise<PyroxenePlannerState> {
  return (await getPlannerState(env, userId, options)).pyroxene;
}

export async function getEventShopPlannerState(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  eventUid: string,
  options: PlannerStateDatabaseOptions = {},
): Promise<EventShopState | null> {
  const state = (await getPlannerState(env, userId, options)).eventShops[eventUid];
  return state ?? null;
}

export async function getEventShopPlannerStates(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  eventUids: readonly string[],
  options: PlannerStateDatabaseOptions = {},
): Promise<Record<string, EventShopState>> {
  if (eventUids.length === 0) return {};
  const states = (await getPlannerState(env, userId, options)).eventShops;
  return Object.fromEntries(
    [...new Set(eventUids)].flatMap((eventUid) => {
      const state = states[eventUid];
      return state ? [[eventUid, state]] : [];
    }),
  );
}

export async function updateApPlannerState<T>(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  update: (
    transaction: PlannerStateDatabase,
    current: ApPlannerStoredState,
  ) => Promise<{ state: ApPlannerStoredState; result: T }>,
  options: PlannerStateDatabaseOptions = {},
): Promise<T> {
  return updatePostgresPlannerStateDocument(
    env,
    userId,
    async (transaction, currentDocument) => {
      const { state, result } = await update(transaction, currentDocument.ap);
      const normalized = state === null ? null : normalizeApPlannerState(state);
      if (state !== null && normalized === null) throw new Error("AP 플래너 내용을 확인해주세요.");
      return { document: { ...currentDocument, ap: normalized }, result };
    },
    { ...options, retryable: true },
  );
}

/** The growth planner's sort choice, or the default order when the Sensei has not picked one. */
export async function getGrowthPlannerSortOrder(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  options: PlannerStateDatabaseOptions = {},
): Promise<{ sortOrder: GrowthSortOrder; stored: boolean }> {
  const growth = (await getPlannerState(env, userId, options)).growth;
  return growth
    ? { sortOrder: growth.sortOrder, stored: true }
    : { sortOrder: DEFAULT_GROWTH_SORT_ORDER, stored: false };
}

export async function saveGrowthPlannerSortOrder(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  sortOrder: GrowthSortOrder,
  options: PlannerStateDatabaseOptions = {},
): Promise<GrowthSortOrder> {
  if (!isGrowthSortOrder(sortOrder)) throw new Error("Invalid growth planner sort order.");
  return updatePostgresPlannerStateDocument(
    env,
    userId,
    async (_transaction, currentDocument) => ({
      document: { ...currentDocument, growth: { sortOrder } },
      result: sortOrder,
    }),
    { ...options, retryable: true },
  );
}

/**
 * Saves a janken entry when the stored one is one the sending page knows: its base, the entry itself, or `unconfirmed`,
 * the entry it sent last and saw no answer for. The last lets a save made while leaving pass the one still running, in
 * either order: whichever arrives second finds a base it does not know once the newer entry is stored.
 */
export async function saveJankenPlannerEntry(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  shopStateUid: string,
  submitted: JankenPlannerEntry,
  base: JankenPlannerEntry | null,
  options: PlannerStateDatabaseOptions & { unconfirmed?: JankenPlannerEntry } = {},
): Promise<JankenPlannerEntry> {
  const { unconfirmed, ...databaseOptions } = options;
  const normalizedSubmitted = normalizeJankenPlannerProgress({ [shopStateUid]: submitted })?.[shopStateUid];
  if (!normalizedSubmitted) throw new InvalidJankenPlannerEntryError();
  const normalizedBase =
    base === null ? null : (normalizeJankenPlannerProgress({ [shopStateUid]: base })?.[shopStateUid] ?? null);
  if (base !== null && normalizedBase === null) throw new InvalidJankenPlannerEntryError();
  const normalizedUnconfirmed =
    unconfirmed && normalizeJankenPlannerProgress({ [shopStateUid]: unconfirmed })?.[shopStateUid];
  if (unconfirmed && !normalizedUnconfirmed) throw new InvalidJankenPlannerEntryError();
  return updatePostgresPlannerStateDocument(
    env,
    userId,
    async (_tx, document) => {
      const latest = document.jankenProgress[shopStateUid] ?? null;
      const equal = (left: JankenPlannerEntry | null, right: JankenPlannerEntry | null) =>
        JSON.stringify(left) === JSON.stringify(right);
      const known = [normalizedBase, normalizedSubmitted, ...(normalizedUnconfirmed ? [normalizedUnconfirmed] : [])];
      if (!known.some((entry) => equal(latest, entry))) throw new PlannerStateRevisionConflictError();
      return {
        document: { ...document, jankenProgress: { ...document.jankenProgress, [shopStateUid]: normalizedSubmitted } },
        result: normalizedSubmitted,
      };
    },
    { ...databaseOptions, retryable: true },
  );
}

// Thrown inside the save's transaction to leave without writing; it carries the plan that is stored.
class StaleCardGamePlanSignal extends Error {
  constructor(readonly stored: CardGamePlan) {
    super("The stored card game plan is newer.");
  }
}

/**
 * Saves the card game plan of one shop state when its `editedAt` is newer than the stored plan's; otherwise it writes
 * nothing and returns the stored plan. A request that arrives late (a save in flight when the page left, then the save the
 * page sent on leaving) can then not overwrite the newer edit. A stored plan without a stamp is the oldest. The comparison
 * and the write run in the same transaction, which holds the user's planner state lock.
 */
export async function saveCardGamePlan(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  shopStateUid: string,
  submitted: CardGamePlan,
  options: PlannerStateDatabaseOptions = {},
): Promise<CardGamePlan> {
  const plan = normalizeCardGamePlan(submitted);
  if (!plan || plan.editedAt === undefined) throw new InvalidCardGamePlanError();
  const { editedAt } = plan;
  try {
    return await updatePostgresPlannerStateDocument(
      env,
      userId,
      async (_tx, document) => {
        const stored = document.cardGameProgress?.[shopStateUid] ?? null;
        if (stored && (stored.editedAt ?? -1) >= editedAt) throw new StaleCardGamePlanSignal(stored);
        return {
          document: { ...document, cardGameProgress: { ...document.cardGameProgress, [shopStateUid]: plan } },
          result: plan,
        };
      },
      { ...options, retryable: true },
    );
  } catch (error) {
    if (error instanceof StaleCardGamePlanSignal) return error.stored;
    throw error;
  }
}

// Thrown inside the save's transaction to leave without writing; it carries the plan that is stored.
class StaleEventLocationPlanSignal extends Error {
  constructor(readonly stored: EventLocationPlan) {
    super("The stored event location plan is newer.");
  }
}

/**
 * Saves the event location plan of one shop state when its `editedAt` is newer than the stored plan's; otherwise it writes
 * nothing and returns the stored plan, as `saveCardGamePlan` does for the card game.
 */
export async function saveEventLocationPlan(
  env: Pick<Env, "HYPERDRIVE">,
  userId: number,
  shopStateUid: string,
  submitted: EventLocationPlan,
  options: PlannerStateDatabaseOptions = {},
): Promise<EventLocationPlan> {
  const plan = normalizeEventLocationPlan(submitted);
  if (!plan || plan.editedAt === undefined) throw new InvalidEventLocationPlanError();
  const { editedAt } = plan;
  try {
    return await updatePostgresPlannerStateDocument(
      env,
      userId,
      async (_tx, document) => {
        const stored = document.eventLocationProgress?.[shopStateUid] ?? null;
        if (stored && (stored.editedAt ?? -1) >= editedAt) throw new StaleEventLocationPlanSignal(stored);
        return {
          document: {
            ...document,
            eventLocationProgress: { ...document.eventLocationProgress, [shopStateUid]: plan },
          },
          result: plan,
        };
      },
      { ...options, retryable: true },
    );
  } catch (error) {
    if (error instanceof StaleEventLocationPlanSignal) return error.stored;
    throw error;
  }
}
