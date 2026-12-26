import { getExSkillLevelError } from "~/domain/student-skill-configuration";
import { readStudentExSkillCaps } from "~/models/student";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { nanoid } from "nanoid/non-secure";
import {
  pgGrowthResourceInventoryTable,
  pgRecruitedStudentsTable,
  pgRelationshipLevelsTable,
  pgStudentGrowthTable,
  pgStudentStatesTable,
  pgStudentTargetsTable,
  pgSyncDraftEntriesTable,
  pgSyncDraftsTable,
} from "~/db/postgres/schema";
import {
  patchCanonicalRelationship,
  patchCanonicalStudentState,
  patchCanonicalStudentTarget,
  type StudentStateRequestMode,
  type StudentStateTransaction,
  withStudentStateProjection,
} from "~/db/postgres/student-state-projection";
import { assertAbilityReleaseAvailable, assertWeaponLevelRange } from "~/domain/student-growth-state";
import {
  isStudentStateDraftFieldProvided,
  mergeStudentStateDraftValueForUpdate,
  parseStudentStateDraftValue,
  type StudentStateCurrentComparisonValue,
  type StudentStateDraftValue,
  type StudentStateTargetComparisonValue,
  studentStateCurrentFields,
  studentStateTargetFields,
} from "~/domain/student-state";
import { StudentStateMergeConflictError, SyncDraftStudentStateValidationError } from "~/domain/student-state-errors";
import { withPostgresClient } from "~/lib/postgres.server";

const PG_WRITE_CHUNK_SIZE = 500;
const PG_IN_QUERY_CHUNK_SIZE = 500;
type SyncDraftDb = StudentStateTransaction;

export type SyncDraftStudentStateMetadata = { initialTier: number; hasGear: boolean };
export type ApplySyncDraftOptions = {
  studentStateMetadataByKey?: Record<string, SyncDraftStudentStateMetadata>;
  mergeReviewedStudentState: boolean;
  /** Reviewed entries saved in the same transaction as the apply, so a rejected apply leaves the draft unchanged. */
  entryUpdates?: SyncDraftEntryUpdateInput[];
  /** The semantics the reviewing page rendered with; a student-state apply is rejected when it no longer matches. */
  studentStateRequestMode?: StudentStateRequestMode | null;
  /**
   * Entry keys (a student or item id) to apply. The whole draft still becomes applied, and the entries left out are
   * discarded: they are not written and no history is recorded for them. Omit it to apply every entry.
   */
  selectedEntryKeys?: string[];
};

export const syncDraftsTable = pgSyncDraftsTable;
export const syncDraftEntriesTable = pgSyncDraftEntriesTable;

export type SyncDraftSource = "connect" | "web" | "first_party_ocr";
export type SyncDraftType = "item_inventory" | "student_tier" | "student_state";
export type SyncDraftStatus = "pending" | "applied" | "discarded" | "expired";

export type SyncDraftEntry = {
  uid: string;
  draftUid: string;
  entryKey: string;
  value: number;
  valueJson: string | null;
  meta: string | null;
  createdAt: string;
};

export type SyncDraftSummary = {
  uid: string;
  userId: number;
  apiKeyUid: string | null;
  source: SyncDraftSource;
  sourceRef: string | null;
  type: SyncDraftType;
  status: SyncDraftStatus;
  toolName: string | null;
  toolVersion: string | null;
  catalogVersion: string | null;
  createdAt: string;
  updatedAt: string;
  appliedAt: string | null;
  expiresAt: string | null;
};

export type SyncDraft = SyncDraftSummary & { entries: SyncDraftEntry[] };

export type SyncDraftEntryUpdateInput = {
  entryKey: string;
  value: unknown;
  valueJson?: string | null;
};

export type SyncDraftCreateInput = {
  source: SyncDraftSource;
  sourceRef?: string | null;
  type: SyncDraftType;
  toolName?: string | null;
  toolVersion?: string | null;
  catalogVersion?: string | null;
  expiresAt?: string | null;
  entries: Array<SyncDraftEntryUpdateInput & { meta?: unknown }>;
};

function toExpiresAtDate(expiresAt: string | null | undefined): Date | null {
  if (expiresAt == null) return null;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) throw new Error("변경안 만료 시각을 확인할 수 없어요");
  return date;
}

function toIso(value: Date | string | null): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : value;
}

/**
 * Wraps unexpected PostgreSQL/Hyperdrive failures from sync draft persistence
 * so callers can separate them from user-facing validation errors, which stay
 * plain errors and are safe to show verbatim.
 */
export class SyncDraftPersistenceError extends Error {
  override readonly name = "SyncDraftPersistenceError";
}

/** The draft does not exist for this user. */
export class SyncDraftNotFoundError extends Error {
  override readonly name = "SyncDraftNotFoundError";
  constructor() {
    super("Draft를 찾을 수 없어요");
  }
}

/** The draft was already applied, discarded or expired. */
export class SyncDraftAlreadyProcessedError extends Error {
  override readonly name = "SyncDraftAlreadyProcessedError";
  constructor() {
    super("이미 처리된 Draft예요");
  }
}

/** The submitted selection is empty, repeats a key, or names an entry the draft does not have. */
export class SyncDraftSelectionError extends Error {
  override readonly name = "SyncDraftSelectionError";
}

export function toSyncDraftSource(source: string): SyncDraftSource {
  if (source === "connect" || source === "web" || source === "first_party_ocr") return source;
  throw new Error(`알 수 없는 변경안 source예요: ${source}`);
}

export function toSyncDraftType(type: string): SyncDraftType {
  if (type === "item_inventory" || type === "student_tier" || type === "student_state") return type;
  throw new Error(`알 수 없는 변경안 type이에요: ${type}`);
}

export function toSyncDraftStatus(status: string): SyncDraftStatus {
  if (status === "pending" || status === "applied" || status === "discarded" || status === "expired") return status;
  throw new Error(`알 수 없는 변경안 status예요: ${status}`);
}

export function toSyncDraftEntryModel(entry: typeof syncDraftEntriesTable.$inferSelect): SyncDraftEntry {
  return {
    uid: entry.uid,
    draftUid: entry.draftUid,
    entryKey: entry.entryKey,
    value: entry.value,
    valueJson: entry.valueJson,
    meta: entry.meta,
    createdAt: toIso(entry.createdAt) ?? "",
  };
}

