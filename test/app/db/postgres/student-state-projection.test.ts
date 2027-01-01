import { describe, expect, it } from "@jest/globals";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { pgStudentStatesTable } from "~/db/postgres/schema";
import { type StudentStateWriteMode, withStudentStateProjection } from "~/db/postgres/student-state-projection";

function fixture(mode: StudentStateWriteMode, uids: string[], failAt?: number) {
  const statements: string[] = [];
  const audits: unknown[][] = [];
  const nullable = mode === "nullable";
  let updated = false;
  const client = {
    async query({ text }: { text: string }, params: unknown[]) {
      statements.push(text);
      if (text.includes('from "student_state_migration_control"')) return { rows: [[nullable]] };
      if (text.includes(nullable ? 'from "student_states"' : 'from "recruited_students"')) {
        const rows = [...new Set(uids)]
          .filter((uid) => params.includes(uid))
          .map((uid) => {
            const tier = updated && uid !== "unchanged" ? 4 : 3;
            // Drizzle reads positional rows. Only the UID and tier fields vary.
            if (!nullable) return [`row-${uid}`, uid, tier, ...Array(16).fill(null), "2026-01-01T00:00:00.000000Z"];
            const row: Record<string, unknown> = { id: 1, uid: `row-${uid}`, userId: 42, studentUid: uid, tier };
            return Object.keys(getTableColumns(pgStudentStatesTable)).map((key) => row[key] ?? null);
          });
        return { rows };
      }
      if (text.startsWith('insert into "student_state_audits"')) {
        audits.push(params);
        if (audits.length === failAt) throw new Error("audit failed");
      }
      return { rows: [] };
    },
  } as unknown as Client;
  const run = () =>
    drizzle(client).transaction((tx) =>
      withStudentStateProjection(
        tx,
        42,
        uids,
        "api",
        async () => {
          updated = true;
          return "saved";
        },
        "ref",
        mode,
        nullable
          ? { oauthApplicationUid: "app", oauthApplicationName: "App" }
          : { apiKeyUid: "key", apiKeyName: "Key" },
      ),
    );
  return { statements, audits, run };
}

describe.each(["legacy", "nullable"] as const)("%s student state audits", (mode) => {
  it("batches only changed students once in UID order with actor and snapshots", async () => {
    const { run, audits, statements } = fixture(mode, ["z", "unchanged", "a", "z"]);
    await expect(run()).resolves.toBe("saved");
    expect(statements.at(-1)).toBe("commit");
    expect(audits).toHaveLength(1);
    const actor = mode === "nullable" ? [null, null, "app", "App"] : ["key", "Key", null, null];
    expect(audits[0]).toHaveLength(22);
    for (const [index, uid] of ["a", "z"].entries()) {
      const row = audits[0].slice(index * 11, index * 11 + 11);
      expect(row.slice(0, 9)).toEqual([42, uid, 42, ...actor, "api", "ref"]);
      const field = mode === "nullable" ? "state" : "recruited";
      expect(JSON.parse(String(row[9]))[field]).toMatchObject({ studentUid: uid, tier: 3 });
      expect(JSON.parse(String(row[10]))[field]).toMatchObject({ studentUid: uid, tier: 4 });
    }
  });
  it("skips the insert when no snapshot changes", async () => {
    const { run, audits } = fixture(mode, ["unchanged"]);
    await run();
    expect(audits).toHaveLength(0);
  });
  it("rolls back the transaction if the second batch fails", async () => {
    const { run, audits, statements } = fixture(
      mode,
      Array.from({ length: 501 }, (_, i) => String(i)),
      2,
    );
    await expect(run()).rejects.toThrow();
    expect(audits.map((row) => row.length)).toEqual([500 * 11, 11]);
    expect(statements.at(-1)).toBe("rollback");
    expect(statements).not.toContain("commit");
  });
});
