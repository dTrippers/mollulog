export type JsonScalar = string | number | boolean | null;
export type JsonValue = JsonScalar | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export type Profile = "public" | "member" | "internal";
export type QuestionContext = { region: string; asOf: string };
export type HistoryMessage = { role: "user" | "assistant"; text: string };
/** Member snapshot v2 (AL-1S docs/contracts.md). A null value means the user has not entered it. */
export type MemberSnapshot = {
  version: 2;
  students: Array<{
    studentUid: string;
    star: number;
    weaponStar: number;
    level: number | null;
    skills: { ex: number | null; normal: number | null; enhanced: number | null; sub: number | null };
    equipmentTiers: [number | null, number | null, number | null];
    equipSpecial: number | null;
    relationshipLevel: number | null;
    eleph: number | null;
  }>;
  favorites: Array<{ studentUid: string; contentId: string }>;
  formations: Array<{
    name: string;
    raidType: string | null;
    seasonIndex: number | null;
    studentUids: Array<Array<string | null>>;
  }>;
  resources: {
    inputAt: string;
    pyroxene: number;
    oneTimeTicket: number;
    tenTimeTicket: number;
    recruitmentStacks: { regular: number; limited: number } | null;
  } | null;
  accountLevel: number | null;
  recruitmentCheck: MemberSnapshotRecruitmentCheck;
};

export type MemberSnapshotRange = { low: number; high: number };

/** The pyroxene planner's recruitment plan check, as the planner screen calculates it. */
export type MemberSnapshotRecruitmentCheck =
  | { status: "input_required" }
  | { status: "failed" }
  | {
      status: "available";
      resourcesInputAt: string;
      events: Array<{
        plannerEventUid: string;
        eventName: string;
        startAt: string;
        endAt: string;
        basis: "average" | "average_pity" | "ceil" | "manual";
        pulls: number;
        pullRange: MemberSnapshotRange | null;
        freePulls: number;
        pyroxeneBefore: number;
        pyroxeneBeforeRange: MemberSnapshotRange | null;
        spent: { pyroxene: number; oneTimeTicket: number; tenTimeTicket: number };
        pyroxeneAfter: number;
        pyroxeneAfterRange: MemberSnapshotRange | null;
        shortfall: number;
        surplus: number;
        status: "enough" | "caution" | "short";
        ownedApplied: boolean;
        targets: Array<{
          studentUid: string;
          targetTier: number;
          owned: { tier: number | null; eleph: number | null } | null;
          remainingEleph: number | null;
          copies: number;
        }>;
      }>;
    };

export type QuestionRequest = {
  question: string;
  context: QuestionContext;
  history?: HistoryMessage[];
  member?: MemberSnapshot;
  profile: Profile;
};

export const REQUEST_LIMITS = {
  questionCodePoints: 8192,
  historyMessages: 6,
  historyMessageCodePoints: 4000,
  memberSnapshotBytes: 131072,
} as const;

export type AnswerStatus = "answered" | "needs_clarification" | "insufficient_evidence";
export type SourceKind = "knowledge" | "student" | "schedule" | "raid_stats" | "member" | "content";
export type SourceSubject = { type: "student"; uid: string } | { type: "raid_boss"; boss: string };
export type AnswerSource = { sourceId: string; kind: SourceKind; label: string; subject?: SourceSubject };
export type QuestionRunEvent =
  | {
      type: "tool_started";
      callId: string;
      round: number;
      toolName: string;
      target: string | null;
      subject?: SourceSubject;
    }
  | { type: "tool_completed"; callId: string; round: number; toolName: string; ok: boolean; sources: AnswerSource[] };

