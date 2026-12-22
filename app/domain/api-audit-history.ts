export const API_AUDIT_HISTORY_DIRECT_SOURCES = [
  "recruited_student",
  "recruited_student_batch",
  "student_growth",
  "student_growth_form",
  "relationship_level",
  "student_basic_info",
] as const;

export const API_AUDIT_HISTORY_FILTERS = ["all", "direct", "data", "recruitment", "api"] as const;
export type ApiAuditHistoryFilter = (typeof API_AUDIT_HISTORY_FILTERS)[number];

/** The owned data an inventory audit row records: 보유 재화 or 보유 가구. */
export type InventoryAuditKind = "resource" | "furniture";

/** One item an inventory change touched. A resource carries its API type; a quantity the Sensei did not hold is null. */
export type InventoryAuditChange = {
  type: "item" | "equipment" | null;
  uid: string;
  before: number | null;
  after: number | null;
};