export function toSyncDraftSummaryModel(draft: typeof syncDraftsTable.$inferSelect): SyncDraftSummary {
  return {
    uid: draft.uid,
    userId: draft.userId,
    apiKeyUid: draft.apiKeyUid,
    source: toSyncDraftSource(draft.source),
    sourceRef: draft.sourceRef,
    type: toSyncDraftType(draft.type),
    status: toSyncDraftStatus(draft.status),
    toolName: draft.toolName,
    toolVersion: draft.toolVersion,
    catalogVersion: draft.catalogVersion,
    createdAt: toIso(draft.createdAt) ?? "",
    updatedAt: toIso(draft.updatedAt) ?? "",
    appliedAt: toIso(draft.appliedAt),
    expiresAt: toIso(draft.expiresAt),
  };
}

export function toSyncDraftModel(
  draft: typeof syncDraftsTable.$inferSelect,
  entries: (typeof syncDraftEntriesTable.$inferSelect)[],
): SyncDraft {
  return { ...toSyncDraftSummaryModel(draft), entries: entries.map(toSyncDraftEntryModel) };
}

export function normalizeSyncDraftEntryValue(type: SyncDraftType, value: unknown): number {
  return type === "student_tier" || type === "student_state"
    ? normalizeStudentTierValue(value)
    : normalizeItemInventoryValue(value);
}

export async function getSyncDraft(env: Env, userId: number, uid: string): Promise<SyncDraft | null> {
  return withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    const [draft] = await db
      .select()
      .from(syncDraftsTable)
      .where(and(eq(syncDraftsTable.uid, uid), eq(syncDraftsTable.userId, userId)));
    if (!draft) return null;
    const entries = await db
      .select()
      .from(syncDraftEntriesTable)
      .where(eq(syncDraftEntriesTable.draftUid, uid))
      .orderBy(asc(syncDraftEntriesTable.id));
    return toSyncDraftModel(draft, entries);
  });
}

export async function getSyncDraftBySourceRef(
  env: Env,
  userId: number,
  source: SyncDraftSource,
  sourceRef: string,
): Promise<SyncDraftSummary | null> {
  return withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    const [draft] = await db
      .select()
      .from(syncDraftsTable)
      .where(
        and(
          eq(syncDraftsTable.userId, userId),
          eq(syncDraftsTable.source, source),
          eq(syncDraftsTable.sourceRef, sourceRef),
        ),
      );
    return draft ? toSyncDraftSummaryModel(draft) : null;
  });
}

export async function listSyncDraftsBySourceRefs(
  env: Env,
  userId: number,
  source: SyncDraftSource,
  sourceRefs: string[],
): Promise<Record<string, SyncDraftSummary>> {
  const uniqueSourceRefs = [...new Set(sourceRefs)];
  if (uniqueSourceRefs.length === 0) return {};

  return withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    const drafts: (typeof syncDraftsTable.$inferSelect)[] = [];
    for (let offset = 0; offset < uniqueSourceRefs.length; offset += PG_IN_QUERY_CHUNK_SIZE) {
      drafts.push(
        ...(await db
          .select()
          .from(syncDraftsTable)
          .where(
            and(
              eq(syncDraftsTable.userId, userId),
              eq(syncDraftsTable.source, source),
              inArray(syncDraftsTable.sourceRef, uniqueSourceRefs.slice(offset, offset + PG_IN_QUERY_CHUNK_SIZE)),
            ),
          )),
      );
    }
    return Object.fromEntries(
      drafts.flatMap((draft) => (draft.sourceRef ? [[draft.sourceRef, toSyncDraftSummaryModel(draft)]] : [])),
    );
  });
}

export async function listPendingSyncDrafts(env: Env, userId: number): Promise<SyncDraftSummary[]> {
  return withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    const drafts = await db
      .select()
      .from(syncDraftsTable)
      .where(and(eq(syncDraftsTable.userId, userId), eq(syncDraftsTable.status, "pending")))
      .orderBy(desc(syncDraftsTable.createdAt));
    return drafts.map(toSyncDraftSummaryModel);
  });
}

export async function createSyncDraft(env: Env, userId: number, input: SyncDraftCreateInput): Promise<string> {
  const entries = normalizeSyncDraftEntryUpdates(input.type, input.entries);
  if (entries.length === 0) throw new Error("변경된 항목이 없어요");
  const metaByEntryKey = new Map(
    input.entries.map((entry) => [entry.entryKey.trim(), entry.meta == null ? null : JSON.stringify(entry.meta)]),
  );
  const draftUid = nanoid(12);

  try {
    await withPostgresClient(env, async (client) => {
      const db = drizzle(client);
      await db.transaction(async (tx) => {
        await tx.insert(syncDraftsTable).values({
          uid: draftUid,
          userId,
          source: input.source,
          sourceRef: input.sourceRef ?? null,
          type: input.type,
          status: "pending",
          toolName: input.toolName ?? null,
          toolVersion: input.toolVersion ?? null,
          catalogVersion: input.catalogVersion ?? null,
          expiresAt: toExpiresAtDate(input.expiresAt),
        });
        for (let offset = 0; offset < entries.length; offset += PG_WRITE_CHUNK_SIZE) {
          const chunk = entries.slice(offset, offset + PG_WRITE_CHUNK_SIZE);
          await tx.insert(syncDraftEntriesTable).values(
            chunk.map((entry) => ({
              uid: nanoid(8),
              draftUid,
              entryKey: entry.entryKey,
              value: entry.value,
              valueJson: entry.valueJson,
              meta: metaByEntryKey.get(entry.entryKey) ?? null,
            })),
          );
        }
      });
    });
  } catch (error) {
    throw new SyncDraftPersistenceError("PostgreSQL sync draft persistence failed", { cause: error });
  }
  return draftUid;
}

