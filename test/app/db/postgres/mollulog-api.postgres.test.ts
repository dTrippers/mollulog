import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "@jest/globals";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import {
  pgApiKeysTable,
  pgApiUserSubjectsTable,
  pgOAuthAccessTokensTable,
  pgOAuthApplicationsTable,
  pgOAuthAuthorizationCodesTable,
  pgOAuthConnectionEventsTable,
  pgOAuthGrantsTable,
  pgStudentStateAuditsTable,
  pgStudentStatesTable,
  pgStudentTargetsTable,
} from "~/db/postgres/schema";
import { patchCanonicalStudentState, withStudentStateProjection } from "~/db/postgres/student-state-projection";
import { API_AUDIT_HISTORY_DIRECT_SOURCES, type ApiAuditHistoryFilter } from "~/domain/api-audit-history";
import { API_RATE_WINDOW_MS, API_WRITE_LIMIT_PER_MINUTE, type ApiScope } from "~/domain/mollulog-api-spec";
import { withPostgresClient } from "~/lib/postgres.server";
import {
  authenticatePersonalApiKey,
  createPersonalApiKey,
  deleteApiRecruitedStudent,
  getApiAuditHistory,
  getPersonalApiKeys,
  getPersonalApiSubject,
  patchApiRecruitedStudent,
  registerApiRecruitedStudent,
  reserveApiWriteQuota,
  revokePersonalApiKey,
  updatePersonalApiKey,
} from "~/models/mollulog-api";
import {
  authenticateOAuthAccessToken,
  createOAuthApplication,
  deleteOwnedOAuthApplication,
  disconnectOAuthGrant,
  exchangeOAuthAuthorizationCode,
  getOAuthApplicationForClient,
  getOAuthApplications,
  getOAuthConnections,
  issueOAuthAuthorizationCode,
  OAuthInvalidClientError,
  OAuthInvalidGrantError,
  regenerateOAuthClientSecret,
  updateOwnedOAuthApplication,
} from "~/models/mollulog-oauth";
import { getRelationshipLevel, upsertRelationshipLevel } from "~/models/relationship-level";

const enabled = process.env.MOLLOG_API_POSTGRES_VALIDATION === "1";
const describePostgres = enabled ? describe : describe.skip;

function modelEnvForSchema(schema: string): Env {
  const connection = new URL("postgresql://127.0.0.1");
  if (process.env.PGHOST) connection.hostname = process.env.PGHOST;
  if (process.env.PGPORT) connection.port = process.env.PGPORT;
  if (process.env.PGUSER) connection.username = process.env.PGUSER;
  if (process.env.PGPASSWORD) connection.password = process.env.PGPASSWORD;
  const database = process.env.PGDATABASE ?? process.env.PGUSER;
  if (database) connection.pathname = `/${database}`;
  if (process.env.PGSSLMODE) connection.searchParams.set("sslmode", process.env.PGSSLMODE);
  connection.searchParams.set("options", `-c search_path=${schema}`);
  return { HYPERDRIVE: { connectionString: connection.toString() } } as unknown as Env;
}

async function readMigration(name: string): Promise<string> {
  return readFile(path.join(process.cwd(), "db/postgres/migrations", name), "utf8");
}

async function validateSelectedLocalPostgresEnvironment(): Promise<void> {
  const moduleUrl = pathToFileURL(path.join(process.cwd(), "scripts/local-dev-env.mjs")).href;
  const validationScript = [
    `import { allowedLocalDbHosts, assertLocalConnection, connectionStringFromPostgresEnvironment } from ${JSON.stringify(moduleUrl)};`,
    "assertLocalConnection(connectionStringFromPostgresEnvironment(process.env), allowedLocalDbHosts(process.env));",
  ].join("\n");

  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "--eval", validationScript], {
      cwd: process.cwd(),
      env: { ...process.env },
      stdio: "ignore",
    });
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      finish(new Error("The selected PostgreSQL environment could not be validated for local tests."));
    }, 5_000);
    child.once("error", () =>
      finish(new Error("The selected PostgreSQL environment could not be validated for local tests.")),
    );
    child.once("close", (code) => {
      if (code !== 0) finish(new Error("The selected PostgreSQL environment is not approved for local tests."));
      else finish();
    });
  });
}

