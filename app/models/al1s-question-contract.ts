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

/** A student of a ranked record's party. `weaponTier` 0 is no unique weapon; the total tier is `studentTier + weaponTier`. */
export type AnswerPartyStudent = {
  uid: string;
  // Null when AL-1S could not confirm the name.
  name: string | null;
  studentTier: number;
  weaponTier: number;
  isAssist: boolean;
};
/** A student condition of a record lookup. A null tier leaves it unrestricted; a weapon tier implies studentTier 5. */
export type AnswerPartyCondition = { uid: string; studentTier: number | null; weaponTier: number | null };
export type AnswerPartyLookup =
  | { type: "rank" }
  | { type: "score_range"; scoreGte: number; scoreLt: number }
  | { type: "student_filter"; include: AnswerPartyCondition[]; exclude: AnswerPartyCondition[] };
/** The ranks screen of a Korean-server season that shows the records the answer was written from. */
export type AnswerPartyPage = { raidType: string; seasonIndex: number; defenseType: string; lookup: AnswerPartyLookup };
/**
 * A student named in a markdown block. `start` and `end` (exclusive) are UTF-16 offsets into the block's text, which
 * keeps the words as written there; `name` is the full official name.
 */
export type AnswerStudentMention = { start: number; end: number; uid: string; name: string };
/** A student of a popular formation. */
export type AnswerComboStudent = { uid: string; name: string | null };
/** The Korean-server season whose ranks screen lists the records of a popular formation. */
export type AnswerComboPage = { raidType: string; seasonIndex: number; defenseType: string };
export type AnswerBlock =
  | { type: "plaintext"; text: string }
  | { type: "markdown"; text: string; students?: AnswerStudentMention[]; html?: string }
  | {
      type: "bar_chart";
      title: string;
      unit: "percent" | "fraction" | "count" | "none";
      categories: string[];
      series: AnswerChartSeries[];
      // The student each category names, in the order of `categories`.
      categoryStudents?: Array<string | null>;
    }
  | {
      type: "raid_party";
      sourceId: string;
      rank: number;
      score: number;
      boss?: string;
      parties: Array<Array<AnswerPartyStudent | null>>;
      page?: AnswerPartyPage;
    }
  | {
      type: "raid_combo";
      sourceId: string;
      // 1 is the most used formation.
      place: number;
      count: number;
      sampleSize: number;
      maxRank: number;
      maxScore: number;
      // Set when the lookup was for one difficulty.
      difficulty?: string;
      boss?: string;
      parties: Array<Array<AnswerComboStudent | null>>;
      page?: AnswerComboPage;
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

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function integerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function parsePartyStudent(value: unknown): AnswerPartyStudent | null {
  const student = record(value);
  if (
    !student ||
    !nonEmptyString(student.uid) ||
    (student.name !== null && !nonEmptyString(student.name)) ||
    !integerIn(student.studentTier, 1, 5) ||
    !integerIn(student.weaponTier, 0, 4) ||
    // A unique weapon is the 5-star's: any other pair has no total tier.
    (student.weaponTier > 0 && student.studentTier !== 5) ||
    typeof student.isAssist !== "boolean"
  )
    return null;
  return {
    uid: student.uid,
    name: student.name,
    studentTier: student.studentTier,
    weaponTier: student.weaponTier,
    isAssist: student.isAssist,
  };
}

function parsePartyCondition(value: unknown): AnswerPartyCondition | null {
  const condition = record(value);
  if (!condition || !nonEmptyString(condition.uid)) return null;
  const { studentTier, weaponTier } = condition;
  if (studentTier !== null && !integerIn(studentTier, 1, 5)) return null;
  if (weaponTier !== null && !integerIn(weaponTier, 1, 4)) return null;
  if (weaponTier !== null && studentTier !== null && studentTier !== 5) return null;
  return { uid: condition.uid, studentTier, weaponTier } as AnswerPartyCondition;
}

function parsePartyConditions(value: unknown): AnswerPartyCondition[] | null {
  if (!Array.isArray(value)) return null;
  const conditions = value.map(parsePartyCondition);
  return conditions.every((condition): condition is AnswerPartyCondition => condition !== null) ? conditions : null;
}

function parsePartyLookup(value: unknown): AnswerPartyLookup | null {
  const lookup = record(value);
  if (!lookup) return null;
  if (lookup.type === "rank") return { type: "rank" };
  if (lookup.type === "score_range") {
    const { scoreGte, scoreLt } = lookup;
    return integerIn(scoreGte, 0, Number.MAX_SAFE_INTEGER) && integerIn(scoreLt, 0, Number.MAX_SAFE_INTEGER) && scoreLt > scoreGte
      ? { type: "score_range", scoreGte, scoreLt }
      : null;
  }
  if (lookup.type === "student_filter") {
    const include = parsePartyConditions(lookup.include);
    const exclude = parsePartyConditions(lookup.exclude);
    return include && exclude && include.length + exclude.length > 0 ? { type: "student_filter", include, exclude } : null;
  }
  return null;
}

// A card's parties, or null when a slot cannot be read or no slot has a student: a formation with a hole is not the
// formation the answer is about.
function parseParties<T>(value: unknown, parseStudent: (slot: unknown) => T | null): Array<Array<T | null>> | null {
  if (!Array.isArray(value) || value.length < 1) return null;
  const parties: Array<Array<T | null>> = [];
  for (const party of value) {
    if (!Array.isArray(party)) return null;
    const slots: Array<T | null> = [];
    for (const slot of party) {
      const student = slot === null ? null : parseStudent(slot);
      if (slot !== null && student === null) return null;
      slots.push(student);
    }
    parties.push(slots);
  }
  return parties.some((party) => party.some((slot) => slot !== null)) ? parties : null;
}

// The page is only the card's button, so a page this app cannot read leaves the card without it.
function parsePartyPage(value: unknown): AnswerPartyPage | null {
  const page = record(value);
  if (!page || !nonEmptyString(page.raidType) || !integerIn(page.seasonIndex, 1, Number.MAX_SAFE_INTEGER) || !nonEmptyString(page.defenseType))
    return null;
  const lookup = parsePartyLookup(page.lookup);
  return lookup ? { raidType: page.raidType, seasonIndex: page.seasonIndex, defenseType: page.defenseType, lookup } : null;
}

function parseRaidPartyBlock(block: Record<string, unknown>): AnswerBlock | null {
  if (
    !nonEmptyString(block.sourceId) ||
    !integerIn(block.rank, 1, Number.MAX_SAFE_INTEGER) ||
    !integerIn(block.score, 0, Number.MAX_SAFE_INTEGER)
  )
    return null;
  const parties = parseParties(block.parties, parsePartyStudent);
  if (!parties) return null;
  const page = block.page === undefined ? null : parsePartyPage(block.page);
  return {
    type: "raid_party",
    sourceId: block.sourceId,
    rank: block.rank,
    score: block.score,
    ...(nonEmptyString(block.boss) ? { boss: block.boss } : {}),
    parties,
    ...(page ? { page } : {}),
  };
}

function parseComboStudent(value: unknown): AnswerComboStudent | null {
  const student = record(value);
  if (!student || !nonEmptyString(student.uid) || (student.name !== null && !nonEmptyString(student.name))) return null;
  return { uid: student.uid, name: student.name };
}

// As with a raid party card's page, a page this app cannot read only takes the button away.
function parseComboPage(value: unknown): AnswerComboPage | null {
  const page = record(value);
  if (!page || !nonEmptyString(page.raidType) || !integerIn(page.seasonIndex, 1, Number.MAX_SAFE_INTEGER) || !nonEmptyString(page.defenseType))
    return null;
  return { raidType: page.raidType, seasonIndex: page.seasonIndex, defenseType: page.defenseType };
}

function parseRaidComboBlock(block: Record<string, unknown>): AnswerBlock | null {
  if (
    !nonEmptyString(block.sourceId) ||
    !integerIn(block.place, 1, Number.MAX_SAFE_INTEGER) ||
    !integerIn(block.sampleSize, 1, Number.MAX_SAFE_INTEGER) ||
    !integerIn(block.count, 0, block.sampleSize) ||
    !integerIn(block.maxRank, 1, Number.MAX_SAFE_INTEGER) ||
    !integerIn(block.maxScore, 0, Number.MAX_SAFE_INTEGER)
  )
    return null;
  const parties = parseParties(block.parties, parseComboStudent);
  if (!parties) return null;
  const page = block.page === undefined ? null : parseComboPage(block.page);
  return {
    type: "raid_combo",
    sourceId: block.sourceId,
    place: block.place,
    count: block.count,
    sampleSize: block.sampleSize,
    maxRank: block.maxRank,
    maxScore: block.maxScore,
    ...(nonEmptyString(block.difficulty) ? { difficulty: block.difficulty } : {}),
    ...(nonEmptyString(block.boss) ? { boss: block.boss } : {}),
    parties,
    ...(page ? { page } : {}),
  };
}

// Mentions are ascending and do not overlap; one that breaks this, leaves the text or cannot be read is left out, and
// its words stay plain.
function parseStudentMentions(value: unknown, text: string): { students?: AnswerStudentMention[] } {
  const students: AnswerStudentMention[] = [];
  for (const candidate of Array.isArray(value) ? value : []) {
    const mention = record(candidate);
    if (
      !mention ||
      !integerIn(mention.start, students.at(-1)?.end ?? 0, text.length) ||
      !integerIn(mention.end, mention.start + 1, text.length) ||
      !nonEmptyString(mention.uid) ||
      !nonEmptyString(mention.name)
    )
      continue;
    students.push({ start: mention.start, end: mention.end, uid: mention.uid, name: mention.name });
  }
  return students.length === 0 ? {} : { students };
}

// Students that do not line up with the categories could put a face beside the wrong name, so the field is left out.
function parseCategoryStudents(value: unknown, categoryCount: number): { categoryStudents?: Array<string | null> } {
  if (!Array.isArray(value) || value.length !== categoryCount) return {};
  const students = value.map((uid) => (nonEmptyString(uid) ? uid : null));
  return students.some((uid) => uid !== null) ? { categoryStudents: students } : {};
}

export function parseAnswerBlocks(value: unknown, fallbackText: string): AnswerBlock[] {
  if (!Array.isArray(value)) return [{ type: "plaintext", text: fallbackText }];
  const blocks = value.flatMap((candidate): AnswerBlock[] => {
    const block = record(candidate);
    if (block?.type === "markdown" && typeof block.text === "string")
      return [{ type: "markdown", text: block.text, ...parseStudentMentions(block.students, block.text) }];
    if (block?.type === "raid_party" || block?.type === "raid_combo") {
      const card = block.type === "raid_party" ? parseRaidPartyBlock(block) : parseRaidComboBlock(block);
      return card ? [card] : [];
    }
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
    return [
      {
        type: "bar_chart",
        title: block.title,
        unit,
        categories: categories as string[],
        series,
        ...parseCategoryStudents(block.categoryStudents, categories.length),
      },
    ];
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
