import {
  CARD_FLIP_STRATEGIES,
  DEFAULT_CARD_FLIP_STRATEGY,
  isSweepableStage,
  type BonusStudentSelectionMode,
  type CardFlipStrategy,
  type MinigamePaymentQuantityMode,
  type Stage,
} from "~/domain/event-shop";

export type EventShopState = {
  itemQuantities: Record<string, number>;
  itemPurchaseDays: Record<string, number>;
  selectedBonusStudentUids: string[];
  bonusStudentSelectionMode: BonusStudentSelectionMode;
  selectedBonusStudentUidsByItem: Record<string, string[]>;
  enabledStages: Record<string, boolean>;
  includeRecruitedStudents: boolean;
  existingPaymentItemQuantities: Record<string, number>;
  includeFirstClear: boolean;
  extraStageRuns: Record<string, number>;
  minigameStartRound: number;
  minigamePlayCount: number;
  minigamePaymentQuantityMode: MinigamePaymentQuantityMode;
  cardFlipStrategy: CardFlipStrategy;
  overriddenRequiredQuantities: Record<string, number>;
};

export type EventShopOwnedQuantityPatch = Record<string, number>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeRecordChanges(
  base: Record<string, unknown>,
  submitted: Record<string, unknown>,
  latest: Record<string, unknown>,
): Record<string, unknown> {
  const merged = { ...latest };
  for (const key of new Set([...Object.keys(base), ...Object.keys(submitted)])) {
    const baseHasKey = Object.hasOwn(base, key);
    const submittedHasKey = Object.hasOwn(submitted, key);
    const latestHasKey = Object.hasOwn(latest, key);

    if (!submittedHasKey) {
      if (baseHasKey && latestHasKey && JSON.stringify(latest[key]) === JSON.stringify(base[key])) {
        delete merged[key];
      }
      continue;
    }

    if (!baseHasKey || JSON.stringify(submitted[key]) !== JSON.stringify(base[key])) {
      merged[key] = submitted[key];
    }
  }
  return merged;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 512;
}

function compareKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizeNumberMap(value: unknown, omitZero = false): Record<string, number> | null {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (
    entries.some(
      ([key, quantity]) => !isNonEmptyString(key) || !Number.isSafeInteger(quantity) || (quantity as number) < 0,
    )
  ) {
    return null;
  }
  return Object.fromEntries(
    entries.filter(([, quantity]) => !omitZero || quantity !== 0).sort(([left], [right]) => compareKeys(left, right)),
  ) as Record<string, number>;
}

function normalizeStringMap(value: unknown): Record<string, string[]> | null {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (
    entries.some(
      ([key, selected]) =>
        !isNonEmptyString(key) || !Array.isArray(selected) || selected.some((item) => !isNonEmptyString(item)),
    )
  ) {
    return null;
  }
  return Object.fromEntries(
    entries
      .sort(([left], [right]) => compareKeys(left, right))
      .map(([key, selected]) => [key, [...new Set(selected as string[])].sort(compareKeys)]),
  );
}

function normalizeBooleanMap(value: unknown): Record<string, boolean> | null {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.some(([key, enabled]) => !isNonEmptyString(key) || typeof enabled !== "boolean")) return null;
  return Object.fromEntries(entries.sort(([left], [right]) => compareKeys(left, right))) as Record<string, boolean>;
}

function normalizeStringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => !isNonEmptyString(item))) return null;
  return [...new Set(value as string[])].sort(compareKeys);
}

export function normalizeEventShopOwnedQuantityPatch(value: unknown): EventShopOwnedQuantityPatch | null {
  return normalizeNumberMap(value);
}

