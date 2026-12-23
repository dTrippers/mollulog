import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import type { StudentCalculatorState } from "./student-calculator";
import { EQUIPMENT_LEVEL_MAX_LEVEL } from "./student-growth-state";

const STUDENT_GROWTH_DRAFT_VERSION = 1;
const STUDENT_GROWTH_DRAFT_STORAGE_PREFIX = "mollulog:student-growth-draft";
const stateRanges = {
  level: { min: 1, max: 90 },
  tier: { min: 1, max: 9 },
  bond: { min: 1, max: 100 },
  skillEx: { min: 1, max: EX_SKILL_MAX_LEVEL },
  skillNormal: { min: 1, max: 10 },
  skillEnhanced: { min: 1, max: 10 },
  skillSub: { min: 1, max: 10 },
  equip1: { min: 1, max: 10 },
  equip2: { min: 1, max: 10 },
  equip3: { min: 1, max: 10 },
  equip1Level: { min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip2Level: { min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equip3Level: { min: 1, max: EQUIPMENT_LEVEL_MAX_LEVEL },
  equipSpecial: { min: 0, max: 2 },
  weaponLevel: { min: 0, max: 60 },
  abilityHp: { min: 0, max: 25 },
  abilityAtk: { min: 0, max: 25 },
  abilityHeal: { min: 0, max: 25 },
} as const satisfies Record<keyof StudentCalculatorState, { min: number; max: number }>;

type StudentGrowthDraft = {
  version: typeof STUDENT_GROWTH_DRAFT_VERSION;
  state: StudentCalculatorState;
};

export function createStudentGrowthDraftStorageKey(userId: number, studentUid: string) {
  return `${STUDENT_GROWTH_DRAFT_STORAGE_PREFIX}:v${STUDENT_GROWTH_DRAFT_VERSION}:${userId}:${studentUid}`;
}

export function serializeStudentGrowthDraft(state: StudentCalculatorState) {
  return JSON.stringify({ version: STUDENT_GROWTH_DRAFT_VERSION, state } satisfies StudentGrowthDraft);
}

export function parseStudentGrowthDraft(value: string): StudentCalculatorState | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed) || parsed.version !== STUDENT_GROWTH_DRAFT_VERSION || !isRecord(parsed.state)) {
      return null;
    }

    const state = {} as StudentCalculatorState;
    for (const [key, range] of Object.entries(stateRanges) as [
      keyof StudentCalculatorState,
      { min: number; max: number },
    ][]) {
      const fieldValue = parsed.state[key];
      if (fieldValue === undefined && (key === "equip1Level" || key === "equip2Level" || key === "equip3Level")) {
        state[key] = null;
        continue;
      }
      if (fieldValue !== null) {
        if (
          typeof fieldValue !== "number" ||
          !Number.isInteger(fieldValue) ||
          fieldValue < range.min ||
          fieldValue > range.max
        ) {
          return null;
        }
      }
      state[key] = fieldValue;
    }
    return state;
  } catch {
    return null;
  }
}

/**
 * The fields Sensei changed on the page, laid over the saved state. A field that is not here follows the saved state,
 * so a value saved elsewhere (another tab, the 인연 랭크 계산기) shows once the page reloads its data.
 */
export type StudentGrowthEdits = Partial<StudentCalculatorState>;

export function applyStudentGrowthEdits(saved: StudentCalculatorState, edits: StudentGrowthEdits): StudentCalculatorState {
  return { ...saved, ...edits };
}

/** A restored draft's entered values as edits. An empty field leaves the saved value in place. */
export function getStudentGrowthDraftEdits(draft: StudentCalculatorState): StudentGrowthEdits {
  return Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== null));
}

/** The draft to store: the edited fields, with every other field empty, so the draft never holds a saved value. */
export function getStudentGrowthDraftState(edits: StudentGrowthEdits): StudentCalculatorState {
  const state = {} as StudentCalculatorState;
  for (const key of Object.keys(stateRanges) as (keyof StudentCalculatorState)[]) {
    state[key] = edits[key] ?? null;
  }
  return state;
}

/** Drops the edits that the saved state now holds, after a save, so those fields follow later saved values again. */
export function dropSavedStudentGrowthEdits(edits: StudentGrowthEdits, saved: StudentCalculatorState): StudentGrowthEdits {
  return Object.fromEntries(
    Object.entries(edits).filter(([key, value]) => {
      const field = key as keyof StudentCalculatorState;
      return toStoredGrowthValue(field, saved[field]) !== toStoredGrowthValue(field, value ?? null);
    }),
  );
}

/** A save stores 애용품 T0 (unequipped) as no value, so an edit of 0 matches a saved empty value. */
function toStoredGrowthValue(field: keyof StudentCalculatorState, value: number | null): number | null {
  return field === "equipSpecial" && value === 0 ? null : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
