import type { StoredAccountLabel } from "~/domain/account-label";

// The 택틱 타임라인 추출기 opens to selected accounts first. This is the only place that decides who may use it.
export function canUseTimelineExtractor(account: {
  active: boolean;
  role: string;
  labels: readonly StoredAccountLabel[];
}): boolean {
  return account.active && (account.role === "admin" || account.labels.includes("timeline_extractor_access"));
}
