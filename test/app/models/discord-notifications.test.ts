import { describe, expect, it, jest } from "@jest/globals";
import {
  DiscordIdentityAlreadyLinkedError,
  DiscordNotificationSettingsInconsistentError,
  DiscordNotificationValidationError,
  getDiscordNotificationState,
  parseDiscordNotificationSettingsForm,
  saveDiscordNotificationSettings,
  unlinkDiscordConnection,
  upsertPendingDiscordConnection,
} from "~/models/discord-notifications.server";

jest.mock("~/lib/postgres.server", () => ({
  withPostgresClient: async (env: { __pgClient: unknown }, operation: (client: unknown) => Promise<unknown>) =>
    operation(env.__pgClient),
}));

const existingEffectiveAt = new Date("2026-08-01T00:00:00.000Z");
const laterEffectiveAt = new Date("2026-09-02T00:00:00.000Z");
const PREFERENCE_KEYS_FOR_TEST = [
  "event-start",
  "event-end",
  "reward-exchange-end",
  "recruitment-start",
  "shop-reset",
  "coupon-expiry",
  "feedback-reply",
  "event-opinion-reply",
] as const;

function preferenceRows(leadHours = 24, effectiveAt = existingEffectiveAt) {
  return [
    { notification_type: "event-start", enabled: true, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "event-end", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "reward-exchange-end", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "recruitment-start", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "shop-reset", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "coupon-expiry", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "feedback-reply", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
    { notification_type: "event-opinion-reply", enabled: false, lead_hours: leadHours, effective_at: effectiveAt },
  ];
}

describe("Discord notification settings boundary", () => {
  it("validates explicit settings and all eight independent trigger values", () => {
    const form = new FormData();
    form.set("eventStartEnabled", "true");
    form.set("eventEndEnabled", "false");
    form.set("rewardExchangeEndEnabled", "true");
    form.set("recruitmentStartEnabled", "false");
    form.set("shopResetEnabled", "true");
    form.set("couponExpiryEnabled", "true");
    form.set("feedbackReplyEnabled", "false");
    form.set("eventOpinionReplyEnabled", "true");
    form.set("leadHours", "23");
    expect(parseDiscordNotificationSettingsForm(form)).toEqual({
      eventStartEnabled: true,
      eventEndEnabled: false,
      rewardExchangeEndEnabled: true,
      recruitmentStartEnabled: false,
      shopResetEnabled: true,
      couponExpiryEnabled: true,
      feedbackReplyEnabled: false,
      eventOpinionReplyEnabled: true,
      leadHours: 23,
    });
  });

  it("keeps identity uniqueness as an explicit operational error", () => {
    expect(new DiscordIdentityAlreadyLinkedError().message).toContain("다른 선생님");
  });

  it("rejects a lead time outside the supported range", () => {
    const form = new FormData();
    form.set("leadHours", "25");
    expect(() => parseDiscordNotificationSettingsForm(form)).toThrow(DiscordNotificationValidationError);
  });

  it("frees only the Discord channel while cancelling that channel's unfinished jobs", async () => {
    const statements: string[] = [];
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("select uid from notification_channels")) {
          return { rows: [{ uid: "channel-1" }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await unlinkDiscordConnection(env, 7, { now: () => new Date("2026-09-01T00:00:00.000Z") });

    expect(statements[0]).toBe("BEGIN");
    expect(statements.at(-1)).toBe("COMMIT");
    expect(statements.some((statement) => statement.startsWith("delete from notification_channels"))).toBe(true);
    expect(
      statements.some(
        (statement) => statement.startsWith("update notification_jobs") && statement.includes("'blocked'"),
      ),
    ).toBe(true);
    expect(statements.some((statement) => statement.startsWith("delete from notification_preferences"))).toBe(false);
  });

  it("writes the shared lead time to all eight preference rows transactionally", async () => {
    const statements: string[] = [];
    const insertValues: unknown[][] = [];
    const client = {
      async query(text: string, values: readonly unknown[] = []) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: preferenceRows(), rowCount: 8 };
        }
        if (normalized.startsWith("insert into notification_preferences")) {
          insertValues.push([...values]);
        }
        return { rows: [], rowCount: 1 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    const saved = await saveDiscordNotificationSettings(
      env,
      7,
      {
        eventStartEnabled: true,
        eventEndEnabled: true,
        rewardExchangeEndEnabled: false,
        recruitmentStartEnabled: false,
        shopResetEnabled: false,
        couponExpiryEnabled: false,
        feedbackReplyEnabled: true,
        eventOpinionReplyEnabled: false,
        leadHours: 12,
      },
      { now: () => laterEffectiveAt },
    );

    expect(saved.effectiveAt).toBe(laterEffectiveAt.toISOString());
    expect(insertValues).toHaveLength(1);
    expect(statements.filter((statement) => statement.startsWith("insert into notification_preferences"))).toHaveLength(
      1,
    );
    expect(insertValues[0]).toEqual(
      expect.arrayContaining([
        "event-start",
        "event-end",
        "reward-exchange-end",
        "recruitment-start",
        "shop-reset",
        "coupon-expiry",
        "feedback-reply",
        "event-opinion-reply",
        12,
      ]),
    );
  });

  it("preserves reactive effective times on a lead-hours-only save while resetting schedule times", async () => {
    const insertValues: unknown[][] = [];
    const storedPreferences = preferenceRows().map((row) =>
      row.notification_type === "feedback-reply" || row.notification_type === "event-opinion-reply"
        ? { ...row, enabled: true }
        : row,
    );
    const client = {
      async query(text: string, values: readonly unknown[] = []) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: storedPreferences, rowCount: storedPreferences.length };
        }
        if (normalized.startsWith("insert into notification_preferences")) {
          insertValues.push([...values]);
        }
        return { rows: [], rowCount: 1 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await saveDiscordNotificationSettings(
      env,
      7,
      {
        eventStartEnabled: true,
        eventEndEnabled: false,
        rewardExchangeEndEnabled: false,
        recruitmentStartEnabled: false,
        shopResetEnabled: false,
        couponExpiryEnabled: false,
        feedbackReplyEnabled: true,
        eventOpinionReplyEnabled: true,
        leadHours: 12,
      },
      { now: () => laterEffectiveAt },
    );

    const values = insertValues[0];
    expect(insertValues).toHaveLength(1);
    expect(PREFERENCE_KEYS_FOR_TEST.map((type, index) => [type, values[4 + index * 5], values[3 + index * 5]])).toEqual(
      [
        ["event-start", laterEffectiveAt, 12],
        ["event-end", laterEffectiveAt, 12],
        ["reward-exchange-end", laterEffectiveAt, 12],
        ["recruitment-start", laterEffectiveAt, 12],
        ["shop-reset", laterEffectiveAt, 12],
        ["coupon-expiry", laterEffectiveAt, 12],
        ["feedback-reply", existingEffectiveAt, 12],
        ["event-opinion-reply", existingEffectiveAt, 12],
      ],
    );
  });

  it("fails explicitly when stored preference lead times disagree", async () => {
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: [preferenceRows(24)[0], { ...preferenceRows(24)[1], lead_hours: 12 }], rowCount: 2 };
        }
        return { rows: [], rowCount: 1 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await expect(
      saveDiscordNotificationSettings(env, 7, {
        eventStartEnabled: true,
        eventEndEnabled: false,
        rewardExchangeEndEnabled: false,
        recruitmentStartEnabled: false,
        shopResetEnabled: false,
        couponExpiryEnabled: false,
        feedbackReplyEnabled: false,
        eventOpinionReplyEnabled: false,
        leadHours: 24,
      }),
    ).rejects.toThrow(DiscordNotificationSettingsInconsistentError);
  });

  it("creates a missing shop reset row on the next explicit save", async () => {
    const insertValues: unknown[][] = [];
    const client = {
      async query(text: string, values: readonly unknown[] = []) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: preferenceRows().slice(0, 4), rowCount: 4 };
        }
        if (normalized.startsWith("insert into notification_preferences")) {
          insertValues.push([...values]);
        }
        return { rows: [], rowCount: 1 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await saveDiscordNotificationSettings(
      env,
      7,
      {
        eventStartEnabled: true,
        eventEndEnabled: false,
        rewardExchangeEndEnabled: false,
        recruitmentStartEnabled: false,
        shopResetEnabled: true,
        couponExpiryEnabled: false,
        feedbackReplyEnabled: false,
        eventOpinionReplyEnabled: false,
        leadHours: 24,
      },
      { now: () => laterEffectiveAt },
    );

    expect(insertValues).toHaveLength(1);
    expect(insertValues[0]).toEqual(expect.arrayContaining(["shop-reset", true, 24, laterEffectiveAt]));
  });

  it("creates the Discord login identity and pending channel in one ownership transaction", async () => {
    const statements: string[] = [];
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("select uid from notification_channels")) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await expect(
      upsertPendingDiscordConnection(env, 7, "1234567890", { now: () => new Date("2026-09-01T00:00:00.000Z") }),
    ).resolves.toEqual({
      status: "pending",
      connectionUid: expect.any(String),
      connectionVersion: Date.parse("2026-09-01T00:00:00.000Z"),
    });
    const identityInsertIndex = statements.findIndex((statement) =>
      statement.startsWith("insert into auth_identities"),
    );
    const channelInsertIndex = statements.findIndex((statement) =>
      statement.startsWith("insert into notification_channels"),
    );
    expect(identityInsertIndex).toBeGreaterThan(-1);
    expect(channelInsertIndex).toBeGreaterThan(identityInsertIndex);
  });

  it("rejects a Discord identity owned by another user before either write", async () => {
    const statements: string[] = [];
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("select sensei_id, provider_user_id")) {
          return { rows: [{ sensei_id: 8, provider_user_id: "1234567890" }], rowCount: 1 };
        }
        if (normalized.startsWith("select user_id, channel_type")) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;
    await expect(upsertPendingDiscordConnection(env, 7, "1234567890")).rejects.toThrow(
      DiscordIdentityAlreadyLinkedError,
    );
    expect(statements.some((statement) => statement.startsWith("insert into auth_identities"))).toBe(false);
    expect(statements.some((statement) => statement.startsWith("insert into notification_channels"))).toBe(false);
    expect(statements.at(-1)).toBe("ROLLBACK");
  });

  it("rolls back the identity when pending channel creation fails", async () => {
    const statements: string[] = [];
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("insert into notification_channels")) throw new Error("channel insert failed");
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    await expect(upsertPendingDiscordConnection(env, 7, "1234567890")).rejects.toThrow("channel insert failed");
    expect(statements.some((statement) => statement.startsWith("insert into auth_identities"))).toBe(true);
    expect(statements.at(-1)).toBe("ROLLBACK");
    expect(statements.includes("COMMIT")).toBe(false);
  });

  it("treats an unsupported channel status as unlinked without persisting it", async () => {
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "unlinked" }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;
    const { connection } = await getDiscordNotificationState(env, 7, {
      now: () => new Date("2026-09-01T00:00:00.000Z"),
    });
    expect(connection).toBeNull();
  });

  it("defaults a missing shop reset preference to disabled", async () => {
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: preferenceRows().slice(0, 4), rowCount: 4 };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;

    const state = await getDiscordNotificationState(env, 7, {
      now: () => new Date("2026-09-01T00:00:00.000Z"),
    });

    expect(state.settings.shopResetEnabled).toBe(false);
    expect(state.settings.leadHours).toBe(24);
  });

  it("does not expose the Discord recipient key in notification state", async () => {
    const client = {
      async query(text: string) {
        const normalized = text.replace(/\s+/g, " ").trim();
        if (normalized.startsWith("select status from notification_channels")) {
          return { rows: [{ status: "active", recipient_key: "1234567890" }], rowCount: 1 };
        }
        if (normalized.startsWith("select notification_type")) {
          return { rows: preferenceRows(), rowCount: 7 };
        }
        return { rows: [], rowCount: 0 };
      },
    };
    const env = { __pgClient: client } as unknown as Env;
    const state = await getDiscordNotificationState(env, 7);
    expect(state.connection).toEqual({ status: "active" });
    expect(state).not.toHaveProperty("recipientKey");
  });
});