export async function createAndApplySyncDraft(
  env: Env,
  userId: number,
  input: SyncDraftCreateInput & { sourceRef: string },
): Promise<{ draft: SyncDraftSummary; alreadyApplied: boolean }> {
  const entries = normalizeSyncDraftEntryUpdates(input.type, input.entries);
  if (entries.length === 0) throw new Error("변경된 항목이 없어요");
  const metaByEntryKey = new Map(
    input.entries.map((entry) => [entry.entryKey.trim(), entry.meta == null ? null : JSON.stringify(entry.meta)]),
  );
  const draftUid = nanoid(12);

  try {
    const result = await withPostgresClient(env, async (client) => {
      const db = drizzle(client);
      return db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(syncDraftsTable)
          .where(
            and(
              eq(syncDraftsTable.userId, userId),
              eq(syncDraftsTable.source, input.source),
              eq(syncDraftsTable.sourceRef, input.sourceRef),
            ),
          )
          .for("update");
        if (existing[0]) {
          const summary = toSyncDraftSummaryModel(existing[0]);
          if (summary.status === "applied") return { draft: summary, alreadyApplied: true };
          throw new Error("이미 처리 중인 인식 결과예요");
        }

        await tx.insert(syncDraftsTable).values({
          uid: draftUid,
          userId,
          source: input.source,
          sourceRef: input.sourceRef,
          type: input.type,
          status: "pending",
          toolName: input.toolName ?? null,
          toolVersion: input.toolVersion ?? null,
          catalogVersion: input.catalogVersion ?? null,
          expiresAt: toExpiresAtDate(input.expiresAt),
        });
        for (let offset = 0; offset < entries.length; offset += PG_WRITE_CHUNK_SIZE) {
          const chunk = entries.slice(offset, offset + PG_WRITE_CHUNK_SIZE);
          await tx.insert(syncDraftEntriesTable).values(
            chunk.map((entry) => ({
              uid: nanoid(8),
              draftUid,
              entryKey: entry.entryKey,
              value: entry.value,
              valueJson: entry.valueJson,
              meta: metaByEntryKey.get(entry.entryKey) ?? null,
            })),
          );
        }
        const appliedEntries =
          input.type === "student_state"
            ? entries.map((entry) => ({ entryKey: entry.entryKey, value: parseStudentStateDraftValue(entry) }))
            : entries;
        await applyEntries(env, tx, userId, input.type, appliedEntries, {
          preserveNullStudentStateFields: input.source === "first_party_ocr",
          sourceRef: draftUid,
          source: input.source,
        });
        const now = new Date();
        await tx
          .update(syncDraftsTable)
          .set({ status: "applied", updatedAt: now, appliedAt: now })
          .where(and(eq(syncDraftsTable.uid, draftUid), eq(syncDraftsTable.userId, userId)));
        const [saved] = await tx.select().from(syncDraftsTable).where(eq(syncDraftsTable.uid, draftUid));
        if (!saved) throw new Error("인식 결과를 반영하지 못했어요");
        return { draft: toSyncDraftSummaryModel(saved), alreadyApplied: false };
      });
    });
    return result;
  } catch (error) {
    const concurrent = await getSyncDraftBySourceRef(env, userId, input.source, input.sourceRef);
    if (concurrent?.status === "applied") return { draft: concurrent, alreadyApplied: true };
    throw error;
  }
}

export async function getSyncDraftEntryCounts(env: Env, draftUids: string[]): Promise<Record<string, number>> {
  const uniqueDraftUids = [...new Set(draftUids)];
  if (uniqueDraftUids.length === 0) return {};
  return withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    const rows = await db
      .select({ draftUid: syncDraftEntriesTable.draftUid, entryCount: sql<number>`count(*)` })
      .from(syncDraftEntriesTable)
      .where(inArray(syncDraftEntriesTable.draftUid, uniqueDraftUids))
      .groupBy(syncDraftEntriesTable.draftUid);
    return Object.fromEntries(rows.map((row) => [row.draftUid, Number(row.entryCount)]));
  });
}

export async function updateSyncDraftEntries(
  env: Env,
  userId: number,
  draftUid: string,
  entries: SyncDraftEntryUpdateInput[],
) {
  await withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    await db.transaction(async (tx) => {
      const draft = await getPendingOwnedSyncDraftFromDb(tx, userId, draftUid, true);
      await writeSyncDraftEntryUpdates(tx, draft, entries);
    });
  });
}

async function writeSyncDraftEntryUpdates(
  db: SyncDraftDb,
  draft: SyncDraft,
  entries: SyncDraftEntryUpdateInput[],
  selection: Set<string> | null = null,
) {
  const normalizedEntries = normalizeSyncDraftEntryUpdates(draft.type, entries);
  assertEntryKeysMatchDraft(
    selection ? draft.entries.filter((entry) => selection.has(entry.entryKey)) : draft.entries,
    normalizedEntries,
  );
  const now = new Date();
  for (let offset = 0; offset < normalizedEntries.length; offset += PG_WRITE_CHUNK_SIZE) {
    const chunk = normalizedEntries.slice(offset, offset + PG_WRITE_CHUNK_SIZE);
    const values = sql.join(
      chunk.map((entry) => sql`(${entry.entryKey}::text, ${entry.value}::integer, ${entry.valueJson}::text)`),
      sql`, `,
    );
    await db.execute(sql`
      UPDATE ${syncDraftEntriesTable} AS entries
      SET "value" = incoming."value",
          "value_json" = incoming."value_json",
          "updated_at" = ${now}
      FROM (VALUES ${values}) AS incoming("entry_key", "value", "value_json")
      WHERE entries."draft_uid" = ${draft.uid}
        AND entries."entry_key" = incoming."entry_key"
    `);
  }
  await db.update(syncDraftsTable).set({ updatedAt: now }).where(eq(syncDraftsTable.uid, draft.uid));
}

export async function applySyncDraft(
  env: Env,
  userId: number,
  draftUid: string,
  options: ApplySyncDraftOptions = { mergeReviewedStudentState: false },
) {
  await withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    await db.transaction(async (tx) => {
      let draft = await getPendingOwnedSyncDraftFromDb(tx, userId, draftUid, true);
      const selection = options.selectedEntryKeys ? resolveSyncDraftSelection(draft, options.selectedEntryKeys) : null;
      if (options.entryUpdates) {
        await writeSyncDraftEntryUpdates(tx, draft, options.entryUpdates, selection);
        draft = await getPendingOwnedSyncDraftFromDb(tx, userId, draftUid, false);
      }
      const appliedDraftEntries = selection
        ? draft.entries.filter((entry) => selection.has(entry.entryKey))
        : draft.entries;
      const normalizedEntries =
        draft.type === "student_state"
          ? parseStudentStateDraftEntries(appliedDraftEntries)
          : normalizeSyncDraftEntryUpdates(draft.type, appliedDraftEntries);
      await applyEntries(env, tx, userId, draft.type, normalizedEntries, {
        preserveNullStudentStateFields: draft.source === "first_party_ocr",
        sourceRef: draftUid,
        source: draft.source,
        mergeReviewedStudentState: options.mergeReviewedStudentState,
        studentStateMetadataByKey: options.studentStateMetadataByKey,
        studentStateRequestMode: options.studentStateRequestMode ?? null,
      });
      const now = new Date();
      await tx
        .update(syncDraftsTable)
        .set({ status: "applied", updatedAt: now, appliedAt: now })
        .where(and(eq(syncDraftsTable.uid, draftUid), eq(syncDraftsTable.userId, userId)));
    });
  });
}

