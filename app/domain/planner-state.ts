import type { ApPlannerState } from "~/domain/ap-planner";
import { DEFAULT_CARD_FLIP_STRATEGY } from "~/domain/event-shop";
import type { CardGamePlan } from "~/domain/event-shop/card-game";
import type { EventLocationPlan } from "~/domain/event-shop/event-location";
import { type EventShopState, normalizeEventShopState } from "~/domain/event-shop-state";
import type { GrowthPlannerState } from "~/domain/growth-planner";
import type { GuestPyroxeneResources } from "~/domain/guest-pyroxene-planner";
import {
  normalizePyroxenePlannerOptions,
  PYROXENE_PICKUP_CHANCES,
  type PyroxenePickupChance,
  type PyroxenePlannerOptions,
  type StoredPyroxenePlannerOptions,
} from "~/domain/pyroxene-planner";
import {
  normalizeRecruitmentStacks,
  normalizeRecruitmentTargetTiers,
  type RecruitmentTargetTiers,
} from "~/domain/pyroxene-recruitment-goal";
import { PYROXENE_SOURCE_DEFINITIONS, type PyroxeneSourceType } from "~/domain/pyroxene-sources";
import { normalizeInstant } from "~/lib/date-time";
import type { PyroxeneTimelineItem } from "~/models/pyroxene-planner";

// Here rather than with the database code, because the planner screens also name it in the browser.
export const PLANNER_STATE_REVISION_CONFLICT_MESSAGE = "다른 탭이나 기기에서 플래너가 바뀌었어요";

export type PlannerStateResource = GuestPyroxeneResources;
export type PlannerStateTimelineRecord = Omit<PyroxeneTimelineItem, "userId">;
/**
 * Per-event pyroxene planner data. pickupChance is the event's own basis (absent: the global basis);
 * targetTiers maps student uid to a target tier above ★3 (absent students target ★3).
 */
export type PlannerStateEventData = {
  completed: boolean;
  expectedTrials: number | null;
  pickupChance?: PyroxenePickupChance;
  targetTiers?: RecruitmentTargetTiers;
};

/** True when the entry holds nothing beyond the defaults and can be removed. */
export function isEmptyPlannerStateEventData(data: PlannerStateEventData): boolean {
  return (
    !data.completed &&
    data.expectedTrials === null &&
    data.pickupChance === undefined &&
    Object.keys(data.targetTiers ?? {}).length === 0
  );
}

/** Drops optional fields that hold their default so stored entries stay canonical. */
export function canonicalPlannerStateEventData(data: PlannerStateEventData): PlannerStateEventData {
  const result: PlannerStateEventData = { completed: data.completed, expectedTrials: data.expectedTrials };
  if (data.pickupChance !== undefined) result.pickupChance = data.pickupChance;
  if (data.targetTiers && Object.keys(data.targetTiers).length > 0) result.targetTiers = data.targetTiers;
  return result;
}

export type JankenPlannerEntry = {
  progress: {
    currentTier: number;
    heldEleph: number;
    cumulativeScore: number;
    equipmentTier: number;
    heldEquipmentCurrency: number;
    clearedStageUids: string[];
  };
  goals: {
    targetTier: number | null;
    shopCurrencyMode: "linked" | "manual";
    manualShopCurrency: number;
    targetScore: number | null;
    averageScore: number | null;
    targetEquipmentTier: number | null;
  };
};

export type JankenPlannerProgress = Record<string, JankenPlannerEntry>;

// The card game plans, keyed by the shop state uid like the shop plan they belong to but stored apart from it.
export type CardGamePlannerProgress = Record<string, CardGamePlan>;

// The event location (이벤트 스케줄) plans, keyed by the shop state uid like the card game plans.
export type EventLocationPlannerProgress = Record<string, EventLocationPlan>;

export type PlannerStateDocumentV1 = {
  schemaVersion: 1;
  pyroxene: {
    resources: PlannerStateResource | null;
    records: PlannerStateTimelineRecord[];
    options: PyroxenePlannerOptions;
    collectedSourceKeys: string[];
    eventData: Record<string, PlannerStateEventData>;
  };
  eventShops: Record<string, EventShopState>;
  jankenProgress: JankenPlannerProgress;
  // Absent until a card game plan is saved.
  cardGameProgress?: CardGamePlannerProgress;
  // Absent until an event location plan is saved.
  eventLocationProgress?: EventLocationPlannerProgress;
  ap: ApPlannerState | null;
  // The student growth planner's sort choice. Absent until the Sensei picks one; the default order applies meanwhile.
  growth?: GrowthPlannerState;
};

