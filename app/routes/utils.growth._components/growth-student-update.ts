import type { GrowthStudent } from "./types";

/**
 * Applies a row response to the student the screen holds. The response's resource requirements are kept only when it
 * has them, and the position stays the screen's: a response read before a move carries the old position. A response
 * whose names could not be read leaves the name on the screen as it is.
 */
export function mergeGrowthStudentUpdate(current: GrowthStudent, next: GrowthStudent): GrowthStudent {
  return {
    ...next,
    ...(next.namesUnavailable ? { name: current.name, nameLanguage: current.nameLanguage } : {}),
    resourceRequirements: next.resourceRequirements ?? current.resourceRequirements,
    plannerPosition: current.plannerPosition,
  };
}
