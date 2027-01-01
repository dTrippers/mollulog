import { expect, it, jest } from "@jest/globals";
import type { Client } from "pg";

const projection = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock("~/models/recruited-student", () => ({
  upsertRecruitedStudentFromRecruitmentResultInTransaction: projection,
}));

import {
  addPostgresRecruitedStudentToResult,
  completePostgresRecruitmentResultWithStudents,
  removePostgresRecruitedStudentFromResult,
  upsertPostgresRecruitmentResult,
} from "~/db/postgres/recruitment-results";

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive } as unknown as Env;

it("projects recruited students inside the PostgreSQL transaction", async () => {
  const events: string[] = [];
  let resultSelectCount = 0;
  const savedResultRow = [
    1,
    "result-1",
    10,
    "group-1",
    "content-1",
    new Date("2026-08-01T00:00:00.000Z"),
    [{ studentUid: "student-1", tier: 3, pickup: true }],
    [],
    null,
    null,
    null,
    "post-1",
    new Date("2026-08-01T00:00:00.000Z"),
    new Date("2026-08-01T00:00:00.000Z"),
  ];
  const query = jest.fn(async (config: { text: string } | string) => {
    const text = typeof config === "string" ? config : config.text;
    events.push(text);
    if (text.includes('from "recruitment_results"')) {
      resultSelectCount += 1;
      return resultSelectCount === 1 ? { rows: [], rowCount: 0 } : { rows: [savedResultRow], rowCount: 1 };
    }
    if (text.includes('insert into "community_posts"')) return { rows: [["post-1"]], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => {
      events.push("client.end");
    }),
    query,
  } as unknown as Client;
  projection.mockImplementation(async () => {
    events.push("projection");
  });

  await expect(
    upsertPostgresRecruitmentResult(
      env,
      10,
      {
        recruitmentGroupUid: "group-1",
        contentUid: "content-1",
        comment: "result comment",
        recruitedStudents: [{ studentUid: "student-1", tier: 3, pickup: true }],
      },
      { createClient: () => client },
    ),
  ).resolves.toMatchObject({ uid: "result-1", commentPostUid: "post-1" });

  const commitIndex = events.findIndex((event) => event.toLowerCase() === "commit");
  const projectionIndex = events.indexOf("projection");
  expect(commitIndex).toBeGreaterThanOrEqual(0);
  expect(projectionIndex).toBeGreaterThanOrEqual(0);
  expect(projectionIndex).toBeLessThan(commitIndex);
  expect(projection).toHaveBeenCalledWith(expect.anything(), 10, "student-1", 3);
  expect(events.some((event) => event.includes('insert into "community_posts"'))).toBe(true);
});

it("rolls back the result when the in-transaction projection fails", async () => {
  const events: string[] = [];
  const existingResultRow = [
    1,
    "result-1",
    10,
    "group-1",
    "content-1",
    new Date("2026-08-01T00:00:00.000Z"),
    [{ studentUid: "student-1", tier: 3, pickup: true }],
    [],
    null,
    null,
    null,
    "post-1",
    new Date("2026-08-01T00:00:00.000Z"),
    new Date("2026-08-01T00:00:00.000Z"),
  ];
  const query = jest.fn(async (config: { text: string } | string) => {
    const text = typeof config === "string" ? config : config.text;
    events.push(text);
    if (text.includes('from "recruitment_results"')) return { rows: [existingResultRow], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => events.push("client.end")),
    query,
  } as unknown as Client;
  projection.mockImplementationOnce(async () => {
    events.push("projection-failure");
    throw new Error("projection failed");
  });
  projection.mockResolvedValue(undefined);

  const input = { recruitmentGroupUid: "group-1", contentUid: "content-1" };
  await expect(upsertPostgresRecruitmentResult(env, 10, input, { createClient: () => client })).rejects.toThrow(
    "projection failed",
  );
  const firstCommit = events.findIndex((event) => event.toLowerCase() === "commit");
  const firstRollback = events.findIndex((event) => event.toLowerCase() === "rollback");
  const firstFailure = events.indexOf("projection-failure");
  expect(firstFailure).toBeGreaterThanOrEqual(0);
  expect(firstRollback).toBeGreaterThan(firstFailure);
  expect(firstCommit).toBe(-1);

  await expect(upsertPostgresRecruitmentResult(env, 10, input, { createClient: () => client })).resolves.toMatchObject({
    uid: "result-1",
    commentPostUid: "post-1",
  });
  expect(events.filter((event) => event.includes('insert into "community_posts"'))).toHaveLength(0);
});

it("projects only the added student while preserving the committed result", async () => {
  const existingResultRow = [
    1,
    "result-1",
    10,
    "group-1",
    "content-1",
    new Date("2026-08-01T00:00:00.000Z"),
    [{ studentUid: "student-1", tier: 3, pickup: true }],
    [{ studentUid: "exchange-1", tier: 2, pickup: false }],
    null,
    null,
    null,
    null,
    new Date("2026-08-01T00:00:00.000Z"),
    new Date("2026-08-01T00:00:00.000Z"),
  ];
  const query = jest.fn(async (config: { text: string } | string) => {
    const text = typeof config === "string" ? config : config.text;
    if (text.includes('from "recruitment_results"')) return { rows: [existingResultRow], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined),
    query,
  } as unknown as Client;
  projection.mockClear();
  projection.mockResolvedValue(undefined);

  await addPostgresRecruitedStudentToResult(
    env,
    10,
    { recruitmentGroupUid: "group-1", studentUid: "student-2", tier: 4 },
    { createClient: () => client },
  );

  expect(projection).toHaveBeenCalledTimes(1);
  expect(projection).toHaveBeenCalledWith(expect.anything(), 10, "student-2", 4);
});

it("does not project when removing a student", async () => {
  const existingResultRow = [
    1,
    "result-1",
    10,
    "group-1",
    "content-1",
    new Date("2026-08-01T00:00:00.000Z"),
    [{ studentUid: "student-1", tier: 3, pickup: true }],
    [{ studentUid: "exchange-1", tier: 2, pickup: false }],
    null,
    null,
    null,
    null,
    new Date("2026-08-01T00:00:00.000Z"),
    new Date("2026-08-01T00:00:00.000Z"),
  ];
  const query = jest.fn(async (config: { text: string } | string) => {
    const text = typeof config === "string" ? config : config.text;
    if (text.includes('from "recruitment_results"')) return { rows: [existingResultRow], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined),
    query,
  } as unknown as Client;
  projection.mockClear();
  projection.mockResolvedValue(undefined);

  await expect(
    removePostgresRecruitedStudentFromResult(env, 10, "group-1", "student-1", { createClient: () => client }),
  ).resolves.toBeTruthy();

  expect(projection).not.toHaveBeenCalled();
});

function resultRow(recruited: unknown[], exchanged: unknown[]) {
  const at = new Date("2026-08-01T00:00:00.000Z");
  return [1, "result-1", 10, "group-1", "content-1", null, recruited, exchanged, null, null, null, null, at, at];
}

function completionClient(existingRow: unknown[] | null) {
  const writes: unknown[][] = [];
  let selects = 0;
  const query = jest.fn(async (config: { text: string } | string, params?: unknown[]) => {
    const text = typeof config === "string" ? config : config.text;
    if (text.includes('insert into "recruitment_results"')) {
      writes.push(params ?? []);
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('from "recruitment_results"')) {
      // The first read finds the stored result; the read after the write returns the saved row.
      selects += 1;
      const row = selects === 1 ? existingRow : (existingRow ?? resultRow([], []));
      return row ? { rows: [row], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
  const client = {
    connect: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined),
    query,
  } as unknown as Client;
  // The insert and its conflict update each carry the recruited and exchanged student lists; take the insert's.
  const savedStudents = () =>
    writes.map((values) =>
      values
        .filter((value) => typeof value === "string" && value.startsWith("["))
        .slice(0, 2)
        .map((value) => JSON.parse(value as string)),
    );
  return { client, savedStudents };
}

it("adds completion students to the stored ones without replacing them", async () => {
  const { client, savedStudents } = completionClient(
    resultRow(
      [{ studentUid: "student-1", tier: 5, pickup: true }],
      [{ studentUid: "exchange-1", tier: 3, pickup: true }],
    ),
  );
  projection.mockClear();
  projection.mockResolvedValue(undefined);

  await completePostgresRecruitmentResultWithStudents(
    env,
    10,
    {
      recruitmentGroupUid: "group-1",
      contentUid: "content-1",
      recruitedStudents: [
        { studentUid: "student-1", tier: 3, pickup: true },
        { studentUid: "student-2", tier: 2, pickup: true },
        { studentUid: "exchange-1", tier: 3, pickup: true },
      ],
    },
    { createClient: () => client },
  );

  expect(savedStudents()[0]).toEqual([
    [
      { studentUid: "student-1", tier: 5, pickup: true },
      { studentUid: "student-2", tier: 2, pickup: true },
    ],
    [{ studentUid: "exchange-1", tier: 3, pickup: true }],
  ]);
  expect(projection).toHaveBeenCalledTimes(1);
  expect(projection).toHaveBeenCalledWith(expect.anything(), 10, "student-2", 2);
});

it("saves a completion without students when none are given", async () => {
  const { client, savedStudents } = completionClient(null);
  projection.mockClear();

  await completePostgresRecruitmentResultWithStudents(
    env,
    10,
    { recruitmentGroupUid: "group-1", contentUid: "content-1", recruitedStudents: [] },
    { createClient: () => client },
  );

  expect(savedStudents()[0]).toEqual([[], []]);
  expect(projection).not.toHaveBeenCalled();
});