/** Sort planner records by event time while keeping same-time insertion order stable. */
export function sortPlannerStateTimelineRecords<T extends { eventAt: string }>(records: readonly T[]): T[] {
  return [...records].sort((left, right) => left.eventAt.localeCompare(right.eventAt));
}

export type PlannerStateProjectionRows = {
  resources: readonly unknown[];
  timelineItems: readonly unknown[];
  plannerOptions: readonly unknown[];
  collectedSources: readonly unknown[];
  eventData: readonly unknown[];
  eventShops: readonly unknown[];
  jankenProgress?: unknown;
  cardGameProgress?: unknown;
  eventLocationProgress?: unknown;
};

export class PlannerStateProjectionError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(`Unable to project planner state field: ${field}`);
    this.name = "PlannerStateProjectionError";
    this.field = field;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalid(field: string): never {
  throw new PlannerStateProjectionError(field);
}

function record(value: unknown, field: string): Record<string, unknown> {
  return isRecord(value) ? value : invalid(field);
}

function nonEmptyString(value: unknown, field: string): string {
  return typeof value === "string" && value.length > 0 ? value : invalid(field);
}

function integer(value: unknown, field: string): number {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : invalid(field);
}

function nonNegativeInteger(value: unknown, field: string): number {
  const parsed = integer(value, field);
  return parsed >= 0 ? parsed : invalid(field);
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function normalizeJankenPlannerProgress(value: unknown): JankenPlannerProgress | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const result: JankenPlannerProgress = {};
  for (const [uid, raw] of Object.entries(value)) {
    if (!uid || !isRecord(raw) || !isRecord(raw.progress) || !isRecord(raw.goals)) return null;
    const { progress, goals } = raw;
    const currentTier = progress.currentTier;
    const equipmentTier = progress.equipmentTier;
    const targetTier = goals.targetTier;
    const targetEquipmentTier = goals.targetEquipmentTier;
    if (!Number.isInteger(currentTier) || (currentTier as number) < 1 || (currentTier as number) > 9 ||
        !Number.isSafeInteger(equipmentTier) || (equipmentTier as number) < 1 || (equipmentTier as number) > 99 ||
        !(targetTier === null || (Number.isSafeInteger(targetTier) && (targetTier as number) >= 1 && (targetTier as number) <= 9)) ||
        !(targetEquipmentTier === null || (Number.isSafeInteger(targetEquipmentTier) && (targetEquipmentTier as number) >= 1 && (targetEquipmentTier as number) <= 99)) ||
        (goals.shopCurrencyMode !== "linked" && goals.shopCurrencyMode !== "manual") ||
        !isNonNegativeInteger(progress.heldEleph) || !isNonNegativeInteger(progress.cumulativeScore) ||
        !isNonNegativeInteger(progress.heldEquipmentCurrency) || !isNonNegativeInteger(goals.manualShopCurrency) ||
        !(goals.targetScore === null || (Number.isSafeInteger(goals.targetScore) && (goals.targetScore as number) >= 0)) ||
        !(goals.averageScore === null || (Number.isSafeInteger(goals.averageScore) && (goals.averageScore as number) >= 0)) ||
        !Array.isArray(progress.clearedStageUids) || progress.clearedStageUids.some((stageUid) => typeof stageUid !== "string" || !stageUid.trim())) return null;
    result[uid] = {
      progress: {
        currentTier: currentTier as number,
        heldEleph: nonNegativeInteger(progress.heldEleph, "jankenProgress.progress.heldEleph"),
        cumulativeScore: nonNegativeInteger(progress.cumulativeScore, "jankenProgress.progress.cumulativeScore"),
        equipmentTier: equipmentTier as number,
        heldEquipmentCurrency: nonNegativeInteger(progress.heldEquipmentCurrency, "jankenProgress.progress.heldEquipmentCurrency"),
        clearedStageUids: [...new Set(progress.clearedStageUids as string[])].sort(),
      },
      goals: {
        targetTier: targetTier as number | null,
        shopCurrencyMode: goals.shopCurrencyMode,
        manualShopCurrency: nonNegativeInteger(goals.manualShopCurrency, "jankenProgress.goals.manualShopCurrency"),
        targetScore: goals.targetScore as number | null,
        averageScore: goals.averageScore as number | null,
        targetEquipmentTier: targetEquipmentTier as number | null,
      },
    };
  }
  return result;
}