export function normalizeEventShopState(value: unknown): EventShopState | null {
  if (!isRecord(value)) return null;

  const itemQuantities = normalizeNumberMap(value.itemQuantities, true);
  const itemPurchaseDays = normalizeNumberMap(value.itemPurchaseDays);
  const selectedBonusStudentUids = normalizeStringList(value.selectedBonusStudentUids);
  const selectedBonusStudentUidsByItem = normalizeStringMap(value.selectedBonusStudentUidsByItem);
  const enabledStages = normalizeBooleanMap(value.enabledStages);
  const existingPaymentItemQuantities = normalizeNumberMap(value.existingPaymentItemQuantities, true);
  const extraStageRuns = normalizeNumberMap(value.extraStageRuns, true);
  const overriddenRequiredQuantities = normalizeNumberMap(value.overriddenRequiredQuantities);
  const bonusStudentSelectionMode = value.bonusStudentSelectionMode;
  const minigamePaymentQuantityMode = value.minigamePaymentQuantityMode;
  const cardFlipStrategy = value.cardFlipStrategy ?? DEFAULT_CARD_FLIP_STRATEGY;

  if (
    !itemQuantities ||
    !itemPurchaseDays ||
    !selectedBonusStudentUids ||
    !selectedBonusStudentUidsByItem ||
    !enabledStages ||
    !existingPaymentItemQuantities ||
    !extraStageRuns ||
    !overriddenRequiredQuantities ||
    (bonusStudentSelectionMode !== "shared" && bonusStudentSelectionMode !== "perItem") ||
    typeof value.includeRecruitedStudents !== "boolean" ||
    typeof value.includeFirstClear !== "boolean" ||
    !Number.isSafeInteger(value.minigameStartRound) ||
    (value.minigameStartRound as number) < 1 ||
    !Number.isSafeInteger(value.minigamePlayCount) ||
    (value.minigamePlayCount as number) < 0 ||
    (minigamePaymentQuantityMode !== "expected" &&
      minigamePaymentQuantityMode !== "min" &&
      minigamePaymentQuantityMode !== "max") ||
    !CARD_FLIP_STRATEGIES.includes(cardFlipStrategy as CardFlipStrategy)
  ) {
    return null;
  }

  return {
    itemQuantities,
    itemPurchaseDays,
    selectedBonusStudentUids,
    bonusStudentSelectionMode,
    selectedBonusStudentUidsByItem,
    enabledStages,
    includeRecruitedStudents: value.includeRecruitedStudents,
    existingPaymentItemQuantities,
    includeFirstClear: value.includeFirstClear,
    extraStageRuns,
    minigameStartRound: value.minigameStartRound as number,
    minigamePlayCount: value.minigamePlayCount as number,
    minigamePaymentQuantityMode,
    cardFlipStrategy: cardFlipStrategy as CardFlipStrategy,
    overriddenRequiredQuantities,
  };
}

// A new plan sweeps the normal stages from the ninth on, which pay the most currency per AP.
export function createDefaultEnabledStages(stages: readonly Stage[]): Record<string, boolean> {
  const enabledStages: Record<string, boolean> = {};
  for (const stage of stages) {
    enabledStages[stage.uid] = isSweepableStage(stage) && Number.parseInt(stage.index, 10) >= 9;
  }
  return enabledStages;
}

export function createDefaultEventShopState(
  stages: readonly Stage[],
  recruitedStudentUids: readonly string[],
): EventShopState {
  return {
    itemQuantities: {},
    itemPurchaseDays: {},
    selectedBonusStudentUids: [...recruitedStudentUids],
    bonusStudentSelectionMode: "shared",
    selectedBonusStudentUidsByItem: {},
    enabledStages: createDefaultEnabledStages(stages),
    includeRecruitedStudents: true,
    existingPaymentItemQuantities: {},
    includeFirstClear: false,
    extraStageRuns: {},
    minigameStartRound: 1,
    minigamePlayCount: 0,
    minigamePaymentQuantityMode: "expected",
    cardFlipStrategy: DEFAULT_CARD_FLIP_STRATEGY,
    overriddenRequiredQuantities: {},
  };
}