describePostgres("MolluLog API models against isolated PostgreSQL", () => {
  it("persists hashed keys, enforces account quotas, atomically audits current state, and preserves goals on delete", async () => {
    const schema = `mllg_api_${process.pid}_${randomBytes(4).toString("hex")}`;
    const admin = new Client();
    await validateSelectedLocalPostgresEnvironment();
    await admin.connect();
    let created = false;
    try {
      await admin.query(`CREATE SCHEMA "${schema}"`);
      created = true;
      await admin.query(`SET search_path TO "${schema}"`);
      for (const migration of [
        "20260807000100_create_student_state.sql",
        "20260901000200_add_recruited_student_equipment_levels.sql",
        "20261010000100_create_student_state_projection.sql",
        "20261010000200_add_personal_api_keys_and_audit.sql",
      ]) {
        await admin.query(await readMigration(migration));
      }
      await admin.query(
        "CREATE TABLE senseis (id integer PRIMARY KEY, active boolean NOT NULL, username text NOT NULL, role text NOT NULL DEFAULT 'guest')",
      );
      await admin.query(
        "INSERT INTO senseis (id, active, username, role) VALUES (5, true, 'owner', 'app_developer'), (6, false, 'inactive', 'guest'), (7, true, 'legacy', 'guest')",
      );
      await admin.query(
        `INSERT INTO api_keys (uid, user_id, name, key_hash, key_prefix, read_scope, write_scope, expires_at)
         VALUES ('legacy-read', 7, 'legacy read', repeat('a', 64), 'mllg_legacy', true, false, now() + interval '1 year'),
                ('legacy-write', 7, 'legacy write', repeat('b', 64), 'mllg_legacy', false, true, now() + interval '1 year'),
                ('legacy-none', 7, 'legacy none', repeat('c', 64), 'mllg_legacy', false, false, now() + interval '1 year')`,
      );
      await admin.query(await readMigration("20261022000100_add_api_scopes_and_oauth.sql"));
      await admin.query(await readMigration("20261122140000_add_student_targets_planner_position.sql"));
      await admin.query(await readMigration("20261217120000_create_inventory_audits.sql"));
      // An event written before api_key_events stored scopes keeps a null scopes value.
      await admin.query(
        "INSERT INTO api_key_events (user_id, api_key_uid, api_key_name, action) VALUES (7, 'legacy-read', 'legacy read', 'issued')",
      );
      await admin.query(await readMigration("20261219120000_add_api_key_events_scopes.sql"));
      expect((await admin.query("SELECT scopes FROM api_key_events WHERE api_key_uid = 'legacy-read'")).rows).toEqual([
        { scopes: null },
      ]);
      const migratedScopes = await admin.query<{ uid: string; scopes: string[] }>(
        "SELECT uid, scopes FROM api_keys WHERE uid LIKE 'legacy-%' ORDER BY uid",
      );
      expect(migratedScopes.rows).toEqual([
        { uid: "legacy-none", scopes: [] },
        { uid: "legacy-read", scopes: ["students:read"] },
        { uid: "legacy-write", scopes: ["students:read", "students:write"] },
      ]);
      await admin.query(
        `INSERT INTO api_keys (uid, user_id, name, key_hash, key_prefix, read_scope, write_scope, expires_at)
         VALUES ('predeploy-write', 7, 'predeploy write', repeat('d', 64), 'mllg_legacy', false, true, now() + interval '1 year')`,
      );
      const predeployScopes = await admin.query<{ scopes: string[] }>(
        "SELECT scopes FROM api_keys WHERE uid = 'predeploy-write'",
      );
      expect(predeployScopes.rows).toEqual([{ scopes: ["students:read", "students:write"] }]);
      const env = modelEnvForSchema(schema);
      const db = drizzle(admin);
      const issued = await createPersonalApiKey(env, 5, {
        name: "  desktop sync  ",
        scopes: ["account:write"],
      });
      expect(issued.key.name).toBe("desktop sync");
      expect(issued.token).toMatch(/^mllg_[a-f0-9]{64}$/);
      const [storedKey] = await db.select().from(pgApiKeysTable).where(eq(pgApiKeysTable.uid, issued.key.uid));
      expect(storedKey.keyHash).not.toContain(issued.token);
      expect(storedKey.keyHash).toMatch(/^[a-f0-9]{64}$/);
      expect(storedKey.expiresAt.getUTCFullYear()).toBe(storedKey.createdAt.getUTCFullYear() + 1);
      expect(storedKey.expiresAt.getUTCMonth()).toBe(storedKey.createdAt.getUTCMonth());
      expect(storedKey.expiresAt.getUTCDate()).toBe(storedKey.createdAt.getUTCDate());
      expect(await authenticatePersonalApiKey(env, issued.token.replace("mllg_", "mllg_live_"))).toEqual({
        kind: "invalid",
      });
      expect((await getPersonalApiKeys(env, 5)).map(({ uid }) => uid)).toEqual([issued.key.uid]);

      const lastUsedAt = new Date(Date.now() + 1_000);
      expect(await authenticatePersonalApiKey(env, issued.token, {}, lastUsedAt)).toMatchObject({
        kind: "authenticated",
      });
      const [usedKey] = await db.select().from(pgApiKeysTable).where(eq(pgApiKeysTable.uid, issued.key.uid));
      expect(usedKey.lastUsedAt?.toISOString()).toBe(lastUsedAt.toISOString());
      expect(await revokePersonalApiKey(env, 6, issued.key.uid)).toBe(false);
      const [keyAfterForeignRevoke] = await db
        .select()
        .from(pgApiKeysTable)
        .where(eq(pgApiKeysTable.uid, issued.key.uid));
      expect(keyAfterForeignRevoke.revokedAt).toBeNull();

      expect(await authenticatePersonalApiKey(env, issued.token)).toEqual({
        kind: "authenticated",
        key: expect.objectContaining({ uid: issued.key.uid, userId: 5, scopes: ["account:read", "account:write"] }),
      });
      const readOnlyKey = await createPersonalApiKey(env, 5, {
        name: "read only",
        scopes: ["account:read"],
      });
      expect(await authenticatePersonalApiKey(env, readOnlyKey.token)).toEqual({
        kind: "authenticated",
        key: expect.objectContaining({ scopes: ["account:read"] }),
      });
      const writeKey = await createPersonalApiKey(env, 5, {
        name: "write includes read",
        scopes: ["account:write"],
      });
      expect(writeKey.key).toMatchObject({ scopes: ["account:read", "account:write"] });
      expect(await authenticatePersonalApiKey(env, writeKey.token)).toEqual({
        kind: "authenticated",
        key: expect.objectContaining({ scopes: ["account:read", "account:write"] }),
      });
      await admin.query("UPDATE api_keys SET expires_at = now() - interval '1 second' WHERE uid = $1", [
        readOnlyKey.key.uid,
      ]);
      expect(await authenticatePersonalApiKey(env, readOnlyKey.token)).toEqual({ kind: "invalid" });
      const inactiveKey = await createPersonalApiKey(env, 6, { name: "inactive", scopes: ["account:read"] });
      expect(await authenticatePersonalApiKey(env, inactiveKey.token)).toEqual({ kind: "inactive" });
      await expect(createPersonalApiKey(env, 5, { name: "legacy", scopes: ["students:read"] })).rejects.toThrow(
        "권한을 하나 이상 선택해주세요",
      );

      const profileKey = await createPersonalApiKey(env, 5, { name: "profile", scopes: ["profile"] });
      expect(profileKey.key.scopes).toEqual(["profile"]);
      expect(await authenticatePersonalApiKey(env, profileKey.token)).toMatchObject({
        kind: "authenticated",
        key: { scopes: ["profile"] },
      });
      const [personalSubject] = await db.select().from(pgApiUserSubjectsTable);
      expect(personalSubject.subject).toMatch(/^mllg_pu_[a-f0-9]{64}$/);
      expect(await getPersonalApiSubject(env, 5)).toBe(personalSubject.subject);

      const firstQuotaTime = new Date("2026-10-10T00:00:00.000Z");
      const firstReservation = await reserveApiWriteQuota(env, 5, {}, firstQuotaTime);
      expect(firstReservation).toEqual({
        allowed: true,
        used: 1,
        resetsAt: new Date(firstQuotaTime.getTime() + API_RATE_WINDOW_MS),
      });
      await admin.query("UPDATE api_write_quotas SET window_started_at = $1, request_count = $2 WHERE user_id = 5", [
        firstQuotaTime,
        API_WRITE_LIMIT_PER_MINUTE - 1,
      ]);
      const lastReservations = await Promise.all([
        reserveApiWriteQuota(env, 5, {}, new Date(firstQuotaTime.getTime() + 1_000)),
        reserveApiWriteQuota(env, 5, {}, new Date(firstQuotaTime.getTime() + 1_000)),
      ]);
      expect(lastReservations.filter((value) => value.allowed)).toHaveLength(1);
      expect(lastReservations.filter((value) => !value.allowed)).toHaveLength(1);
      await admin.query("UPDATE api_write_quotas SET window_started_at = $1, request_count = $2 WHERE user_id = 5", [
        new Date(firstQuotaTime.getTime() - API_RATE_WINDOW_MS - 60_000),
        API_WRITE_LIMIT_PER_MINUTE,
      ]);
      const resetQuota = await reserveApiWriteQuota(env, 5, {}, firstQuotaTime);
      expect(resetQuota).toEqual({
        allowed: true,
        used: 1,
        resetsAt: new Date(firstQuotaTime.getTime() + API_RATE_WINDOW_MS),
      });

      await admin.query(
        "UPDATE student_state_migration_control SET nullable_semantics_enabled = true WHERE key = 'default'",
      );
      const apiActor = { apiKeyUid: issued.key.uid, apiKeyName: issued.key.name };
      await admin.query(
        `INSERT INTO student_states (uid, user_id, student_uid, relationship_current_level, relationship_current_exp)
         VALUES ('relationship-only', 5, 'student-bond-only', 1, 0)`,
      );
      const relationshipOnlyRegistration = await registerApiRecruitedStudent(
        env,
        5,
        "student-bond-only",
        { tier: 5, weaponTier: 0 },
        apiActor,
      );
      expect(relationshipOnlyRegistration).toEqual({
        kind: "created",
        state: expect.objectContaining({ tier: 5, weaponTier: 0, bond: 1, bondExp: 0, level: null, skillEx: null }),
        changed: true,
      });
      const [relationshipOnlyRow] = await db
        .select()
        .from(pgStudentStatesTable)
        .where(eq(pgStudentStatesTable.studentUid, "student-bond-only"));
      expect(relationshipOnlyRow).toEqual(
        expect.objectContaining({
          relationshipCurrentLevel: 1,
          relationshipCurrentExp: 0,
          level: null,
          skillEx: null,
        }),
      );

      const createdStudent = await registerApiRecruitedStudent(
        env,
        5,
        "student-a",
        { tier: 5, weaponTier: 0, level: 80 },
        apiActor,
      );
      expect(createdStudent.kind).toBe("created");

      await admin.query(
        `INSERT INTO student_targets (uid, user_id, student_uid, target_level, relationship_target_level,
           gift_plan, planner_added_at) VALUES ('target-a', 5, 'student-a', 90, 45, '{"gift-a":2}'::jsonb,
           '2026-09-01T00:00:00Z')`,
      );
      const [auditBeforeConcurrentChanges] = await db
        .select({ id: pgStudentStateAuditsTable.id })
        .from(pgStudentStateAuditsTable)
        .where(eq(pgStudentStateAuditsTable.studentUid, "student-a"));
      expect(auditBeforeConcurrentChanges).toBeDefined();

      await Promise.all([
        patchApiRecruitedStudent(env, 5, "student-a", { level: 90 }, apiActor),
        withPostgresClient(env, async (client) => {
          const transactionDb = drizzle(client);
          await transactionDb.transaction(async (tx) =>
            withStudentStateProjection(
              tx,
              5,
              ["student-a"],
              "student_growth",
              async (stateTx) => patchCanonicalStudentState(stateTx, 5, "student-a", { skillEx: 5 }),
              null,
              "nullable",
            ),
          );
        }),
      ]);
      const [concurrentState] = await db
        .select()
        .from(pgStudentStatesTable)
        .where(eq(pgStudentStatesTable.studentUid, "student-a"));
      expect(concurrentState.level).toBe(90);
      expect(concurrentState.skillEx).toBe(5);

      const [auditCountBeforeNoop] = await db
        .select({ id: pgStudentStateAuditsTable.id })
        .from(pgStudentStateAuditsTable)
        .where(eq(pgStudentStateAuditsTable.studentUid, "student-a"));
      const auditRowsBeforeNoop = await admin.query(
        "SELECT id FROM student_state_audits WHERE student_uid = 'student-a'",
      );
      await patchApiRecruitedStudent(env, 5, "student-a", { level: 90 }, apiActor);
      expect(auditRowsBeforeNoop.rows).toHaveLength(3);
      expect(auditCountBeforeNoop).toBeDefined();
      expect(
        (await admin.query("SELECT id FROM student_state_audits WHERE student_uid = 'student-a'")).rows,
      ).toHaveLength(3);

      const [targetBeforeDelete] = await db
        .select()
        .from(pgStudentTargetsTable)
        .where(eq(pgStudentTargetsTable.studentUid, "student-a"));
      await deleteApiRecruitedStudent(env, 5, "student-a", apiActor);
      const [deletedState] = await db
        .select()
        .from(pgStudentStatesTable)
        .where(eq(pgStudentStatesTable.studentUid, "student-a"));
      const [preservedTarget] = await db
        .select()
        .from(pgStudentTargetsTable)
        .where(eq(pgStudentTargetsTable.studentUid, "student-a"));
      expect(deletedState).toEqual(
        expect.objectContaining({
          recruitedStudentUid: null,
          tier: null,
          level: null,
          relationshipCurrentLevel: null,
          relationshipCurrentExp: null,
        }),
      );
      expect(preservedTarget).toEqual(targetBeforeDelete);

      const auditSourcesForFilter = [
        ...API_AUDIT_HISTORY_DIRECT_SOURCES,
        "sync_draft",
        "recruitment_result",
        "unrecognized_source",
      ];
      await admin.query(
        `INSERT INTO student_state_audits (
           user_id, student_uid, actor_user_id, source, before_state, after_state
         )
         SELECT 5, 'filter-source-' || source, 5, source, '{}'::jsonb, '{}'::jsonb
           FROM unnest($1::text[]) AS sources(source)`,
        [auditSourcesForFilter],
      );

      const history = await getApiAuditHistory(env, 5, { limit: 20 });
      expect(history.events.map(({ kind }) => kind)).toContain("student");
      expect(history.events.some(({ source, apiKeyName }) => source === "api" && apiKeyName === "desktop sync")).toBe(
        true,
      );
      expect(history.events.some(({ source, apiKeyName }) => source === "student_growth" && apiKeyName === null)).toBe(
        true,
      );
      const apiHistory = await getApiAuditHistory(env, 5, { limit: 20, filter: "api" });
      expect(apiHistory.events.length).toBeGreaterThan(0);
      expect(apiHistory.events.every(({ kind, source }) => kind === "student" && source === "api")).toBe(true);
      const directHistory = await getApiAuditHistory(env, 5, { limit: 50, filter: "direct" });
      expect(directHistory.events.some(({ kind }) => kind === "key")).toBe(true);
      expect(
        directHistory.events
          .filter(({ kind }) => kind === "student")
          .every(({ source }) => (API_AUDIT_HISTORY_DIRECT_SOURCES as readonly string[]).includes(source)),
      ).toBe(true);
      const dataHistory = await getApiAuditHistory(env, 5, { limit: 50, filter: "data" });
      expect(dataHistory.events.length).toBe(1);
      expect(dataHistory.events.every(({ kind, source }) => kind === "student" && source === "sync_draft")).toBe(true);
      const recruitmentHistory = await getApiAuditHistory(env, 5, { limit: 50, filter: "recruitment" });
      expect(recruitmentHistory.events.length).toBe(1);
      expect(
        recruitmentHistory.events.every(({ kind, source }) => kind === "student" && source === "recruitment_result"),
      ).toBe(true);
      const allHistory = await getApiAuditHistory(env, 5, { limit: 100, filter: "all" });
      expect(allHistory.events.some(({ source }) => source === "unrecognized_source")).toBe(true);

      const { rows: timestampRows } = await admin.query<{ exact_timestamp: string }>(
        `SELECT to_char(
           date_trunc('second', now() + interval '1 hour') + interval '123456 microseconds',
           'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
         ) AS exact_timestamp`,
      );
      const exactTimestamp = timestampRows[0].exact_timestamp;
      const visibleTimestamp = new Date(exactTimestamp).toISOString();
      await admin.query(
        `INSERT INTO api_key_events (user_id, api_key_uid, api_key_name, action, created_at)
         SELECT 5, 'tie-key-' || series::text, 'same timestamp', 'issued', $1::timestamptz
           FROM generate_series(1, 30) AS series`,
        [exactTimestamp],
      );
      await admin.query(
        `INSERT INTO student_state_audits (
           user_id, student_uid, actor_user_id, source, source_ref, before_state, after_state,
           api_key_uid, api_key_name, created_at
         )
         SELECT 5, 'tie-student-' || series::text, 5, 'api', 'same timestamp', '{}'::jsonb, '{}'::jsonb,
                'tie-key', 'same timestamp', $1::timestamptz
           FROM generate_series(1, 30) AS series`,
        [exactTimestamp],
      );
      await admin.query(
        `INSERT INTO api_key_events (user_id, api_key_uid, api_key_name, action, created_at)
         VALUES (6, 'foreign-tie-key', 'foreign', 'issued', $1::timestamptz),
                (5, 'old-key', 'old', 'issued', now() - interval '400 days')`,
        [exactTimestamp],
      );
      await admin.query(
        `INSERT INTO student_state_audits (
           user_id, student_uid, actor_user_id, source, before_state, after_state, api_key_uid, api_key_name, created_at
         ) VALUES (6, 'foreign-tie-student', 6, 'api', '{}'::jsonb, '{}'::jsonb, 'foreign', 'foreign', $1::timestamptz),
                  (5, 'old-student', 5, 'api', '{}'::jsonb, '{}'::jsonb, 'old-key', 'old', now() - interval '400 days')`,
        [exactTimestamp],
      );

      const readAllHistory = async (filter: ApiAuditHistoryFilter, limit: number) => {
        const events = [] as Awaited<ReturnType<typeof getApiAuditHistory>>["events"];
        const cursorValues: string[] = [];
        let cursor: string | null = null;
        let pages = 0;
        do {
          const page = await getApiAuditHistory(env, 5, { limit, cursor, filter });
          events.push(...page.events);
          cursor = page.nextCursor;
          if (cursor) cursorValues.push(cursor);
          pages += 1;
          if (pages > 20) throw new Error("History cursor did not finish within the test page bound.");
        } while (cursor);
        return { events, pages, cursorValues };
      };
      const pagedHistory = await readAllHistory("all", 17);
      const tiedEvents = pagedHistory.events.filter((event) => event.createdAt === visibleTimestamp);
      expect(pagedHistory.pages).toBeGreaterThan(1);
      expect(tiedEvents).toHaveLength(60);
      expect(new Set(tiedEvents.map((event) => `${event.kind}:${event.id}`)).size).toBe(60);
      expect(tiedEvents.map(({ kind }) => kind)).toEqual([
        ...Array.from({ length: 30 }, () => "key"),
        ...Array.from({ length: 30 }, () => "student"),
      ]);
      expect(JSON.parse(atob(pagedHistory.cursorValues[0])).createdAt).toBe(exactTimestamp);
      const { rows: expectedKeyIds } = await admin.query<{ id: number }>(
        "SELECT id FROM api_key_events WHERE user_id = 5 AND api_key_uid LIKE 'tie-key-%' ORDER BY id DESC",
      );
      const { rows: expectedStudentIds } = await admin.query<{ id: number }>(
        "SELECT id FROM student_state_audits WHERE user_id = 5 AND student_uid LIKE 'tie-student-%' ORDER BY id DESC",
      );
      expect(tiedEvents.slice(0, 30).map(({ id }) => id)).toEqual(expectedKeyIds.map(({ id }) => id));
      expect(tiedEvents.slice(30).map(({ id }) => id)).toEqual(expectedStudentIds.map(({ id }) => id));
      expect(
        (await readAllHistory("api", 11)).events.filter((event) => event.createdAt === visibleTimestamp),
      ).toHaveLength(30);
      const directTieEvents = (await readAllHistory("direct", 11)).events.filter(
        (event) => event.createdAt === visibleTimestamp,
      );
      expect(directTieEvents).toHaveLength(30);
      expect(directTieEvents.every(({ kind }) => kind === "key")).toBe(true);
      const storedOldRows = await admin.query(
        `SELECT
           (SELECT count(*)::int FROM api_key_events WHERE user_id = 5 AND api_key_uid = 'old-key') AS key_count,
           (SELECT count(*)::int FROM student_state_audits WHERE user_id = 5 AND student_uid = 'old-student') AS student_count`,
      );
      expect(storedOldRows.rows[0]).toEqual({ key_count: 1, student_count: 1 });
      expect(
        pagedHistory.events.some((event) => event.apiKeyUid === "foreign" || event.apiKeyUid === "foreign-tie-key"),
      ).toBe(false);
      expect(pagedHistory.events.some((event) => event.studentUid === "foreign-tie-student")).toBe(false);
      expect(
        pagedHistory.events.some((event) => event.apiKeyUid === "old-key" || event.studentUid === "old-student"),
      ).toBe(false);

      await admin.query(`CREATE FUNCTION fail_api_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.student_uid = 'student-rollback' THEN RAISE EXCEPTION 'audit failure'; END IF; RETURN NEW; END;
      $$`);
      await admin.query(
        "CREATE TRIGGER fail_api_audit_trigger BEFORE INSERT ON student_state_audits FOR EACH ROW EXECUTE FUNCTION fail_api_audit()",
      );
      await expect(
        registerApiRecruitedStudent(env, 5, "student-rollback", { tier: 5, weaponTier: 0 }, apiActor),
      ).rejects.toThrow();
      expect(
        (await admin.query("SELECT student_uid FROM student_states WHERE student_uid = 'student-rollback'")).rows,
      ).toHaveLength(0);

      // API relationship writes stay readable by the web relationship reader.
      await registerApiRecruitedStudent(env, 5, "student-bond-post", { tier: 5, weaponTier: 0, bond: 20 }, apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-post")).toEqual(
        expect.objectContaining({ currentLevel: 20, targetLevel: null, items: {} }),
      );
      await registerApiRecruitedStudent(env, 5, "student-bond-patch", { tier: 5, weaponTier: 0 }, apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-patch")).toBeNull();
      await patchApiRecruitedStudent(env, 5, "student-bond-patch", { bond: 30 }, apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-patch")).toEqual(
        expect.objectContaining({ currentLevel: 30, targetLevel: null }),
      );
      await deleteApiRecruitedStudent(env, 5, "student-bond-post", apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-post")).toBeNull();

      await upsertRelationshipLevel(env, 5, "student-bond-goal", 20, null, 40, { "gift-a": 2 }, "nullable");
      await registerApiRecruitedStudent(env, 5, "student-bond-goal", { tier: 5, weaponTier: 0 }, apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-goal")).toEqual(
        expect.objectContaining({ currentLevel: 20, targetLevel: 40, items: { "gift-a": 2 } }),
      );
      await deleteApiRecruitedStudent(env, 5, "student-bond-goal", apiActor);
      expect(await getRelationshipLevel(env, 5, "student-bond-goal")).toEqual(
        expect.objectContaining({ currentLevel: null, currentExp: null, targetLevel: 40, items: { "gift-a": 2 } }),
      );

      expect(await revokePersonalApiKey(env, 5, issued.key.uid)).toBe(true);
      expect(await authenticatePersonalApiKey(env, issued.token)).toEqual({ kind: "invalid" });
      expect(
        (
          await admin.query("SELECT action FROM api_key_events WHERE user_id = 5 AND api_key_uid = $1 ORDER BY id", [
            issued.key.uid,
          ])
        ).rows.map(({ action }) => action),
      ).toEqual(["issued", "revoked"]);
      const keyEventScopes = async (uid: string) =>
        (
          await admin.query<{ action: string; api_key_name: string; scopes: string[] | null }>(
            "SELECT action, api_key_name, scopes FROM api_key_events WHERE api_key_uid = $1 ORDER BY id",
            [uid],
          )
        ).rows;
      expect(await keyEventScopes(issued.key.uid)).toEqual([
        { action: "issued", api_key_name: "desktop sync", scopes: ["account:read", "account:write"] },
        { action: "revoked", api_key_name: "desktop sync", scopes: ["account:read", "account:write"] },
      ]);

      // Editing changes the name and scopes of an active key only; the token and expiry stay. The form sends the
      // values it started from; editKey uses the key's stored values as that base.
      const editKey = async (userId: number, uid: string, input: { name: string; scopes: ApiScope[] }) => {
        const current = (await getPersonalApiKeys(env, userId)).find((key) => key.uid === uid);
        return updatePersonalApiKey(env, userId, uid, {
          ...input,
          baseName: current?.name ?? "",
          baseScopes: current?.scopes ?? [],
        });
      };
      const editableKey = await createPersonalApiKey(env, 5, { name: "read only", scopes: ["account:read"] });
      const [editableBefore] = await db
        .select()
        .from(pgApiKeysTable)
        .where(eq(pgApiKeysTable.uid, editableKey.key.uid));
      const edited = await editKey(5, editableKey.key.uid, {
        name: "  read and write  ",
        scopes: ["account:write"],
      });
      expect(edited).toMatchObject({
        uid: editableKey.key.uid,
        name: "read and write",
        scopes: ["account:read", "account:write"],
      });
      const [editableAfter] = await db.select().from(pgApiKeysTable).where(eq(pgApiKeysTable.uid, editableKey.key.uid));
      expect(editableAfter).toMatchObject({
        name: "read and write",
        scopes: ["account:read", "account:write"],
        readScope: true,
        writeScope: true,
        keyHash: editableBefore.keyHash,
        keyPrefix: editableBefore.keyPrefix,
        expiresAt: editableBefore.expiresAt,
        revokedAt: null,
      });
      expect(await authenticatePersonalApiKey(env, editableKey.token)).toEqual({
        kind: "authenticated",
        key: expect.objectContaining({ uid: editableKey.key.uid, name: "read and write" }),
      });
      expect(await keyEventScopes(editableKey.key.uid)).toEqual([
        { action: "issued", api_key_name: "read only", scopes: ["account:read"] },
        { action: "updated", api_key_name: "read and write", scopes: ["account:read", "account:write"] },
      ]);
      // Narrowing is also allowed.
      await editKey(5, editableKey.key.uid, { name: "read only", scopes: ["account:read"] });
      expect((await keyEventScopes(editableKey.key.uid)).at(-1)).toEqual({
        action: "updated",
        api_key_name: "read only",
        scopes: ["account:read"],
      });
      // Saving the same name (after trimming) and scopes changes nothing and writes no event.
      expect(await editKey(5, editableKey.key.uid, { name: " read only ", scopes: ["account:read"] })).toMatchObject({
        name: "read only",
        scopes: ["account:read"],
      });

      for (const [input, field] of [
        [{ name: "   ", scopes: ["account:read"] }, "name"],
        [{ name: "x".repeat(81), scopes: ["account:read"] }, "name"],
        [{ name: "valid", scopes: [] }, "scopes"],
        [{ name: "valid", scopes: ["admin"] }, "scopes"],
      ] as const) {
        await expect(
          editKey(5, editableKey.key.uid, input as unknown as { name: string; scopes: ApiScope[] }),
        ).rejects.toMatchObject({ fields: [expect.objectContaining({ field })] });
      }
      expect(await editKey(6, editableKey.key.uid, { name: "foreign", scopes: ["account:read"] })).toBeNull();
      expect(await editKey(5, "missing-key", { name: "missing", scopes: ["account:read"] })).toBeNull();
      expect(await editKey(5, issued.key.uid, { name: "deleted", scopes: ["account:read"] })).toBeNull();
      const expiredKey = await createPersonalApiKey(env, 5, { name: "expired", scopes: ["account:read"] });
      await db
        .update(pgApiKeysTable)
        .set({ expiresAt: new Date(Date.now() - 1_000) })
        .where(eq(pgApiKeysTable.uid, expiredKey.key.uid));
      expect(await editKey(5, expiredKey.key.uid, { name: "renamed", scopes: ["account:read"] })).toBeNull();
      const [expiredAfter] = await db.select().from(pgApiKeysTable).where(eq(pgApiKeysTable.uid, expiredKey.key.uid));
      expect(expiredAfter.name).toBe("expired");
      expect((await keyEventScopes(expiredKey.key.uid)).map(({ action }) => action)).toEqual(["issued"]);
      expect((await keyEventScopes(editableKey.key.uid)).map(({ action }) => action)).toEqual([
        "issued",
        "updated",
        "updated",
      ]);

      // Adding the profile scope creates the account's personal API subject.
      expect(await db.select().from(pgApiUserSubjectsTable).where(eq(pgApiUserSubjectsTable.userId, 7))).toEqual([]);
      // The key holds the legacy students scopes, which the form cannot offer: a scope change keeps them.
      await editKey(7, "predeploy-write", { name: "predeploy write", scopes: ["profile"] });
      expect(await db.select().from(pgApiUserSubjectsTable).where(eq(pgApiUserSubjectsTable.userId, 7))).toHaveLength(
        1,
      );
      expect((await getPersonalApiKeys(env, 7)).find((key) => key.uid === "predeploy-write")?.scopes).toEqual([
        "profile",
        "students:read",
        "students:write",
      ]);
      // A key with only legacy scopes: the form submits no selectable scope, and a rename keeps the stored scopes.
      const legacyRename = await updatePersonalApiKey(env, 7, "legacy-read", {
        name: "legacy renamed",
        scopes: [],
        baseName: "legacy read",
        baseScopes: [],
      });
      expect(legacyRename).toMatchObject({ name: "legacy renamed", scopes: ["students:read"] });
      // A form opened before another tab removed account:write saves only its name and keeps the newer scopes.
      const staleKey = await createPersonalApiKey(env, 5, { name: "stale form", scopes: ["account:write"] });
      await editKey(5, staleKey.key.uid, { name: "stale form", scopes: ["account:read"] });
      expect(
        await updatePersonalApiKey(env, 5, staleKey.key.uid, {
          name: "renamed in old tab",
          scopes: ["account:read", "account:write"],
          baseName: "stale form",
          baseScopes: ["account:read", "account:write"],
        }),
      ).toMatchObject({ name: "renamed in old tab", scopes: ["account:read"] });
      // The same old tab then adds goals:read: only that addition is applied, so account:write stays removed.
      expect(
        await updatePersonalApiKey(env, 5, staleKey.key.uid, {
          name: "renamed in old tab",
          scopes: ["account:read", "account:write", "goals:read"],
          baseName: "renamed in old tab",
          baseScopes: ["account:read", "account:write"],
        }),
      ).toMatchObject({ scopes: ["account:read", "goals:read"] });

      const keyHistory = (await getApiAuditHistory(env, 5, { limit: 100, filter: "direct" })).events.filter(
        (event) => event.kind === "key" && event.apiKeyUid === editableKey.key.uid,
      );
      expect(keyHistory.map(({ action, scopes }) => ({ action, scopes }))).toEqual([
        { action: "updated", scopes: ["account:read"] },
        { action: "updated", scopes: ["account:read", "account:write"] },
        { action: "issued", scopes: ["account:read"] },
      ]);
      const legacyHistory = (await getApiAuditHistory(env, 7, { limit: 100, filter: "direct" })).events.filter(
        (event) => event.kind === "key",
      );
      expect(legacyHistory.map(({ apiKeyUid, action, scopes }) => ({ apiKeyUid, action, scopes }))).toEqual([
        { apiKeyUid: "legacy-read", action: "updated", scopes: ["students:read"] },
        { apiKeyUid: "predeploy-write", action: "updated", scopes: ["profile", "students:read", "students:write"] },
        { apiKeyUid: "legacy-read", action: "issued", scopes: null },
      ]);
      const studentAudits = await admin.query(
        "SELECT source, api_key_uid, api_key_name FROM student_state_audits WHERE student_uid = 'student-a'",
      );
      const apiAudits = studentAudits.rows.filter(({ source }) => source === "api");
      const webAudits = studentAudits.rows.filter(({ source }) => source === "student_growth");
      expect(apiAudits).toHaveLength(3);
      expect(apiAudits.every((row) => row.api_key_uid === issued.key.uid && row.api_key_name === "desktop sync")).toBe(
        true,
      );
      expect(webAudits).toHaveLength(1);
      expect(webAudits[0]).toEqual(expect.objectContaining({ api_key_uid: null, api_key_name: null }));

      const oauth = await createOAuthApplication(env, 5, {
        name: "  OAuth tool  ",
        redirectUris: ["https://tool.example/callback"],
        scopes: ["profile"],
      });
      expect(oauth.application.name).toBe("OAuth tool");
      expect(oauth.application.clientId).toMatch(/^mllg_oc_[a-f0-9]{32}$/);
      expect(oauth.clientSecret).toMatch(/^mllg_os_[a-f0-9]{64}$/);
      const [storedOAuthApplication] = await db
        .select()
        .from(pgOAuthApplicationsTable)
        .where(eq(pgOAuthApplicationsTable.uid, oauth.application.uid));
      expect(storedOAuthApplication.clientSecretHash).not.toContain(oauth.clientSecret);
      expect(storedOAuthApplication.clientSecretHash).toMatch(/^[a-f0-9]{64}$/);
      expect(await getOAuthApplications(env, 6)).toEqual([]);
      expect(await getOAuthApplicationForClient(env, oauth.application.clientId)).toMatchObject({
        ownerUsername: "owner",
        application: { uid: oauth.application.uid },
      });
      expect(
        await updateOwnedOAuthApplication(env, 6, oauth.application.uid, {
          name: "foreign edit",
          redirectUris: oauth.application.redirectUris,
          scopes: ["profile"],
        }),
      ).toBeNull();

      const issueCode = (
        scopes: Array<"profile" | "account:read" | "account:write">,
        codeChallenge: string | null = null,
        expectedGrantId?: number,
      ) =>
        issueOAuthAuthorizationCode(env, {
          applicationId: oauth.application.id,
          applicationUid: oauth.application.uid,
          applicationName: oauth.application.name,
          userId: 5,
          redirectUri: oauth.application.redirectUris[0],
          scopes,
          codeChallenge,
          ...(expectedGrantId !== undefined ? { expectedGrantId } : {}),
        });
      const firstCode = await issueCode(["profile"]);
      const firstCodeHash = createHash("sha256").update(firstCode).digest("hex");
      const [storedAuthorization] = await db
        .select()
        .from(pgOAuthAuthorizationCodesTable)
        .where(eq(pgOAuthAuthorizationCodesTable.codeHash, firstCodeHash));
      expect(storedAuthorization.codeHash).not.toContain(firstCode);
      expect(storedAuthorization.usedAt).toBeNull();
      expect(storedAuthorization.expiresAt.getTime() - storedAuthorization.createdAt.getTime()).toBe(5 * 60 * 1000);
      await expect(
        exchangeOAuthAuthorizationCode(env, {
          clientId: oauth.application.clientId,
          clientSecret: oauth.clientSecret,
          code: firstCode,
          redirectUri: "https://tool.example/other",
          codeVerifier: null,
        }),
      ).rejects.toBeInstanceOf(OAuthInvalidGrantError);
      const firstToken = await exchangeOAuthAuthorizationCode(env, {
        clientId: oauth.application.clientId,
        clientSecret: oauth.clientSecret,
        code: firstCode,
        redirectUri: oauth.application.redirectUris[0],
        codeVerifier: null,
      });
      expect(firstToken.scopes).toEqual(["profile"]);
      expect(firstToken.accessToken).toMatch(/^mllg_ot_[a-f0-9]{64}$/);
      const firstTokenHash = createHash("sha256").update(firstToken.accessToken).digest("hex");
      const [storedToken] = await db
        .select()
        .from(pgOAuthAccessTokensTable)
        .where(eq(pgOAuthAccessTokensTable.tokenHash, firstTokenHash));
      expect(storedToken.tokenHash).not.toContain(firstToken.accessToken);
      expect(storedToken.expiresAt.getUTCFullYear()).toBe(storedToken.issuedAt.getUTCFullYear() + 1);
      expect(await authenticateOAuthAccessToken(env, firstToken.accessToken)).toMatchObject({
        kind: "authenticated",
        principal: { scopes: ["profile"], applicationUid: oauth.application.uid },
      });
      await expect(
        exchangeOAuthAuthorizationCode(env, {
          clientId: oauth.application.clientId,
          clientSecret: oauth.clientSecret,
          code: firstCode,
          redirectUri: oauth.application.redirectUris[0],
          codeVerifier: null,
        }),
      ).rejects.toBeInstanceOf(OAuthInvalidGrantError);

      const expandedApplication = await updateOwnedOAuthApplication(env, 5, oauth.application.uid, {
        name: oauth.application.name,
        redirectUris: oauth.application.redirectUris,
        scopes: ["profile", "account:write"],
      });
      expect(expandedApplication?.scopes).toEqual(["profile", "account:read", "account:write"]);
      const verifier = "v".repeat(43);
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const expandedCode = await issueCode(["profile", "account:read", "account:write"], challenge);
      const [expandedGrant] = await db
        .select()
        .from(pgOAuthGrantsTable)
        .where(eq(pgOAuthGrantsTable.applicationId, oauth.application.id));
      expect(expandedGrant.scopes).toEqual(["profile", "account:read", "account:write"]);
      await expect(
        exchangeOAuthAuthorizationCode(env, {
          clientId: oauth.application.clientId,
          clientSecret: oauth.clientSecret,
          code: expandedCode,
          redirectUri: oauth.application.redirectUris[0],
          codeVerifier: "x".repeat(43),
        }),
      ).rejects.toBeInstanceOf(OAuthInvalidGrantError);
      const expandedToken = await exchangeOAuthAuthorizationCode(env, {
        clientId: oauth.application.clientId,
        clientSecret: oauth.clientSecret,
        code: expandedCode,
        redirectUri: oauth.application.redirectUris[0],
        codeVerifier: verifier,
      });
      expect(expandedToken.scopes).toEqual(["profile", "account:read", "account:write"]);
      expect(
        (await getApiAuditHistory(env, 5, { limit: 50, filter: "direct" })).events.some(
          (event) => event.kind === "connection" && event.action === "scopes_expanded",
        ),
      ).toBe(true);

      await updateOwnedOAuthApplication(env, 5, oauth.application.uid, {
        name: oauth.application.name,
        redirectUris: oauth.application.redirectUris,
        scopes: ["profile"],
      });
      expect(await authenticateOAuthAccessToken(env, expandedToken.accessToken)).toMatchObject({
        kind: "authenticated",
        principal: { scopes: ["profile", "account:read", "account:write"] },
      });
      const reducedCode = await issueCode(["profile"]);
      const reducedToken = await exchangeOAuthAuthorizationCode(env, {
        clientId: oauth.application.clientId,
        clientSecret: oauth.clientSecret,
        code: reducedCode,
        redirectUri: oauth.application.redirectUris[0],
        codeVerifier: null,
      });
      expect(reducedToken.scopes).toEqual(["profile"]);

      const oldConnection = (await getOAuthConnections(env, 5))[0];
      expect(oldConnection.lastUsedAt).toBeInstanceOf(Date);
      expect(await disconnectOAuthGrant(env, 5, oldConnection.id)).toBe(true);
      expect(await authenticateOAuthAccessToken(env, firstToken.accessToken)).toEqual({ kind: "invalid" });
      expect(await authenticateOAuthAccessToken(env, expandedToken.accessToken)).toEqual({ kind: "invalid" });
      expect(await authenticateOAuthAccessToken(env, reducedToken.accessToken)).toEqual({ kind: "invalid" });
      expect(await disconnectOAuthGrant(env, 6, oldConnection.id)).toBe(false);
      expect(await getOAuthConnections(env, 5)).toEqual([]);
      await expect(issueCode(["profile"], null, oldConnection.id)).rejects.toBeInstanceOf(OAuthInvalidGrantError);
      expect(await getOAuthConnections(env, 5)).toEqual([]);

      const reconnectedCode = await issueCode(["profile"]);
      const [reconnectedGrant] = await db
        .select()
        .from(pgOAuthGrantsTable)
        .where(eq(pgOAuthGrantsTable.applicationId, oauth.application.id))
        .orderBy(desc(pgOAuthGrantsTable.id));
      expect(reconnectedGrant.subject).not.toBe(expandedGrant.subject);
      const rotated = await regenerateOAuthClientSecret(env, 5, oauth.application.uid);
      expect(rotated?.clientSecret).toMatch(/^mllg_os_[a-f0-9]{64}$/);
      await expect(
        exchangeOAuthAuthorizationCode(env, {
          clientId: oauth.application.clientId,
          clientSecret: oauth.clientSecret,
          code: reconnectedCode,
          redirectUri: oauth.application.redirectUris[0],
          codeVerifier: null,
        }),
      ).rejects.toBeInstanceOf(OAuthInvalidClientError);
      const reconnectedToken = await exchangeOAuthAuthorizationCode(env, {
        clientId: oauth.application.clientId,
        clientSecret: rotated?.clientSecret ?? "",
        code: reconnectedCode,
        redirectUri: oauth.application.redirectUris[0],
        codeVerifier: null,
      });
      expect(await authenticateOAuthAccessToken(env, reconnectedToken.accessToken)).toMatchObject({
        kind: "authenticated",
        principal: { subject: reconnectedGrant.subject },
      });

      const expiredCode = await issueCode(["profile"]);
      const expiredCodeHash = createHash("sha256").update(expiredCode).digest("hex");
      await db
        .update(pgOAuthAuthorizationCodesTable)
        .set({ expiresAt: new Date(Date.now() - 1_000) })
        .where(eq(pgOAuthAuthorizationCodesTable.codeHash, expiredCodeHash));
      await expect(
        exchangeOAuthAuthorizationCode(env, {
          clientId: oauth.application.clientId,
          clientSecret: rotated?.clientSecret ?? "",
          code: expiredCode,
          redirectUri: oauth.application.redirectUris[0],
          codeVerifier: null,
        }),
      ).rejects.toBeInstanceOf(OAuthInvalidGrantError);

      expect(await deleteOwnedOAuthApplication(env, 6, oauth.application.uid)).toBe(false);
      expect(await deleteOwnedOAuthApplication(env, 5, oauth.application.uid)).toBe(true);
      expect(await authenticateOAuthAccessToken(env, reconnectedToken.accessToken)).toEqual({ kind: "invalid" });
      expect(await getOAuthConnections(env, 5)).toEqual([]);
      const connectionHistory = (await getApiAuditHistory(env, 5, { limit: 50, filter: "direct" })).events.filter(
        (event) => event.kind === "connection",
      );
      expect(connectionHistory.map(({ action }) => action)).toEqual(
        expect.arrayContaining(["connected", "scopes_expanded", "disconnected"]),
      );
      expect(connectionHistory.some((event) => event.disconnectReason === "application_deleted")).toBe(true);
      expect(connectionHistory.every((event) => event.oauthApplicationName === "OAuth tool")).toBe(true);
      const connectionSnapshots = await db.select().from(pgOAuthConnectionEventsTable);
      expect(connectionSnapshots.map(({ action }) => action)).toEqual(
        expect.arrayContaining(["connected", "scopes_expanded", "disconnected"]),
      );
    } finally {
      if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  }, 60_000);
});