// A stored card game plan: at least one game and every count a non-negative integer. The sweeps done may exceed the
// sweeps, which are read capped (see `sweepsDoneOf`). Progress is not bounded here because the floors it is read
// against belong to the data, which clamps it.
export function normalizeCardGamePlan(value: unknown): CardGamePlan | null {
  if (!isRecord(value) || !Array.isArray(value.games) || value.games.length === 0) return null;
  const games: CardGamePlan["games"] = [];
  for (const game of value.games) {
    if (!isRecord(game) || !isNonNegativeInteger(game.progress) || typeof game.done !== "boolean") return null;
    games.push({ progress: game.progress, done: game.done });
  }
  const { sweeps, sweepsDone, editedAt } = value;
  if (!isNonNegativeInteger(sweeps) || !isNonNegativeInteger(sweepsDone)) return null;
  if (editedAt === undefined) return { games, sweeps, sweepsDone };
  if (!isNonNegativeInteger(editedAt)) return null;
  return { games, sweeps, sweepsDone, editedAt };
}

export function normalizeCardGamePlannerProgress(value: unknown): CardGamePlannerProgress | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const result: CardGamePlannerProgress = {};
  for (const [uid, raw] of Object.entries(value)) {
    const plan = uid ? normalizeCardGamePlan(raw) : null;
    if (!plan) return null;
    result[uid] = plan;
  }
  return result;
}

// A stored event location plan: the runs are non-negative integers and the oparts, when chosen, a uid. The model the
// plan is read against belongs to the data, which falls back to its first choice for an unknown uid.
export function normalizeEventLocationPlan(value: unknown): EventLocationPlan | null {
  if (!isRecord(value)) return null;
  const { targetRuns, doneRuns, opartsUid, editedAt } = value;
  if (!isNonNegativeInteger(targetRuns) || !isNonNegativeInteger(doneRuns)) return null;
  if (!(opartsUid === null || (typeof opartsUid === "string" && opartsUid.length > 0))) return null;
  if (editedAt === undefined) return { targetRuns, doneRuns, opartsUid };
  if (!isNonNegativeInteger(editedAt)) return null;
  return { targetRuns, doneRuns, opartsUid, editedAt };
}

export function normalizeEventLocationPlannerProgress(value: unknown): EventLocationPlannerProgress | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const result: EventLocationPlannerProgress = {};
  for (const [uid, raw] of Object.entries(value)) {
    const plan = uid ? normalizeEventLocationPlan(raw) : null;
    if (!plan) return null;
    result[uid] = plan;
  }
  return result;
}

function optionalInteger(value: unknown, field: string): number | null {
  return value == null ? null : integer(value, field);
}

function boolean(value: unknown, field: string): boolean {
  return typeof value === "boolean" ? value : invalid(field);
}

function instant(value: unknown, field: string): string {
  if (!(value instanceof Date) && typeof value !== "string") return invalid(field);
  try {
    return normalizeInstant(value instanceof Date ? value.toISOString() : value);
  } catch {
    return invalid(field);
  }
}

function jsonValue(value: unknown, field: string): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return invalid(field);
  }
}

function sourceType(value: unknown): PyroxeneSourceType {
  if (typeof value === "string" && PYROXENE_SOURCE_DEFINITIONS.some((definition) => definition.type === value)) {
    return value as PyroxeneSourceType;
  }
  return invalid("pyroxene_timeline_items.source");
}

function timelineRepeatType(value: unknown): PyroxeneTimelineItem["repeatType"] {
  if (value == null || value === "fixed_days") return "fixed_days";
  if (value === "monthly_first") return "monthly_first";
  return invalid("pyroxene_timeline_items.repeat_type");
}

function parseTimelineItem(value: unknown): PlannerStateTimelineRecord {
  const row = record(value, "pyroxene_timeline_items.row");
  const autoRepurchase =
    row.autoRepurchase === undefined ? false : boolean(row.autoRepurchase, "pyroxene_timeline_items.auto_repurchase");
  return {
    uid: nonEmptyString(row.uid, "pyroxene_timeline_items.uid"),
    eventAt: instant(row.eventAt, "pyroxene_timeline_items.event_at"),
    source: sourceType(row.source),
    repeatType: timelineRepeatType(row.repeatType),
    repeatIntervalDays: optionalInteger(row.repeatIntervalDays, "pyroxene_timeline_items.repeat_interval_days"),
    repeatCount: optionalInteger(row.repeatCount, "pyroxene_timeline_items.repeat_count"),
    autoRepurchase,
    description: typeof row.description === "string" ? row.description : invalid("pyroxene_timeline_items.description"),
    pyroxeneDelta: integer(row.pyroxeneDelta, "pyroxene_timeline_items.pyroxene_delta"),
    oneTimeTicketDelta: integer(row.oneTimeTicketDelta, "pyroxene_timeline_items.one_time_ticket_delta"),
    tenTimeTicketDelta: integer(row.tenTimeTicketDelta, "pyroxene_timeline_items.ten_time_ticket_delta"),
  };
}