/** Validates a selection against the draft's own entries and returns it as a set. */
function resolveSyncDraftSelection(draft: SyncDraft, selectedEntryKeys: string[]): Set<string> {
  const selection = new Set<string>();
  const draftKeys = new Set(draft.entries.map((entry) => entry.entryKey));
  for (const rawKey of selectedEntryKeys) {
    const key = rawKey.trim();
    if (!key) throw new SyncDraftSelectionError("반영할 항목을 찾을 수 없어요");
    if (selection.has(key)) throw new SyncDraftSelectionError("중복된 반영 항목이 있어요");
    if (!draftKeys.has(key)) throw new SyncDraftSelectionError("반영할 항목이 가져온 데이터와 일치하지 않아요");
    selection.add(key);
  }
  if (selection.size === 0) throw new SyncDraftSelectionError("반영할 항목을 선택해주세요");
  return selection;
}

export async function discardSyncDraft(env: Env, userId: number, draftUid: string) {
  await withPostgresClient(env, async (client) => {
    const db = drizzle(client);
    await db.transaction(async (tx) => {
      await getPendingOwnedSyncDraftFromDb(tx, userId, draftUid, true);
      const result = await tx
        .update(syncDraftsTable)
        .set({ status: "discarded", updatedAt: new Date() })
        .where(
          and(
            eq(syncDraftsTable.uid, draftUid),
            eq(syncDraftsTable.userId, userId),
            eq(syncDraftsTable.status, "pending"),
          ),
        )
        .returning({ uid: syncDraftsTable.uid });
      if (result.length === 0) throw new SyncDraftAlreadyProcessedError();
    });
  });
}

async function getPendingOwnedSyncDraftFromDb(
  db: SyncDraftDb,
  userId: number,
  draftUid: string,
  lock: boolean,
): Promise<SyncDraft> {
  const query = db
    .select()
    .from(syncDraftsTable)
    .where(and(eq(syncDraftsTable.uid, draftUid), eq(syncDraftsTable.userId, userId)));
  const rows = lock ? await query.for("update") : await query;
  const draft = rows[0];
  if (!draft) throw new SyncDraftNotFoundError();
  if (draft.status !== "pending") throw new SyncDraftAlreadyProcessedError();
  const entries = await db
    .select()
    .from(syncDraftEntriesTable)
    .where(eq(syncDraftEntriesTable.draftUid, draftUid))
    .orderBy(asc(syncDraftEntriesTable.id));
  return toSyncDraftModel(draft, entries);
}

function normalizeSyncDraftEntryUpdates(
  type: SyncDraftType,
  entries: SyncDraftEntryUpdateInput[],
): { entryKey: string; value: number; valueJson: string | null }[] {
  const entryMap = new Map<string, { value: number; valueJson: string | null }>();
  for (const entry of entries) {
    const entryKey = entry.entryKey.trim();
    if (!entryKey) throw new Error("변경안 항목을 찾을 수 없어요");
    if (entryMap.has(entryKey)) throw new Error("중복된 변경안 항목이 있어요");
    const value = normalizeSyncDraftEntryValue(type, entry.value);
    const valueJson = type === "student_state" ? normalizeStudentStateDraftEntryJson(value, entry.valueJson) : null;
    entryMap.set(entryKey, { value, valueJson });
  }
  return [...entryMap.entries()].map(([entryKey, entry]) => ({ entryKey, ...entry }));
}

function normalizeStudentStateDraftEntryJson(value: number, valueJson: string | null | undefined): string {
  if (!valueJson) throw new Error("학생 상태 변경안 데이터를 찾을 수 없어요");
  parseStudentStateDraftValue({ value, valueJson });
  return valueJson;
}

function assertEntryKeysMatchDraft(draftEntries: SyncDraftEntry[], normalizedEntries: { entryKey: string }[]) {
  const draftKeys = draftEntries.map((entry) => entry.entryKey).sort();
  const updateKeys = normalizedEntries.map((entry) => entry.entryKey).sort();
  if (draftKeys.length !== updateKeys.length || draftKeys.some((key, index) => key !== updateKeys[index])) {
    throw new Error("저장할 항목이 변경안과 일치하지 않아요");
  }
}