export function parseSourceSubject(value: unknown): SourceSubject | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const subject = value as Record<string, unknown>;
  if (Object.keys(subject).length !== 2) return undefined;
  if (subject.type === "student" && typeof subject.uid === "string" && subject.uid.trim() !== "") {
    return { type: "student", uid: subject.uid };
  }
  if (subject.type === "raid_boss" && typeof subject.boss === "string" && subject.boss.trim() !== "") {
    return { type: "raid_boss", boss: subject.boss };
  }
  return undefined;
}

export type AnswerBlock =
  | { type: "plaintext"; text: string }
  | { type: "markdown"; text: string; html?: string }
  | {
      type: "bar_chart";
      title: string;
      unit: "percent" | "fraction" | "count" | "none";
      categories: string[];
      series: AnswerChartSeries[];
    };
/** A points chart has one unnamed series whose bars each come from a different source. */
export type AnswerChartSeries =
  | { name: string; values: Array<number | null>; sourceId: string; subject?: SourceSubject }
  | { name: null; values: Array<number | null>; sourceIds: string[] };
/** A MolluLog page the answer leads to, in display order (AL-1S docs/contracts.md). This app owns its address and text. */
export type AnswerLink =
  | { type: "student"; uid: string; name: string; view: "profile" | "statistics" }
  // `uid` is the event page's timeline content; `eventUid` is the BAQL event its image belongs to.
  | { type: "event"; uid: string; eventUid: string; name: string }
  | {
      type: "raid";
      raidType: string;
      seasonIndex: number;
      bossName: string;
      boss?: string;
      view: "overview" | "students" | "combos";
    }
  | { type: "page"; page: "recruit_recommendation" | "pyroxene_planner" | "student_growth_planner" | "futures" | "raids" };