/** Fields to change; undefined keeps the current value and null clears the event's own basis. */
export type PyroxeneEventDataPatch = {
  completed?: boolean;
  expectedTrials?: number | null;
  pickupChance?: PyroxenePickupChance | null;
  targetTiers?: RecruitmentTargetTiers;
};

export const EMPTY_PLANNER_STATE_EVENT_DATA: PlannerStateEventData = { completed: false, expectedTrials: null };

export function applyPyroxeneEventDataPatch(
  current: PlannerStateEventData,
  patch: PyroxeneEventDataPatch,
): PlannerStateEventData {
  return canonicalPlannerStateEventData({
    completed: patch.completed ?? current.completed,
    expectedTrials: patch.expectedTrials !== undefined ? patch.expectedTrials : current.expectedTrials,
    pickupChance: patch.pickupChance !== undefined ? (patch.pickupChance ?? undefined) : current.pickupChance,
    targetTiers: patch.targetTiers ?? current.targetTiers,
  });
}

/** Applies the patch to one event's entry, removing the entry when it ends up holding only defaults. */
export function withPyroxeneEventDataPatch(
  eventData: Record<string, PlannerStateEventData>,
  eventUid: string,
  patch: PyroxeneEventDataPatch,
): Record<string, PlannerStateEventData> {
  const next = { ...eventData };
  const updated = applyPyroxeneEventDataPatch(eventData[eventUid] ?? EMPTY_PLANNER_STATE_EVENT_DATA, patch);
  if (isEmptyPlannerStateEventData(updated)) delete next[eventUid];
  else next[eventUid] = updated;
  return next;
}

function parseResource(value: unknown): PlannerStateResource {
  const row = record(value, "pyroxene_owned_resources.row");
  const resource: PlannerStateResource = {
    inputAt: instant(row.inputAt, "pyroxene_owned_resources.input_at"),
    pyroxene: integer(row.pyroxene, "pyroxene_owned_resources.pyroxene"),
    oneTimeTicket: integer(row.oneTimeTicket, "pyroxene_owned_resources.one_time_ticket"),
    tenTimeTicket: integer(row.tenTimeTicket, "pyroxene_owned_resources.ten_time_ticket"),
  };
  if (row.recruitmentStacks !== undefined) {
    resource.recruitmentStacks =
      normalizeRecruitmentStacks(row.recruitmentStacks) ?? invalid("pyroxene_owned_resources.recruitment_stacks");
  }
  return resource;
}

function optionalPickupChance(value: unknown, field: string): PyroxenePickupChance | undefined {
  if (value === undefined || value === null) return undefined;
  return PYROXENE_PICKUP_CHANCES.includes(value as PyroxenePickupChance)
    ? (value as PyroxenePickupChance)
    : invalid(field);
}

function parseOptions(rows: readonly unknown[]): PyroxenePlannerOptions {
  if (rows.length > 1) return invalid("pyroxene_planner_options.user_id");
  if (rows.length === 0) return normalizePyroxenePlannerOptions(null);
  const row = record(rows[0], "pyroxene_planner_options.row");
  const value = jsonValue(row.options, "pyroxene_planner_options.options");
  if (!isRecord(value)) return invalid("pyroxene_planner_options.options");
  return normalizePyroxenePlannerOptions(value as StoredPyroxenePlannerOptions);
}