async function applyEntries(
  env: Env,
  db: SyncDraftDb,
  userId: number,
  type: SyncDraftType,
  entries: Array<{ entryKey: string; value: number } | { entryKey: string; value: StudentStateDraftValue }>,
  options: {
    preserveNullStudentStateFields: boolean;
    source: SyncDraftSource;
    sourceRef?: string | null;
    mergeReviewedStudentState?: boolean;
    studentStateMetadataByKey?: Record<string, SyncDraftStudentStateMetadata>;
    studentStateRequestMode?: StudentStateRequestMode | null;
  },
) {
  if (type === "student_state") {
    const studentEntries = entries.map((entry) => ({
      entryKey: entry.entryKey,
      state: entry.value as StudentStateDraftValue,
    }));

    const entriesWithEx = studentEntries.filter(({ state }) => state.current?.skillEx != null || state.target?.targetSkillEx != null);
    if (entriesWithEx.length > 0) {
      const caps = await readStudentExSkillCaps(env);
      for (const { entryKey, state } of entriesWithEx) {
        const cap = caps.get(entryKey);
        const error = getExSkillLevelError(state.current?.skillEx, cap) ??
          getExSkillLevelError(state.target?.targetSkillEx, cap);
        if (error) throw new SyncDraftStudentStateValidationError(entryKey, error);
      }
    }
    await withStudentStateProjection(
      db,
      userId,
      studentEntries.map((entry) => entry.entryKey),
      "sync_draft",
      async (lockedTx, context) => {
        if (context.mode === "nullable") {
          await applyCanonicalStudentStateEntries(lockedTx, userId, studentEntries, {
            source: options.source,
            metadataByKey: options.studentStateMetadataByKey,
          });
          return;
        }

        const legacyEntries = options.mergeReviewedStudentState
          ? await mergeReviewedLegacyStudentStateEntries(
              lockedTx,
              userId,
              studentEntries,
              options.studentStateMetadataByKey,
            )
          : studentEntries;
        await applyStudentStateEntries(lockedTx, userId, legacyEntries, options);
      },
      options.sourceRef ?? null,
      options.studentStateRequestMode ?? null,
    );
    return;
  }
  if (type === "student_tier") {
    const recruitedEntries = entries as Array<{ entryKey: string; value: number }>;
    await withStudentStateProjection(
      db,
      userId,
      recruitedEntries.map((entry) => entry.entryKey),
      "sync_draft",
      async (lockedTx, context) => {
        if (context.mode === "nullable") {
          for (const entry of recruitedEntries) {
            const [existing] = await lockedTx
              .select({
                recruitedStudentUid: pgStudentStatesTable.recruitedStudentUid,
                recruitedAt: pgStudentStatesTable.recruitedAt,
              })
              .from(pgStudentStatesTable)
              .where(and(eq(pgStudentStatesTable.userId, userId), eq(pgStudentStatesTable.studentUid, entry.entryKey)))
              .limit(1);
            await patchCanonicalStudentState(lockedTx, userId, entry.entryKey, {
              recruitedStudentUid: existing?.recruitedStudentUid ?? nanoid(8),
              recruitedAt: existing?.recruitedAt ?? new Date().toISOString(),
              tier: Number(entry.value),
            });
          }
          return;
        }
        for (let offset = 0; offset < recruitedEntries.length; offset += PG_WRITE_CHUNK_SIZE) {
          const chunk = recruitedEntries.slice(offset, offset + PG_WRITE_CHUNK_SIZE);
          await lockedTx
            .insert(pgRecruitedStudentsTable)
            .values(
              chunk.map((entry) => ({
                uid: nanoid(8),
                userId,
                studentUid: entry.entryKey,
                tier: Number(entry.value),
              })),
            )
            .onConflictDoUpdate({
              target: [pgRecruitedStudentsTable.userId, pgRecruitedStudentsTable.studentUid],
              set: { tier: sql`excluded.tier`, updatedAt: new Date() },
            });
        }
      },
      options.sourceRef ?? null,
      null,
    );
    return;
  }
  for (let offset = 0; offset < entries.length; offset += PG_WRITE_CHUNK_SIZE) {
    const chunk = entries.slice(offset, offset + PG_WRITE_CHUNK_SIZE);
    const deletes = chunk.filter((entry) => Number(entry.value) <= 0).map((entry) => entry.entryKey);
    if (deletes.length > 0) {
      await db
        .delete(pgGrowthResourceInventoryTable)
        .where(
          and(
            eq(pgGrowthResourceInventoryTable.userId, userId),
            inArray(pgGrowthResourceInventoryTable.itemUid, deletes),
          ),
        );
    }
    const inserts = chunk.filter((entry) => Number(entry.value) > 0);
    if (inserts.length > 0) {
      await db
        .insert(pgGrowthResourceInventoryTable)
        .values(
          inserts.map((entry) => ({
            uid: nanoid(8),
            userId,
            itemUid: entry.entryKey,
            quantity: Number(entry.value),
          })),
        )
        .onConflictDoUpdate({
          target: [pgGrowthResourceInventoryTable.userId, pgGrowthResourceInventoryTable.itemUid],
          set: { quantity: sql`excluded.quantity`, updatedAt: new Date() },
        });
    }
  }
}

type StudentStateApplyEntry = {
  entryKey: string;
  state: StudentStateDraftValue;
};

async function applyStudentStateEntries(
  db: SyncDraftDb,
  userId: number,
  entries: StudentStateApplyEntry[],
  options: { preserveNullStudentStateFields: boolean; sourceRef?: string | null },
) {
  const currentStates = entries.flatMap((entry) =>
    entry.state.current ? [{ studentUid: entry.entryKey, state: entry.state.current }] : [],
  );
  const targetGrowths = entries.flatMap((entry) =>
    entry.state.target ? [{ studentUid: entry.entryKey, target: entry.state.target }] : [],
  );
  const currentBonds = currentStates.flatMap((entry) =>
    entry.state.bond == null ? [] : [{ studentId: entry.studentUid, currentLevel: entry.state.bond }],
  );
  const targetBonds = targetGrowths.flatMap((entry) =>
    entry.target.targetBond == null ? [] : [{ studentId: entry.studentUid, targetLevel: entry.target.targetBond }],
  );

  await forEachChunk(currentStates, PG_WRITE_CHUNK_SIZE, async (chunk) => {
    await db
      .insert(pgRecruitedStudentsTable)
      .values(
        chunk.map(({ studentUid, state }) => ({
          uid: nanoid(8),
          userId,
          studentUid,
          tier: state.tier,
          level: state.level,
          skillEx: state.skillEx,
          skillNormal: state.skillNormal,
          skillEnhanced: state.skillEnhanced,
          skillSub: state.skillSub,
          equip1: state.equip1,
          equip2: state.equip2,
          equip3: state.equip3,
          equipSpecial: state.equipSpecial,
          weaponLevel: state.weaponLevel,
          abilityHp: state.abilityHp,
          abilityAtk: state.abilityAtk,
          abilityHeal: state.abilityHeal,
        })),
      )
      .onConflictDoUpdate({
        target: [pgRecruitedStudentsTable.userId, pgRecruitedStudentsTable.studentUid],
        set: recruitedStudentConflictSet(options.preserveNullStudentStateFields),
      });
  });

  const relationshipLevels = await readRelationshipLevels(db, userId, [
    ...currentBonds.map((entry) => entry.studentId),
    ...targetBonds.map((entry) => entry.studentId),
  ]);

  const currentBondValues = currentBonds.map(({ studentId, currentLevel }) => {
    const existing = relationshipLevels.get(studentId);
    const targetLevel = existing?.targetLevel ?? currentLevel;
    relationshipLevels.set(studentId, { currentLevel, targetLevel });
    return {
      uid: nanoid(8),
      userId,
      studentId,
      currentLevel,
      currentExp: null,
      targetLevel,
      items: {},
    };
  });
  await forEachChunk(currentBondValues, PG_WRITE_CHUNK_SIZE, async (chunk) => {
    await db
      .insert(pgRelationshipLevelsTable)
      .values(chunk)
      .onConflictDoUpdate({
        target: [pgRelationshipLevelsTable.userId, pgRelationshipLevelsTable.studentId],
        set: {
          currentLevel: sql`excluded.current_level`,
          currentExp: sql`excluded.current_exp`,
          updatedAt: new Date(),
        },
      });
  });

  await forEachChunk(targetGrowths, PG_WRITE_CHUNK_SIZE, async (chunk) => {
    await db
      .insert(pgStudentGrowthTable)
      .values(
        chunk.map(({ studentUid, target }) => ({
          uid: nanoid(8),
          userId,
          studentUid,
          targetLevel: target.targetLevel,
          targetSkillEx: target.targetSkillEx,
          targetSkillNormal: target.targetSkillNormal,
          targetSkillEnhanced: target.targetSkillEnhanced,
          targetSkillSub: target.targetSkillSub,
          targetEquip1: target.targetEquip1,
          targetEquip2: target.targetEquip2,
          targetEquip3: target.targetEquip3,
          targetEquipSpecial: target.targetEquipSpecial,
          targetTier: target.targetTier,
          targetWeaponLevel: target.targetWeaponLevel,
          targetAbilityHp: target.targetAbilityHp,
          targetAbilityAtk: target.targetAbilityAtk,
          targetAbilityHeal: target.targetAbilityHeal,
        })),
      )
      .onConflictDoUpdate({
        target: [pgStudentGrowthTable.userId, pgStudentGrowthTable.studentUid],
        set: {
          targetLevel: sql`excluded.target_level`,
          targetSkillEx: sql`excluded.target_skill_ex`,
          targetSkillNormal: sql`excluded.target_skill_normal`,
          targetSkillEnhanced: sql`excluded.target_skill_enhanced`,
          targetSkillSub: sql`excluded.target_skill_sub`,
          targetEquip1: sql`excluded.target_equip1`,
          targetEquip2: sql`excluded.target_equip2`,
          targetEquip3: sql`excluded.target_equip3`,
          targetEquipSpecial: sql`excluded.target_equip_special`,
          targetTier: sql`excluded.target_tier`,
          targetWeaponLevel: sql`excluded.target_weapon_level`,
          targetAbilityHp: sql`excluded.target_ability_hp`,
          targetAbilityAtk: sql`excluded.target_ability_atk`,
          targetAbilityHeal: sql`excluded.target_ability_heal`,
          updatedAt: new Date(),
        },
      });
  });

  const targetBondValues = targetBonds.map(({ studentId, targetLevel }) => {
    const existing = relationshipLevels.get(studentId);
    const currentLevel = existing?.currentLevel ?? 1;
    relationshipLevels.set(studentId, { currentLevel, targetLevel });
    return {
      uid: nanoid(8),
      userId,
      studentId,
      currentLevel,
      currentExp: null,
      targetLevel,
      items: {},
    };
  });
  await forEachChunk(targetBondValues, PG_WRITE_CHUNK_SIZE, async (chunk) => {
    await db
      .insert(pgRelationshipLevelsTable)
      .values(chunk)
      .onConflictDoUpdate({
        target: [pgRelationshipLevelsTable.userId, pgRelationshipLevelsTable.studentId],
        set: {
          targetLevel: sql`excluded.target_level`,
          updatedAt: new Date(),
        },
      });
  });
}