export function patchEventShopOwnedQuantities(
  state: EventShopState,
  patch: EventShopOwnedQuantityPatch,
): EventShopState {
  return {
    ...state,
    existingPaymentItemQuantities: {
      ...state.existingPaymentItemQuantities,
      ...patch,
    },
  };
}

export function mergeEventShopStateChanges(
  baseState: EventShopState,
  submittedState: EventShopState,
  latestState: EventShopState,
): EventShopState {
  const base = normalizeEventShopState(baseState);
  const submitted = normalizeEventShopState(submittedState);
  const latest = normalizeEventShopState(latestState);
  if (!base || !submitted || !latest) throw new Error("상점 계획 내용을 확인해주세요");

  const merged: EventShopState = { ...latest };
  for (const key of Object.keys(base) as Array<keyof EventShopState>) {
    const baseValue = base[key];
    const submittedValue = submitted[key];
    const latestValue = latest[key];

    if (isRecord(baseValue) && isRecord(submittedValue) && isRecord(latestValue)) {
      Object.assign(merged, {
        [key]: mergeRecordChanges(baseValue, submittedValue, latestValue),
      });
    } else if (JSON.stringify(baseValue) !== JSON.stringify(submittedValue)) {
      Object.assign(merged, { [key]: submittedValue });
    }
  }

  const normalized = normalizeEventShopState(merged);
  if (!normalized) throw new Error("상점 계획 내용을 확인해주세요");
  return normalized;
}

function recordSaveBase(
  confirmed: Record<string, unknown>,
  unconfirmed: Record<string, unknown>[],
  next: Record<string, unknown>,
): Record<string, unknown> {
  const base = { ...confirmed };
  for (const key of new Set([confirmed, next, ...unconfirmed].flatMap((record) => Object.keys(record)))) {
    const differs = (record: Record<string, unknown>) => JSON.stringify(record[key]) !== JSON.stringify(next[key]);
    let source: Record<string, unknown> | undefined;
    if (Object.hasOwn(next, key)) {
      // The confirmed value already marks a change. Where it does not, the server may hold what was sent since.
      if (!differs(confirmed)) source = unconfirmed.find(differs);
    } else {
      // A removal applies only where the base equals what the server holds: the value sent last.
      source = [...unconfirmed].reverse().find((record) => Object.hasOwn(record, key));
    }
    if (!source) continue;
    if (Object.hasOwn(source, key)) base[key] = source[key];
    else delete base[key];
  }
  return base;
}

/**
 * The base of a save that follows or overtakes saves the server has not acknowledged (`unconfirmed`, oldest first). The
 * server applies what differs from the base, so the base must differ from `next` wherever the server may hold another
 * value: without this, a value put back to the confirmed one while an earlier save runs would not be written.
 */
export function eventShopSaveBase(
  confirmed: EventShopState,
  unconfirmed: EventShopState[],
  next: EventShopState,
): EventShopState {
  if (unconfirmed.length === 0) return confirmed;
  const normalize = (state: EventShopState) => {
    const normalized = normalizeEventShopState(state);
    if (!normalized) throw new Error("상점 계획 내용을 확인해주세요");
    return normalized as unknown as Record<string, unknown>;
  };
  const states = [normalize(confirmed), ...unconfirmed.map(normalize)];
  const [confirmedState, ...sentStates] = states;
  const nextState = normalize(next);
  const base = recordSaveBase(confirmedState, sentStates, nextState);
  // Records are merged by key on the server, so their base is chosen by key too.
  for (const key of Object.keys(nextState)) {
    if (!isRecord(nextState[key])) continue;
    base[key] = recordSaveBase(
      confirmedState[key] as Record<string, unknown>,
      sentStates.map((state) => state[key] as Record<string, unknown>),
      nextState[key] as Record<string, unknown>,
    );
  }
  return base as unknown as EventShopState;
}

export function eventShopStatesEqual(left: unknown, right: unknown): boolean {
  const a = normalizeEventShopState(left);
  const b = normalizeEventShopState(right);
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
