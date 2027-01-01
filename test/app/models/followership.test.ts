import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { FakePostgresClient } from "../../helpers/fake-postgres";

const mockWithIdentityDatabase = jest.fn();
const mockIdentityDb = {
  select: jest.fn(),
  insert: jest.fn(),
};

jest.mock("~/db/postgres/identity", () => ({
  withIdentityDatabase: (...args: unknown[]) => mockWithIdentityDatabase(...args),
}));

import { follow, getFollowershipLists, getFollowershipSummary, unfollow } from "~/models/followership";

beforeEach(() => {
  jest.clearAllMocks();
  let countCall = 0;
  let relationshipCall = 0;
  mockIdentityDb.select.mockImplementation((selection: unknown) => {
    const selectionRecord = selection as Record<string, unknown>;
    const keys = Object.keys(selectionRecord);
    if (keys.includes("count")) {
      const value = countCall++ === 0 ? [{ count: 2 }] : [{ count: 2 }];
      return createBuilder(value);
    }
    if (keys.includes("sensei")) {
      return createBuilder([
        {
          sensei: {
            id: 2,
            uid: "sensei-2",
            username: "sensei2",
            friendCode: null,
            profileStudentId: null,
            bio: null,
            active: true,
            role: "guest",
            profileVisibility: "public",
          },
        },
      ]);
    }
    if (keys.includes("id")) {
      const value = relationshipCall++ === 0 ? [{ id: 1 }] : [{ id: 1 }];
      return createBuilder(value);
    }
    throw new Error(`Unexpected select: ${keys.join(",")}`);
  });
  const onConflictDoNothing = jest.fn(async () => undefined);
  const values = jest.fn(() => ({ onConflictDoNothing }));
  mockIdentityDb.insert.mockReturnValue({ values });
  mockWithIdentityDatabase.mockImplementation(async (_env, _name, operation: unknown) =>
    (operation as (db: typeof mockIdentityDb) => unknown)(mockIdentityDb),
  );
});

function createBuilder(value: unknown) {
  const builder = Promise.resolve(value) as Promise<unknown> & Record<string, (...args: unknown[]) => unknown>;
  builder.from = () => builder;
  builder.innerJoin = () => builder;
  builder.where = () => builder;
  builder.limit = async () => value;
  return builder;
}

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } } as unknown as Env;

describe("PostgreSQL followership model", () => {
  it("returns counts and viewer relationships from PostgreSQL", async () => {
    await expect(getFollowershipSummary(env, 1, 2)).resolves.toEqual({
      followerCount: 2,
      followingCount: 2,
      followed: true,
      following: true,
    });
    expect(mockWithIdentityDatabase).toHaveBeenCalledWith(
      env,
      "followership_summary",
      expect.any(Function),
      expect.any(Object),
    );
  });

  it("loads following and follower profiles through one identity operation", async () => {
    await expect(getFollowershipLists(env, 1, 9, { ctx: {} as ExecutionContext })).resolves.toEqual({
      following: [expect.objectContaining({ id: 2 })],
      followers: [expect.objectContaining({ id: 2 })],
    });
    expect(mockWithIdentityDatabase).toHaveBeenCalledTimes(1);
    expect(mockWithIdentityDatabase).toHaveBeenCalledWith(
      env,
      "followership_lists",
      expect.any(Function),
      expect.objectContaining({ ctx: expect.anything() }),
    );
  });

  it("uses a conflict-safe insert for repeated follows", async () => {
    await follow(env, 1, 2);
    expect(mockIdentityDb.insert).toHaveBeenCalled();
    const insertBuilder = mockIdentityDb.insert.mock.results[0]?.value as { values: jest.Mock };
    expect(insertBuilder.values).toBeDefined();
    const valuesBuilder = insertBuilder.values.mock.results[0]?.value as { onConflictDoNothing: jest.Mock };
    expect(valuesBuilder.onConflictDoNothing).toHaveBeenCalledWith({ target: expect.any(Array) });
  });

  it("unfollows only the named followee of the follower", async () => {
    const db = new FakePostgresClient({
      followerships: [
        { id: 1, followerId: 1, followeeId: 2 },
        { id: 2, followerId: 1, followeeId: 3 },
        { id: 3, followerId: 4, followeeId: 2 },
      ],
    });
    mockWithIdentityDatabase.mockImplementation(async (_env, _name, operation: unknown) =>
      (operation as (value: unknown) => unknown)(drizzle(db as unknown as Client)),
    );

    await unfollow(env, 1, 2);

    expect(db.statements).toEqual([
      'delete from "followerships" where ("followerships"."follower_id" = $1 and "followerships"."followee_id" = $2)',
    ]);
    expect(db.parameters).toEqual([[1, 2]]);
    expect(db.tables.followerships.map((row) => row.id)).toEqual([2, 3]);
  });
});