type StudentStateApplyMetadata = SyncDraftStudentStateMetadata;

async function mergeReviewedLegacyStudentStateEntries(
  db: SyncDraftDb,
  userId: number,
  entries: StudentStateApplyEntry[],
  metadataByKey: Record<string, StudentStateApplyMetadata> | undefined,
): Promise<StudentStateApplyEntry[]> {
  const mergedEntries: StudentStateApplyEntry[] = [];
  for (const entry of entries) {
    const [recruited] = await db
      .select()
      .from(pgRecruitedStudentsTable)
      .where(and(eq(pgRecruitedStudentsTable.userId, userId), eq(pgRecruitedStudentsTable.studentUid, entry.entryKey)))
      .limit(1);
    const [relationship] = await db
      .select()
      .from(pgRelationshipLevelsTable)
      .where(and(eq(pgRelationshipLevelsTable.userId, userId), eq(pgRelationshipLevelsTable.studentId, entry.entryKey)))
      .limit(1);
    const [growth] = await db
      .select()
      .from(pgStudentGrowthTable)
      .where(and(eq(pgStudentGrowthTable.userId, userId), eq(pgStudentGrowthTable.studentUid, entry.entryKey)))
      .limit(1);
    const existing = {
      current: {
        tier: recruited?.tier ?? null,
        level: recruited?.level ?? null,
        weaponLevel: recruited?.weaponLevel ?? null,
        skillEx: recruited?.skillEx ?? null,
        skillNormal: recruited?.skillNormal ?? null,
        skillEnhanced: recruited?.skillEnhanced ?? null,
        skillSub: recruited?.skillSub ?? null,
        equip1: recruited?.equip1 ?? null,
        equip2: recruited?.equip2 ?? null,
        equip3: recruited?.equip3 ?? null,
        equipSpecial: recruited?.equipSpecial ?? null,
        abilityHp: recruited?.abilityHp ?? null,
        abilityAtk: recruited?.abilityAtk ?? null,
        abilityHeal: recruited?.abilityHeal ?? null,
        bond: relationship?.currentLevel ?? null,
      } satisfies StudentStateCurrentComparisonValue,
      target: {
        targetBond: relationship?.targetLevel ?? null,
        targetLevel: growth?.targetLevel ?? null,
        targetTier: growth?.targetTier ?? null,
        targetWeaponLevel: growth?.targetWeaponLevel ?? null,
        targetSkillEx: growth?.targetSkillEx ?? null,
        targetSkillNormal: growth?.targetSkillNormal ?? null,
        targetSkillEnhanced: growth?.targetSkillEnhanced ?? null,
        targetSkillSub: growth?.targetSkillSub ?? null,
        targetEquip1: growth?.targetEquip1 ?? null,
        targetEquip2: growth?.targetEquip2 ?? null,
        targetEquip3: growth?.targetEquip3 ?? null,
        targetEquipSpecial: growth?.targetEquipSpecial ?? null,
        targetAbilityHp: growth?.targetAbilityHp ?? null,
        targetAbilityAtk: growth?.targetAbilityAtk ?? null,
        targetAbilityHeal: growth?.targetAbilityHeal ?? null,
      } satisfies StudentStateTargetComparisonValue,
    };
    const metadata = metadataByKey?.[entry.entryKey] ?? { initialTier: 1, hasGear: true };
    mergedEntries.push({
      entryKey: entry.entryKey,
      state: mergeStudentStateDraftValueForUpdate(entry.state, existing, metadata, "legacy"),
    });
  }
  return mergedEntries;
}

