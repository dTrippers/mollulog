// 모집 추천: the goals a Sensei can pick and the names the screens give to a recommendation's values. The judgment itself
// comes from the recommendation service; this module only reads it.

export const RECRUIT_GOALS = ["top", "platinum", "newbie"] as const;
export type RecruitGoal = (typeof RECRUIT_GOALS)[number];

export function isRecruitGoal(value: unknown): value is RecruitGoal {
  return typeof value === "string" && (RECRUIT_GOALS as readonly string[]).includes(value);
}

export const recruitGoalLabels: Record<RecruitGoal, string> = {
  top: "최상위권",
  platinum: "플래티넘",
  newbie: "뉴비",
};

export type RecruitVerdict = {
  kind: "general" | "boss" | null;
  level: 0 | 1 | 2;
  evidence: "window" | "past" | "community" | null;
};

/** The verdict's name: 최우선 / 우선 / 여유 시 for a general pick, 특정 보스 특화 / 기용 for a boss pick. */
export function recruitVerdictLabel(goal: RecruitGoal, verdict: RecruitVerdict): string | null {
  if (verdict.kind === "general") {
    if (verdict.level === 2) return goal === "top" ? "최우선" : "우선";
    if (verdict.level === 1) return "여유 시";
    return null;
  }
  if (verdict.kind === "boss") {
    if (verdict.level === 2) return "특정 보스 특화";
    if (verdict.level === 1) return "특정 보스 기용";
  }
  return null;
}

/**
 * Where a recommended student stands among the rows of one content: 최우선/우선 first, then the AI-recommended 특정 보스
 * 특화, the other 특정 보스 특화, 여유 시, and 특정 보스 기용. A lower value comes first.
 */
export function recruitVerdictOrder(verdict: RecruitVerdict, aiRecommended: boolean): number {
  if (verdict.kind === "general" && verdict.level === 2) return 0;
  if (verdict.kind === "boss" && verdict.level === 2) return aiRecommended ? 1 : 2;
  if (verdict.kind === "general" && verdict.level === 1) return 3;
  if (verdict.kind === "boss" && verdict.level === 1) return 4;
  return 5;
}

/** The verdict's evidence, as the detail view names it. */
export const recruitEvidenceLabels: Record<NonNullable<RecruitVerdict["evidence"]>, string> = {
  window: "이번 일정 통계 기준",
  past: "과거 통계 기준",
  community: "커뮤니티 평가 기준",
};

export const communityLevelLabels: Record<0 | 1 | 2, string> = { 0: "낮음", 1: "보통", 2: "높음" };

export const newbieGroupLabels: Record<"limited_support" | "limited" | "usual", string> = {
  limited_support: "한정 서포터",
  limited: "한정",
  usual: "통상",
};

/** The name of the rate column: whose usage the value is. */
export function usageColumnLabel(goal: RecruitGoal): string {
  return goal === "top" ? "최상위권 채용률" : "플래티넘 채용률";
}

/** The one-line description of the criteria panel for a goal. */
export function recruitCriteriaSummary(goal: RecruitGoal): string {
  if (goal === "top") return "1~1,000위 채용률";
  if (goal === "platinum") return "플래티넘 구간 채용률";
  return "플래티넘 통계와 커뮤니티 평가";
}

/** Whether a student has a recommendation of its own under the goal, so it gets a row rather than a chip. */
export function hasRecruitRecommendation(
  goal: RecruitGoal,
  recommendation: { verdict: RecruitVerdict; newbie: unknown | null },
): boolean {
  if (goal === "newbie") return recommendation.newbie !== null;
  return recommendation.verdict.kind !== null && recruitVerdictLabel(goal, recommendation.verdict) !== null;
}

/**
 * The usage every boss of a tile with several bosses reaches, in percent. The service fills the tile with the bosses at
 * 70% or more, or with the ones at 30% or more when none reaches 70%, and two or more bosses at 70% always make a general
 * level 2 verdict from the statistics. The verdict tells, the usages cannot: they arrive rounded, so 69.6% reads 0.70.
 */
export function recruitTileBossThreshold(verdict: RecruitVerdict): 70 | 30 {
  return verdict.kind === "general" && verdict.level === 2 && verdict.evidence !== "community" ? 70 : 30;
}

/** A recommendation the timeline gives more room: 최우선 and 우선, or the first three of the newbie order. */
export function isFeaturedRecruitRecommendation(
  goal: RecruitGoal,
  recommendation: { verdict: RecruitVerdict; newbie: { rank: number } | null },
): boolean {
  if (goal === "newbie") return recommendation.newbie !== null && recommendation.newbie.rank <= 3;
  return recommendation.verdict.kind === "general" && recommendation.verdict.level === 2;
}

export type RecruitDistributionKey = "top" | "special" | "optional" | "niche" | NewbieGroup;
type NewbieGroup = "limited_support" | "limited" | "usual";

export type RecruitDistributionEntry = { key: RecruitDistributionKey; label: string; count: number };

const verdictDistributionKeys = ["top", "special", "optional", "niche"] as const;
const newbieDistributionKeys = ["limited_support", "limited", "usual"] as const;

function verdictDistributionKey(verdict: RecruitVerdict): (typeof verdictDistributionKeys)[number] | null {
  if (verdict.kind === "general") return verdict.level === 2 ? "top" : verdict.level === 1 ? "optional" : null;
  if (verdict.kind === "boss") return verdict.level === 2 ? "special" : verdict.level === 1 ? "niche" : null;
  return null;
}

/**
 * The recommended students counted once each, by verdict (최우선 or 우선, 특정 보스 특화, 여유 시, 특정 보스 기용), or for
 * the newbie goal by the group of the newbie order. Groups without a student are left out.
 */
export function recruitDistribution(
  goal: RecruitGoal,
  students: readonly {
    studentUid: string;
    recommendation: { verdict: RecruitVerdict; newbie: { group: NewbieGroup } | null };
  }[],
): { total: number; entries: RecruitDistributionEntry[] } {
  const keyByStudent = new Map<string, RecruitDistributionKey>();
  for (const { studentUid, recommendation } of students) {
    if (keyByStudent.has(studentUid)) continue;
    const key =
      goal === "newbie" ? (recommendation.newbie?.group ?? null) : verdictDistributionKey(recommendation.verdict);
    if (key !== null) keyByStudent.set(studentUid, key);
  }
  const counts = new Map<RecruitDistributionKey, number>();
  for (const key of keyByStudent.values()) counts.set(key, (counts.get(key) ?? 0) + 1);
  const keys: readonly RecruitDistributionKey[] = goal === "newbie" ? newbieDistributionKeys : verdictDistributionKeys;
  const entries = keys.flatMap((key): RecruitDistributionEntry[] => {
    const count = counts.get(key) ?? 0;
    if (count === 0) return [];
    return [{ key, label: distributionLabel(goal, key), count }];
  });
  return { total: keyByStudent.size, entries };
}

function distributionLabel(goal: RecruitGoal, key: RecruitDistributionKey): string {
  switch (key) {
    case "top":
      return goal === "top" ? "최우선" : "우선";
    case "special":
      return "특정 보스 특화";
    case "optional":
      return "여유 시";
    case "niche":
      return "특정 보스 기용";
    default:
      return newbieGroupLabels[key];
  }
}

export const RECRUIT_GOAL_STORAGE_KEY = "recruit-recommendation::goal";