describe("notification preferences of a first Discord connection", () => {
  const connectedAt = new Date("2026-09-01T00:00:00.000Z");

  async function connect({ channel, storedPreferences }: { channel: boolean; storedPreferences: boolean }) {
    const statements: string[] = [];
    const inserts: { text: string; values: readonly unknown[] }[] = [];
    const client = {
      async query(text: string, values: readonly unknown[] = []) {
        const normalized = text.replace(/\s+/g, " ").trim();
        statements.push(normalized);
        if (normalized.startsWith("select uid from notification_channels")) {
          return channel ? { rows: [{ uid: "channel-1" }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        if (normalized.startsWith("select 1 from notification_preferences")) {
          return storedPreferences ? { rows: [{ "?column?": 1 }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        if (normalized.startsWith("insert into notification_preferences")) inserts.push({ text: normalized, values });
        return { rows: [], rowCount: 0 };
      },
    };
    await upsertPendingDiscordConnection({ __pgClient: client } as unknown as Env, 7, "1234567890", {
      now: () => connectedAt,
    });
    return { statements, inserts };
  }

  it("turns on all eight types with the default lead time, effective now, before the channel row", async () => {
    const { statements, inserts } = await connect({ channel: false, storedPreferences: false });

    expect(inserts).toHaveLength(1);
    const [{ text, values }] = inserts;
    expect(values[0]).toBe(7);
    // $2 is the lead time; the rest are the type and its time, pair by pair.
    expect(values[1]).toBe(24);
    expect(values.slice(2).filter((_, index) => index % 2 === 0)).toEqual([...PREFERENCE_KEYS_FOR_TEST]);
    expect(values.slice(2).filter((_, index) => index % 2 === 1)).toEqual(Array(8).fill(connectedAt));
    expect(text).toContain("true, $2");
    expect(text).toContain("on conflict (user_id, notification_type) do nothing");
    const seedIndex = statements.findIndex((statement) => statement.startsWith("insert into notification_preferences"));
    const channelIndex = statements.findIndex((statement) => statement.startsWith("insert into notification_channels"));
    expect(seedIndex).toBeGreaterThan(-1);
    expect(channelIndex).toBeGreaterThan(seedIndex);
    expect(statements.at(-1)).toBe("COMMIT");
  });

  it.each([
    ["a channel row exists (pending, active or failed)", { channel: true, storedPreferences: false }],
    [
      "preferences are stored, enabled or not, and no channel row exists (after an unlink)",
      { channel: false, storedPreferences: true },
    ],
    ["a channel row and preferences both exist", { channel: true, storedPreferences: true }],
  ])("keeps what is stored when %s", async (_name, state) => {
    const { statements, inserts } = await connect(state);

    expect(inserts).toHaveLength(0);
    expect(statements.some((statement) => statement.startsWith("update notification_preferences"))).toBe(false);
    expect(statements.some((statement) => statement.startsWith("delete from notification_preferences"))).toBe(false);
  });

  it("asks for the stored preferences of the user whatever their type", async () => {
    const { statements } = await connect({ channel: false, storedPreferences: false });

    expect(statements).toContain("select 1 from notification_preferences where user_id = $1 limit 1");
  });
});