function parseEventShop(value: unknown): { eventUid: string; state: EventShopState } {
  const row = record(value, "event_shop_states.row");
  const eventUid = nonEmptyString(row.eventUid, "event_shop_states.event_uid");
  const rawState = {
    itemQuantities: jsonValue(row.itemQuantities, "event_shop_states.item_quantities"),
    itemPurchaseDays: jsonValue(row.itemPurchaseDays, "event_shop_states.item_purchase_days"),
    selectedBonusStudentUids: jsonValue(row.selectedBonusStudentUids, "event_shop_states.selected_bonus_student_uids"),
    bonusStudentSelectionMode: row.bonusStudentSelectionMode,
    selectedBonusStudentUidsByItem: jsonValue(
      row.selectedBonusStudentUidsByItem,
      "event_shop_states.selected_bonus_student_uids_by_item",
    ),
    enabledStages: jsonValue(row.enabledStages, "event_shop_states.enabled_stages"),
    includeRecruitedStudents: row.includeRecruitedStudents,
    existingPaymentItemQuantities: jsonValue(
      row.existingPaymentItemQuantities,
      "event_shop_states.existing_payment_item_quantities",
    ),
    includeFirstClear: row.includeFirstClear,
    extraStageRuns: jsonValue(row.extraStageRuns, "event_shop_states.extra_stage_runs"),
    minigameStartRound: row.minigameStartRound,
    minigamePlayCount: row.minigamePlayCount,
    minigamePaymentQuantityMode: row.minigamePaymentQuantityMode,
    cardFlipStrategy: row.cardFlipStrategy ?? DEFAULT_CARD_FLIP_STRATEGY,
    overriddenRequiredQuantities: jsonValue(
      row.overriddenRequiredQuantities,
      "event_shop_states.overridden_required_quantities",
    ),
  };
  if (!normalizeEventShopState(rawState)) return invalid("event_shop_states.payload");
  return { eventUid, state: rawState as EventShopState };
}

export function projectPlannerStateDocument(rows: PlannerStateProjectionRows): PlannerStateDocumentV1 {
  const resources = rows.resources.map(parseResource);
  resources.sort((left, right) => right.inputAt.localeCompare(left.inputAt));
  const latestResource = resources[0];
  const resource: PlannerStateResource | null = latestResource ?? null;

  // Records sort by eventAt; equal dates keep legacy row id order.
  const records = rows.timelineItems
    .map(parseTimelineItem)
    .sort((left, right) => left.eventAt.localeCompare(right.eventAt));
  if (new Set(records.map((item) => item.uid)).size !== records.length) {
    return invalid("pyroxene_timeline_items.uid");
  }

  const collectedSourceKeys = rows.collectedSources
    .map((value) =>
      nonEmptyString(
        record(value, "pyroxene_collected_sources.row").sourceKey,
        "pyroxene_collected_sources.source_key",
      ),
    )
    .sort();

  const eventData: Record<string, PlannerStateEventData> = {};
  for (const value of rows.eventData) {
    const row = record(value, "pyroxene_event_data.row");
    const eventUid = nonEmptyString(row.eventUid, "pyroxene_event_data.event_uid");
    if (Object.hasOwn(eventData, eventUid)) return invalid("pyroxene_event_data.event_uid");
    eventData[eventUid] = canonicalPlannerStateEventData({
      completed: boolean(row.completed, "pyroxene_event_data.completed"),
      expectedTrials: optionalInteger(row.expectedTrials, "pyroxene_event_data.expected_trials"),
      pickupChance: optionalPickupChance(row.pickupChance, "pyroxene_event_data.pickup_chance"),
      targetTiers:
        row.targetTiers === undefined
          ? undefined
          : (normalizeRecruitmentTargetTiers(row.targetTiers) ?? invalid("pyroxene_event_data.target_tiers")),
    });
  }

  const eventShops: Record<string, EventShopState> = {};
  for (const value of rows.eventShops) {
    const { eventUid, state } = parseEventShop(value);
    if (Object.hasOwn(eventShops, eventUid)) return invalid("event_shop_states.event_uid");
    eventShops[eventUid] = state;
  }

  const jankenProgress = normalizeJankenPlannerProgress(rows.jankenProgress);
  if (!jankenProgress) return invalid("janken_progress.payload");
  const cardGameProgress = normalizeCardGamePlannerProgress(rows.cardGameProgress);
  if (!cardGameProgress) return invalid("card_game_progress.payload");
  const eventLocationProgress = normalizeEventLocationPlannerProgress(rows.eventLocationProgress);
  if (!eventLocationProgress) return invalid("event_location_progress.payload");

  return {
    schemaVersion: 1,
    pyroxene: {
      resources: resource,
      records,
      options: parseOptions(rows.plannerOptions),
      collectedSourceKeys: [...new Set(collectedSourceKeys)],
      eventData: Object.fromEntries(Object.entries(eventData).sort(([left], [right]) => left.localeCompare(right))),
    },
    eventShops: Object.fromEntries(Object.entries(eventShops).sort(([left], [right]) => left.localeCompare(right))),
    jankenProgress,
    ...(Object.keys(cardGameProgress).length > 0 ? { cardGameProgress } : {}),
    ...(Object.keys(eventLocationProgress).length > 0 ? { eventLocationProgress } : {}),
    ap: null,
  };
}