async function applyCanonicalStudentStateEntries(
  db: SyncDraftDb,
  userId: number,
  entries: StudentStateApplyEntry[],
  options: {
    source: SyncDraftSource;
    metadataByKey?: Record<string, StudentStateApplyMetadata>;
  },
) {
  const currentFieldMap = {
    tier: "tier",
    level: "level",
    skillEx: "skillEx",
    skillNormal: "skillNormal",
    skillEnhanced: "skillEnhanced",
    skillSub: "skillSub",
    equip1: "equip1",
    equip2: "equip2",
    equip3: "equip3",
    equipSpecial: "equipSpecial",
    weaponLevel: "weaponLevel",
    abilityHp: "abilityHp",
    abilityAtk: "abilityAtk",
    abilityHeal: "abilityHeal",
  } as const;
  const targetFieldMap = {
    targetTier: "targetTier",
    targetLevel: "targetLevel",
    targetWeaponLevel: "targetWeaponLevel",
    targetSkillEx: "targetSkillEx",
    targetSkillNormal: "targetSkillNormal",
    targetSkillEnhanced: "targetSkillEnhanced",
    targetSkillSub: "targetSkillSub",
    targetEquip1: "targetEquip1",
    targetEquip2: "targetEquip2",
    targetEquip3: "targetEquip3",
    targetEquipSpecial: "targetEquipSpecial",
    targetAbilityHp: "targetAbilityHp",
    targetAbilityAtk: "targetAbilityAtk",
    targetAbilityHeal: "targetAbilityHeal",
  } as const;

  for (const { entryKey: studentUid, state } of entries) {
    const metadata = options.metadataByKey?.[studentUid] ?? { initialTier: 1, hasGear: true };
    if (state.current) {
      const [existing] = await db
        .select()
        .from(pgStudentStatesTable)
        .where(and(eq(pgStudentStatesTable.userId, userId), eq(pgStudentStatesTable.studentUid, studentUid)))
        .limit(1);
      const currentPatch: Record<string, unknown> = {};
      for (const [sourceField, targetField] of Object.entries(currentFieldMap)) {
        const fieldDefinition = studentStateCurrentFields.find(({ key }) => key === sourceField);
        const value = state.current[sourceField as keyof typeof currentFieldMap];
        if (
          isStudentStateDraftFieldProvided(state, "current", sourceField) &&
          shouldApplyCanonicalStudentStateField(options.source, value, fieldDefinition, metadata)
        ) {
          currentPatch[targetField] = value ?? null;
        }
      }
      if (Object.keys(currentPatch).length > 0 || existing?.recruitedStudentUid != null) {
        if (existing?.recruitedStudentUid == null) {
          currentPatch.recruitedStudentUid = nanoid(8);
          currentPatch.recruitedAt = new Date().toISOString();
          if (!Object.hasOwn(currentPatch, "tier")) currentPatch.tier = metadata.initialTier;
        }
        assertMergedStateFitsTier(existing, currentPatch);
        await patchCanonicalStudentState(
          db,
          userId,
          studentUid,
          currentPatch as Parameters<typeof patchCanonicalStudentState>[3],
        );
      }

      if (
        isStudentStateDraftFieldProvided(state, "current", "bond") &&
        shouldApplyCanonicalStudentStateField(
          options.source,
          state.current.bond,
          studentStateCurrentFields.find(({ key }) => key === "bond"),
          metadata,
        )
      ) {
        await patchCanonicalRelationship(db, userId, studentUid, { currentLevel: state.current.bond });
      }
    }

    if (state.target) {
      const [existing] = await db
        .select()
        .from(pgStudentTargetsTable)
        .where(and(eq(pgStudentTargetsTable.userId, userId), eq(pgStudentTargetsTable.studentUid, studentUid)))
        .limit(1);
      const targetPatch: Record<string, unknown> = {};
      let hasGrowthTargetField = existing?.studentGrowthUid != null;
      for (const [sourceField, targetField] of Object.entries(targetFieldMap)) {
        const fieldDefinition = studentStateTargetFields.find(({ key }) => key === sourceField);
        const value = state.target[sourceField as keyof typeof targetFieldMap];
        if (
          isStudentStateDraftFieldProvided(state, "target", sourceField) &&
          shouldApplyCanonicalStudentStateField(options.source, value, fieldDefinition, metadata)
        ) {
          targetPatch[targetField] = value;
          if (value != null) hasGrowthTargetField = true;
        }
      }
      if (hasGrowthTargetField) {
        if (tierBoundTargetFields.some((field) => Object.hasOwn(targetPatch, field))) {
          const [currentState] = await db
            .select({ tier: pgStudentStatesTable.tier })
            .from(pgStudentStatesTable)
            .where(and(eq(pgStudentStatesTable.userId, userId), eq(pgStudentStatesTable.studentUid, studentUid)))
            .limit(1);
          assertMergedTargetFitsTier(existing, targetPatch, currentState?.tier ?? null);
        }
        targetPatch.studentGrowthUid = existing?.studentGrowthUid ?? nanoid(8);
        targetPatch.plannerAddedAt = existing?.plannerAddedAt ?? new Date().toISOString();
        await patchCanonicalStudentTarget(
          db,
          userId,
          studentUid,
          targetPatch as Parameters<typeof patchCanonicalStudentTarget>[3],
        );
      }
      if (
        isStudentStateDraftFieldProvided(state, "target", "targetBond") &&
        shouldApplyCanonicalStudentStateField(
          options.source,
          state.target.targetBond,
          studentStateTargetFields.find(({ key }) => key === "targetBond"),
          metadata,
        )
      ) {
        await patchCanonicalRelationship(db, userId, studentUid, { targetLevel: state.target.targetBond });
      }
    }
  }
}

const tierBoundCurrentFields = ["tier", "weaponLevel", "abilityHp", "abilityAtk", "abilityHeal"] as const;
const tierBoundTargetFields = [
  "targetTier",
  "targetWeaponLevel",
  "targetAbilityHp",
  "targetAbilityAtk",
  "targetAbilityHeal",
] as const;

/** Merge a patch over the stored row: an own key (even null) replaces the stored value, an omitted key keeps it. */
function mergeStoredFields<Field extends string>(
  stored: Partial<Record<Field, number | null>> | null | undefined,
  patch: Record<string, unknown>,
  fields: readonly Field[],
): Record<Field, number | null> {
  return Object.fromEntries(
    fields.map((field) => [
      field,
      Object.hasOwn(patch, field) ? ((patch[field] as number | null) ?? null) : (stored?.[field] ?? null),
    ]),
  ) as Record<Field, number | null>;
}

/** Only patches that touch a tier-bound field are checked, so unrelated edits are not blocked by stored data. */
function assertMergedStateFitsTier(
  stored: Partial<Record<(typeof tierBoundCurrentFields)[number], number | null>> | null | undefined,
  patch: Record<string, unknown>,
) {
  if (!tierBoundCurrentFields.some((field) => Object.hasOwn(patch, field))) return;
  const merged = mergeStoredFields(stored, patch, tierBoundCurrentFields);
  try {
    assertWeaponLevelRange(merged.weaponLevel, merged.tier, "고유무기 레벨");
  } catch {
    throw new StudentStateMergeConflictError(["weaponLevel"]);
  }
  try {
    assertAbilityReleaseAvailable([merged.abilityHp, merged.abilityAtk, merged.abilityHeal], merged.tier, "능력 해방");
  } catch {
    throw new StudentStateMergeConflictError(releasedAbilityFields(merged, ["abilityHp", "abilityAtk", "abilityHeal"]));
  }
}

