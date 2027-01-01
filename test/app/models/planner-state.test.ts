import { describe, expect, it } from "@jest/globals";
import type { Client } from "pg";
import { PlannerStateRevisionConflictError } from "~/db/postgres/planner-states";
import { type PlannerStateDocumentV1, projectPlannerStateDocument } from "~/domain/planner-state";
import {
  getEventShopPlannerState,
  getGrowthPlannerSortOrder,
  getPlannerState,
  getPyroxenePlannerState,
  isPlannerStateRevisionConflictError,
  PLANNER_STATE_REVISION_CONFLICT_MESSAGE,
  saveCardGamePlan,
  saveEventLocationPlan,
  saveGrowthPlannerSortOrder,
  saveJankenPlannerEntry,
  updateApPlannerState,
} from "~/models/planner-state";
import { FakePostgresClient } from "../../helpers/fake-postgres";

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } as Hyperdrive } as unknown as Env;

function createClient() {
  const document = projectPlannerStateDocument({
    resources: [],
    timelineItems: [],
    plannerOptions: [],
    collectedSources: [],
    eventData: [],
    eventShops: [],
  });
  return new FakePostgresClient({
    planner_states: [{ id: 1, userId: 7, revision: 1, document }],
  });
}

describe("planner state model", () => {
  it("saves one janken entry, accepts identical concurrent input, and conflicts on a different edit", async () => {
    const client = createClient();
    const options = { createClient: () => client as unknown as Client };
    const entry = {
      progress: {
        currentTier: 3,
        heldEleph: 4,
        cumulativeScore: 0,
        equipmentTier: 1,
        heldEquipmentCurrency: 0,
        clearedStageUids: [],
      },
      goals: {
        targetTier: null,
        shopCurrencyMode: "linked" as const,
        manualShopCurrency: 0,
        targetScore: null,
        averageScore: null,
        targetEquipmentTier: null,
      },
    };
    expect(await saveJankenPlannerEntry(env, 7, "shop-1", entry, null, options)).toEqual(entry);
    expect(await saveJankenPlannerEntry(env, 7, "shop-1", entry, null, options)).toEqual(entry);
    await expect(
      saveJankenPlannerEntry(
        env,
        7,
        "shop-1",
        { ...entry, progress: { ...entry.progress, heldEleph: 5 } },
        null,
        options,
      ),
    ).rejects.toBeInstanceOf(PlannerStateRevisionConflictError);
    const document = await getPlannerState(env, 7, options);
    expect(document.jankenProgress["shop-1"]).toEqual(entry);
    expect(document.pyroxene).toBeDefined();
  });

  it("lets a save made while leaving pass the running one in either order, never writing back the older entry", async () => {
    const entry = (heldEleph: number) => ({
      progress: {
        currentTier: 3,
        heldEleph,
        cumulativeScore: 0,
        equipmentTier: 1,
        heldEquipmentCurrency: 0,
        clearedStageUids: [],
      },
      goals: {
        targetTier: null,
        shopCurrencyMode: "linked" as const,
        manualShopCurrency: 0,
        targetScore: null,
        averageScore: null,
        targetEquipmentTier: null,
      },
    });
    const [base, running, newer] = [entry(1), entry(2), entry(3)];
    const stored = async (order: "running-first" | "leaving-first") => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      await saveJankenPlannerEntry(env, 7, "shop-1", base, null, options);
      const saveRunning = () => saveJankenPlannerEntry(env, 7, "shop-1", running, base, options);
      const saveLeaving = () =>
        saveJankenPlannerEntry(env, 7, "shop-1", newer, base, { ...options, unconfirmed: running });
      if (order === "running-first") {
        await saveRunning();
        await saveLeaving();
      } else {
        await saveLeaving();
        await expect(saveRunning()).rejects.toBeInstanceOf(PlannerStateRevisionConflictError);
      }
      return (await getPlannerState(env, 7, options)).jankenProgress["shop-1"];
    };

    await expect(stored("running-first")).resolves.toEqual(newer);
    await expect(stored("leaving-first")).resolves.toEqual(newer);
  });

  describe("saving the card game plan", () => {
    const plan = (sweeps: number, editedAt?: number) => ({
      games: [{ progress: 21, done: false }],
      sweeps,
      sweepsDone: 0,
      ...(editedAt === undefined ? {} : { editedAt }),
    });
    const writes = (client: FakePostgresClient) =>
      client.statements.filter((statement) => /^\s*update\s+"planner_states"/i.test(statement));

    it("keeps the newest edit when the older request arrives last: 8 in flight, 9 sent on leaving", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      // The edit to 9 sweeps (t=2000) reaches the server first, then the save of 8 (t=1000) that was in flight.
      expect(await saveCardGamePlan(env, 7, "shop-1", plan(9, 2000), options)).toEqual(plan(9, 2000));
      const stale = await saveCardGamePlan(env, 7, "shop-1", plan(8, 1000), options);

      expect(stale).toEqual(plan(9, 2000));
      expect((await getPlannerState(env, 7, options)).cardGameProgress?.["shop-1"]).toEqual(plan(9, 2000));
    });

    it("returns success for a stale or repeated request without writing", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      await saveCardGamePlan(env, 7, "shop-1", plan(9, 2000), options);
      const before = writes(client).length;

      await saveCardGamePlan(env, 7, "shop-1", plan(8, 1999), options);
      await saveCardGamePlan(env, 7, "shop-1", plan(5, 2000), options);

      expect(writes(client)).toHaveLength(before);
      expect((await getPlannerState(env, 7, options)).cardGameProgress?.["shop-1"]).toEqual(plan(9, 2000));
    });

    it("stores a newer edit, and treats a plan stored without a stamp as the oldest", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      const base = await getPlannerState(env, 7, options);
      client.tables.planner_states[0].document = { ...base, cardGameProgress: { "shop-1": plan(4) } };

      expect(await saveCardGamePlan(env, 7, "shop-1", plan(5, 1), options)).toEqual(plan(5, 1));
      expect(await saveCardGamePlan(env, 7, "shop-1", plan(6, 2), options)).toEqual(plan(6, 2));
      // Another shop state has its own stamp.
      expect(await saveCardGamePlan(env, 7, "shop-2", plan(1, 1), options)).toEqual(plan(1, 1));
    });

    it("stores the sweeps done above the sweeps, as a pause in the middle of typing leaves them", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      const passing = { games: [{ progress: 21, done: false }], sweeps: 1, sweepsDone: 10, editedAt: 5 };
      expect(await saveCardGamePlan(env, 7, "shop-1", passing, options)).toEqual(passing);
    });

    it("rejects a plan without a stamp", async () => {
      const client = createClient();
      await expect(
        saveCardGamePlan(env, 7, "shop-1", plan(3), { createClient: () => client as unknown as Client }),
      ).rejects.toThrow("Invalid card game plan.");
    });
  });

  describe("saving the event location plan", () => {
    const plan = (targetRuns: number, editedAt?: number) => ({
      targetRuns,
      doneRuns: 0,
      opartsUid: "110",
      ...(editedAt === undefined ? {} : { editedAt }),
    });

    it("keeps the newest edit when the older request arrives last", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      expect(await saveEventLocationPlan(env, 7, "shop-1", plan(30, 2000), options)).toEqual(plan(30, 2000));
      expect(await saveEventLocationPlan(env, 7, "shop-1", plan(28, 1000), options)).toEqual(plan(30, 2000));
      const document = await getPlannerState(env, 7, options);
      expect(document.eventLocationProgress?.["shop-1"]).toEqual(plan(30, 2000));
      expect(document).not.toHaveProperty("cardGameProgress");
    });

    it("stores a plan of another shop state apart, and a plan stored without a stamp is the oldest", async () => {
      const client = createClient();
      const options = { createClient: () => client as unknown as Client };
      const base = await getPlannerState(env, 7, options);
      client.tables.planner_states[0].document = { ...base, eventLocationProgress: { "shop-1": plan(4) } };
      expect(await saveEventLocationPlan(env, 7, "shop-1", plan(5, 1), options)).toEqual(plan(5, 1));
      expect(await saveEventLocationPlan(env, 7, "shop-2", plan(1, 1), options)).toEqual(plan(1, 1));
    });

    it("rejects a plan without a stamp", async () => {
      const client = createClient();
      await expect(
        saveEventLocationPlan(env, 7, "shop-1", plan(3), { createClient: () => client as unknown as Client }),
      ).rejects.toThrow("Invalid event location plan.");
    });
  });

  it("stores the growth planner sort choice and preserves the other sections", async () => {
    const client = createClient();
    const options = { createClient: () => client as unknown as Client };
    const before = await getPlannerState(env, 7, options);

    expect(await getGrowthPlannerSortOrder(env, 7, options)).toEqual({ sortOrder: "manual", stored: false });
    await saveGrowthPlannerSortOrder(env, 7, "name", options);

    expect(await getGrowthPlannerSortOrder(env, 7, options)).toEqual({ sortOrder: "name", stored: true });
    const document = await getPlannerState(env, 7, options);
    expect(document.pyroxene).toEqual(before.pyroxene);
    expect(document.eventShops).toEqual(before.eventShops);
  });

  it("rejects an unknown stored growth sort choice instead of falling back", async () => {
    const client = createClient();
    const row = client.tables.planner_states?.[0];
    if (!row) throw new Error("Expected a planner state row");
    row.document = { ...(row.document as PlannerStateDocumentV1), growth: { sortOrder: "unknown" } };

    await expect(
      getGrowthPlannerSortOrder(env, 7, { createClient: () => client as unknown as Client }),
    ).rejects.toThrow("Unable to read planner state document");
  });

  it("identifies revision conflicts and exports the shared message", () => {
    expect(isPlannerStateRevisionConflictError(new PlannerStateRevisionConflictError())).toBe(true);
    expect(isPlannerStateRevisionConflictError(new Error("unrelated failure"))).toBe(false);
    expect(PLANNER_STATE_REVISION_CONFLICT_MESSAGE).toBe("다른 탭이나 기기에서 플래너가 바뀌었어요");
  });

  it("exposes typed section getters from one planner document", async () => {
    const client = createClient();
    const options = { createClient: () => client as unknown as Client };

    const document = await getPlannerState(env, 7, options);
    const pyroxene = await getPyroxenePlannerState(env, 7, options);
    const shop = await getEventShopPlannerState(env, 7, "event-1", options);

    expect(document.schemaVersion).toBe(1);
    expect(pyroxene).toEqual(document.pyroxene);
    expect(shop).toBeNull();
  });

  it("normalizes old stored options on typed reads without writing back to the row", async () => {
    const client = createClient();
    const row = client.tables.planner_states?.[0];
    if (!row) throw new Error("Expected a planner state row");
    const stored = structuredClone(row.document) as PlannerStateDocumentV1;
    const storedOptions = stored.pyroxene.options as unknown as {
      consumption: { apChargeExceptions?: unknown };
    };
    delete storedOptions.consumption.apChargeExceptions;
    row.document = stored;

    const options = { createClient: () => client as unknown as Client };
    const document = await getPlannerState(env, 7, options);
    const pyroxene = await getPyroxenePlannerState(env, 7, options);

    expect(document.pyroxene.options.consumption.apChargeExceptions).toEqual([]);
    expect(pyroxene.options.consumption.apChargeExceptions).toEqual([]);
    expect((row.document as PlannerStateDocumentV1).pyroxene.options.consumption).not.toHaveProperty(
      "apChargeExceptions",
    );
    expect(row.revision).toBe(1);
  });

  it("rejects an invalid stored AP exception value instead of returning a partial options object", async () => {
    const client = createClient();
    const row = client.tables.planner_states?.[0];
    if (!row) throw new Error("Expected a planner state row");
    const stored = structuredClone(row.document) as PlannerStateDocumentV1;
    (stored.pyroxene.options.consumption as unknown as { apChargeExceptions: unknown }).apChargeExceptions = null;
    row.document = stored;

    await expect(getPyroxenePlannerState(env, 7, { createClient: () => client as unknown as Client })).rejects.toThrow(
      "기간별 AP 충전 예외를 확인할 수 없어요.",
    );
  });

  it("updates only the AP document section and preserves the other sections", async () => {
    const client = createClient();
    const before = await getPlannerState(env, 7, { createClient: () => client as unknown as Client });

    await updateApPlannerState(
      env,
      7,
      async (_transaction, current) => ({
        state: {
          accountLevel: 85,
          cafeRank: 8,
          comfort: 4_500,
          eventPlans: { "event-1": { accessAt: "2026-09-30T03:00:00.000Z" } },
        },
        result: current,
      }),
      { createClient: () => client as unknown as Client },
    );

    const document = await getPlannerState(env, 7, { createClient: () => client as unknown as Client });
    expect(document.ap).toMatchObject({ accountLevel: 85, cafeRank: 8, comfort: 4_500 });
    expect(document.pyroxene).toEqual(before.pyroxene);
    expect(document.eventShops).toEqual(before.eventShops);
    expect(client.tables.planner_states?.[0]?.revision).toBe(2);
  });

  it("rejects an invalid AP update without writing the planner document", async () => {
    const client = createClient();
    const row = client.tables.planner_states?.[0];
    if (!row) throw new Error("Expected a planner state row");

    await expect(
      updateApPlannerState(
        env,
        7,
        async () => ({
          state: { accountLevel: 91, cafeRank: null, comfort: null, eventPlans: {} },
          result: undefined,
        }),
        { createClient: () => client as unknown as Client },
      ),
    ).rejects.toThrow("AP 플래너 내용을 확인해주세요.");

    expect(row.revision).toBe(1);
    expect((row.document as PlannerStateDocumentV1).ap).toBeNull();
  });
});