/** `links` is absent when the answer leads nowhere, and on answers stored before links existed. */
export type Answer = {
  text: string;
  blocks: AnswerBlock[];
  sources: AnswerSource[];
  limitations: string[];
  links?: AnswerLink[];
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const linkPages = new Set<string>([
  "recruit_recommendation",
  "pyroxene_planner",
  "student_growth_planner",
  "futures",
  "raids",
]);

function parseAnswerLink(value: unknown): AnswerLink | null {
  const link = record(value);
  if (!link) return null;
  const text = (field: unknown): field is string => typeof field === "string" && field.trim() !== "";
  if (link.type === "student" && text(link.uid) && text(link.name)) {
    return {
      type: "student",
      uid: link.uid,
      name: link.name,
      view: link.view === "statistics" ? "statistics" : "profile",
    };
  }
  if (link.type === "event" && text(link.uid) && text(link.eventUid) && text(link.name)) {
    return { type: "event", uid: link.uid, eventUid: link.eventUid, name: link.name };
  }
  if (link.type === "raid" && text(link.raidType) && Number.isSafeInteger(link.seasonIndex) && text(link.bossName)) {
    return {
      type: "raid",
      raidType: link.raidType,
      seasonIndex: link.seasonIndex as number,
      bossName: link.bossName,
      ...(text(link.boss) ? { boss: link.boss } : {}),
      view: link.view === "students" || link.view === "combos" ? link.view : "overview",
    };
  }
  if (link.type === "page" && text(link.page) && linkPages.has(link.page)) {
    return { type: "page", page: link.page as Extract<AnswerLink, { type: "page" }>["page"] };
  }
  return null;
}

/**
 * The `links` field of an answer. A link this app cannot open is left out: AL-1S and this app deploy apart, and a new
 * kind of link must not make the answer unreadable.
 */
export function parseAnswerLinks(value: unknown): { links?: AnswerLink[] } {
  const links = (Array.isArray(value) ? value : []).flatMap((item) => parseAnswerLink(item) ?? []);
  return links.length === 0 ? {} : { links };
}

export function parseAnswerBlocks(value: unknown, fallbackText: string): AnswerBlock[] {
  if (!Array.isArray(value)) return [{ type: "plaintext", text: fallbackText }];
  const blocks = value.flatMap((candidate): AnswerBlock[] => {
    const block = record(candidate);
    if (block?.type === "markdown" && typeof block.text === "string") return [{ type: "markdown", text: block.text }];
    if (block?.type !== "bar_chart") return [];
    const categories = block.categories;
    const seriesInput = block.series;
    if (
      typeof block.title !== "string" ||
      !block.title.trim() ||
      !["percent", "fraction", "count", "none"].includes(String(block.unit)) ||
      !Array.isArray(categories) ||
      categories.length < 1 ||
      categories.length > 8 ||
      !categories.every((item) => typeof item === "string" && item.trim() !== "") ||
      new Set(categories).size !== categories.length ||
      !Array.isArray(seriesInput) ||
      seriesInput.length < 1 ||
      seriesInput.length > 3
    )
      return [];
    const unit = block.unit as "percent" | "fraction" | "count" | "none";
    const series = seriesInput.flatMap((candidateSeries): AnswerChartSeries[] => {
      const item = record(candidateSeries);
      if (
        !item ||
        !Array.isArray(item.values) ||
        item.values.length !== categories.length ||
        !item.values.every(
          (value) =>
            value === null ||
            (typeof value === "number" &&
              Number.isFinite(value) &&
              (unit === "percent"
                ? value >= 0 && value <= 100
                : unit === "fraction"
                  ? value >= 0 && value <= 1
                  : true)),
        )
      )
        return [];
      const values = item.values as Array<number | null>;
      if (item.name === null) {
        const sourceIds = item.sourceIds;
        if (
          seriesInput.length !== 1 ||
          !Array.isArray(sourceIds) ||
          sourceIds.length < 1 ||
          !sourceIds.every((sourceId) => typeof sourceId === "string" && sourceId.trim() !== "")
        )
          return [];
        return [{ name: null, values, sourceIds: sourceIds as string[] }];
      }
      if (
        typeof item.name !== "string" ||
        !item.name.trim() ||
        typeof item.sourceId !== "string" ||
        !item.sourceId.trim()
      )
        return [];
      const subject = item.subject === undefined ? undefined : parseSourceSubject(item.subject);
      return [{ name: item.name, sourceId: item.sourceId, values, ...(subject ? { subject } : {}) }];
    });
    if (series.length !== seriesInput.length) return [];
    return [{ type: "bar_chart", title: block.title, unit, categories: categories as string[], series }];
  });
  return blocks.length > 0 ? blocks : [{ type: "plaintext", text: fallbackText }];
}
export type FailureCode =
  | "invalid_request"
  | "provider_failure"
  | "budget_exhausted"
  | "timeout"
  | "validation_failed"
  | "internal_error";
export type ToolErrorCode = "invalid_arguments" | "source_unavailable" | "tool_failure";
export type RunUsage = {
  modelCalls: number;
  toolCalls: number;
  uncachedInputTokens: number;
  cacheReadInputTokens: number;
  cacheWriteInputTokens: number;
  outputTokens: number;
  costUsd: number;
  complete: boolean;
};
export type RunInfo = {
  runId: string;
  provider: string;
  model: string;
  promptVersion: string;
  artifactHash: string;
  usage: RunUsage;
  answerBlockMetrics?: {
    chartBlocksChecked: number;
    chartBlocksPassed: number;
    chartBlocksDropped: number;
    chartRewriteCount: number;
    unsupportedMarkdownCount: number;
  };
};
export type SourceRecord = {
  sourceId: string;
  toolName: string;
  arguments: JsonValue;
  kind: SourceKind;
  label: string;
  subject?: SourceSubject;
  facts: JsonValue;
  modelView: JsonValue;
  retrievedAt: string;
  scope: { region?: string; asOf?: string };
};
export type QuestionRunResult =
  | { status: AnswerStatus; answer: Answer; run: RunInfo; sourceRecords?: SourceRecord[] }
  | { status: "failed"; error: { code: FailureCode }; run: RunInfo };