function assertMergedTargetFitsTier(
  stored: Partial<Record<(typeof tierBoundTargetFields)[number], number | null>> | null | undefined,
  patch: Record<string, unknown>,
  currentTier: number | null,
) {
  const merged = mergeStoredFields(stored, patch, tierBoundTargetFields);
  const tier = merged.targetTier ?? currentTier;
  try {
    assertWeaponLevelRange(merged.targetWeaponLevel, tier, "목표 고유무기 레벨");
  } catch {
    throw new StudentStateMergeConflictError(["targetWeaponLevel"]);
  }
  try {
    assertAbilityReleaseAvailable(
      [merged.targetAbilityHp, merged.targetAbilityAtk, merged.targetAbilityHeal],
      tier,
      "목표 능력 해방",
    );
  } catch {
    throw new StudentStateMergeConflictError(
      releasedAbilityFields(merged, ["targetAbilityHp", "targetAbilityAtk", "targetAbilityHeal"]),
    );
  }
}

/** The ability fields that hold a release level, which is what the ability-release rule rejects below its tier. */
function releasedAbilityFields<Field extends string>(
  merged: Record<Field, number | null>,
  fields: readonly Field[],
): Field[] {
  return fields.filter((field) => (merged[field] ?? 0) > 0);
}

function shouldApplyCanonicalStudentStateField(
  source: SyncDraftSource,
  value: number | null,
  field: (typeof studentStateCurrentFields)[number] | (typeof studentStateTargetFields)[number] | undefined,
  metadata: StudentStateApplyMetadata,
): boolean {
  if (!field || (field.gearOnly && !metadata.hasGear)) return false;
  if (source !== "web" && source !== "connect") return true;
  if (value == null) return true;
  const minimum = field.kind === "tier" ? metadata.initialTier : field.min;
  return value > minimum;
}

function recruitedStudentConflictSet(preserveNullFields: boolean) {
  const input = {
    tier: sql`excluded.tier`,
    level: sql`excluded.level`,
    skillEx: sql`excluded.skill_ex`,
    skillNormal: sql`excluded.skill_normal`,
    skillEnhanced: sql`excluded.skill_enhanced`,
    skillSub: sql`excluded.skill_sub`,
    equip1: sql`excluded.equip1`,
    equip2: sql`excluded.equip2`,
    equip3: sql`excluded.equip3`,
    equipSpecial: sql`excluded.equip_special`,
    weaponLevel: sql`excluded.weapon_level`,
    abilityHp: sql`excluded.ability_hp`,
    abilityAtk: sql`excluded.ability_atk`,
    abilityHeal: sql`excluded.ability_heal`,
    updatedAt: new Date(),
  };
  if (!preserveNullFields) return input;
  return {
    tier: input.tier,
    level: sql`coalesce(excluded.level, recruited_students.level)`,
    skillEx: sql`coalesce(excluded.skill_ex, recruited_students.skill_ex)`,
    skillNormal: sql`coalesce(excluded.skill_normal, recruited_students.skill_normal)`,
    skillEnhanced: sql`coalesce(excluded.skill_enhanced, recruited_students.skill_enhanced)`,
    skillSub: sql`coalesce(excluded.skill_sub, recruited_students.skill_sub)`,
    equip1: sql`coalesce(excluded.equip1, recruited_students.equip1)`,
    equip2: sql`coalesce(excluded.equip2, recruited_students.equip2)`,
    equip3: sql`coalesce(excluded.equip3, recruited_students.equip3)`,
    equipSpecial: sql`coalesce(excluded.equip_special, recruited_students.equip_special)`,
    weaponLevel: sql`coalesce(excluded.weapon_level, recruited_students.weapon_level)`,
    abilityHp: sql`coalesce(excluded.ability_hp, recruited_students.ability_hp)`,
    abilityAtk: sql`coalesce(excluded.ability_atk, recruited_students.ability_atk)`,
    abilityHeal: sql`coalesce(excluded.ability_heal, recruited_students.ability_heal)`,
    updatedAt: input.updatedAt,
  };
}

async function readRelationshipLevels(db: SyncDraftDb, userId: number, studentIds: string[]) {
  const relationshipLevels = new Map<string, { currentLevel: number; targetLevel: number }>();
  const uniqueStudentIds = [...new Set(studentIds)];
  await forEachChunk(uniqueStudentIds, PG_IN_QUERY_CHUNK_SIZE, async (chunk) => {
    const rows = await db
      .select({
        studentId: pgRelationshipLevelsTable.studentId,
        currentLevel: pgRelationshipLevelsTable.currentLevel,
        targetLevel: pgRelationshipLevelsTable.targetLevel,
      })
      .from(pgRelationshipLevelsTable)
      .where(and(eq(pgRelationshipLevelsTable.userId, userId), inArray(pgRelationshipLevelsTable.studentId, chunk)));
    for (const row of rows) {
      relationshipLevels.set(row.studentId, { currentLevel: row.currentLevel, targetLevel: row.targetLevel });
    }
  });
  return relationshipLevels;
}

async function forEachChunk<T>(rows: T[], size: number, callback: (chunk: T[]) => Promise<void>) {
  for (let offset = 0; offset < rows.length; offset += size) {
    await callback(rows.slice(offset, offset + size));
  }
}

function parseStudentStateDraftEntries(
  entries: SyncDraftEntry[],
): { entryKey: string; value: StudentStateDraftValue }[] {
  return entries.map((entry) => ({ entryKey: entry.entryKey, value: parseStudentStateDraftValue(entry) }));
}

function normalizeItemInventoryValue(value: unknown): number {
  const normalizedValue = normalizeIntegerValue(value, "아이템 수량은 0 이상의 정수만 입력해주세요");
  if (normalizedValue < 0) throw new Error("아이템 수량은 0 이상의 정수만 입력해주세요");
  return normalizedValue;
}

function normalizeStudentTierValue(value: unknown): number {
  const normalizedValue = normalizeIntegerValue(value, "학생 등급은 1부터 9까지의 정수만 입력해주세요");
  if (normalizedValue < 1 || normalizedValue > 9) throw new Error("학생 등급은 1부터 9까지의 정수만 입력해주세요");
  return normalizedValue;
}

function normalizeIntegerValue(value: unknown, errorMessage: string): number {
  if (typeof value === "number") {
    if (!Number.isInteger(value)) throw new Error(errorMessage);
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) throw new Error(errorMessage);
    return Number(trimmed);
  }
  throw new Error(errorMessage);
}
