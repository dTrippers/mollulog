import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import {
  normalizePyroxeneApChargeExceptions,
  normalizePyroxenePlannerOptions,
  type PyroxenePlannerOptions,
} from "~/domain/pyroxene-planner";
import {
  buildRecruitmentOwnedSnapshot,
  getRecruitmentTargetCopies,
  type RecruitmentOwnedStates,
  type RecruitmentStacks,
} from "~/domain/pyroxene-recruitment-goal";
import type { PyroxeneScheduleItem } from "~/domain/pyroxene-schedule";
import {
  buildTimeline,
  calculatePickupTrialMoments,
  type PickupResources,
  type PyroxeneTimelineBandMode,
  type PyroxeneTimelineEventData,
} from "~/domain/pyroxene-timeline";
import {
  applyRecruitmentFunding,
  convolvePullCostDistributions,
  getUsableRecruitmentPerkTenPullTicketCount,
  type RecruitmentCostPeriod,
  type RecruitmentRuleSet,
  simulateRecruitmentCost,
} from "~/domain/recruitment-cost";
import { calculateRecruitmentSpending } from "~/domain/recruitment-simulation";
import { RecruitmentTypeEnum } from "~/graphql/graphql";

// Pull distributions are sampled, so quantiles may differ from the exact values by a few pulls.
const SAMPLED_QUANTILE_TOLERANCE_PULLS = 3;

function expectSampledPyroxene(actual: number | undefined, exact: number) {
  expect(actual).toBeDefined();
  expect(Math.abs((actual ?? 0) - exact)).toBeLessThanOrEqual(SAMPLED_QUANTILE_TOLERANCE_PULLS * 120);
}

jest.mock("~/models/recruitment", () => ({
  getRecruitmentGroupsByUids: jest.fn(),
  getRecruitmentPoolStudents: jest.fn(),
}));
jest.mock("~/models/raid", () => ({ getRaidSchedule: jest.fn() }));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn() }));
jest.mock("~/models/timeline-content.server", () => ({
  getFutureRaidContents: jest.fn(),
  getTimelineContents: jest.fn(),
}));

const defaultOptions: PyroxenePlannerOptions = {
  event: {
    pickupChance: "average",
  },
  raid: {
    tier: "platinum",
  },
  tactical: {
    level: "over200",
  },
  consumption: {
    apChargeCount: 0,
    apChargeExceptions: [],
  },
  timeline: {
    display: [],
  },
};

function pickupRecruitment({
  initialTier = 3,
  name = "픽업 학생",
  recruitmentType = RecruitmentTypeEnum.Usual,
}: {
  initialTier?: number;
  name?: string;
  recruitmentType?: RecruitmentTypeEnum;
} = {}): NonNullable<PyroxeneScheduleItem["event"]>["recruitments"][number] {
  return {
    recruitmentType,
    pickup: true,
    rerun: false,
    until: "2026-07-05T00:00:00.000Z",
    student: { uid: `student-${initialTier}-${name}`, name, initialTier },
    favorited: true,
  };
}

function eventItem({
  uid,
  since = "2026-07-02T00:00:00.000Z",
  until = "2026-07-03T00:00:00.000Z",
  rewardAt,
  earnablePyroxene = null,
  recruitments = [pickupRecruitment()],
  recruitmentPool = { tier2Count: 150, tier3Count: 202 },
  recruitmentRuleSet,
  tags = [],
}: {
  uid: string;
  since?: string;
  until?: string;
  rewardAt?: string;
  earnablePyroxene?: number | null;
  recruitments?: NonNullable<PyroxeneScheduleItem["event"]>["recruitments"];
  recruitmentPool?: NonNullable<PyroxeneScheduleItem["event"]>["recruitmentPool"];
  recruitmentRuleSet?: RecruitmentRuleSet;
  tags?: string[];
}): PyroxeneScheduleItem {
  return {
    event: {
      uid,
      name: uid,
      since,
      until,
      rewardAt,
      earnablePyroxene,
      tags,
      recruitmentRuleSet,
      recruitments,
      recruitmentPool,
    },
  };
}

function raidItem({
  uid,
  type,
  name,
  since = "2026-07-02T00:00:00.000Z",
  until = "2026-07-03T00:00:00.000Z",
}: {
  uid: string;
  type: NonNullable<PyroxeneScheduleItem["raid"]>["type"];
  name: string;
  since?: string;
  until?: string;
}): PyroxeneScheduleItem {
  return {
    raid: {
      uid,
      type,
      name,
      since,
      until,
    },
  };
}

function buildTestTimeline({
  initialResources = { pyroxene: 100_000, oneTimeTicket: 0, tenTimeTicket: 0 },
  initialDate = new Date("2026-07-01T00:00:00.000Z"),
  eventDataMap = new Map<string, PyroxeneTimelineEventData>(),
  scheduleItems = [eventItem({ uid: "event-a" })],
  options = defaultOptions,
  bandMode,
  collectedSourceKeys = [],
  recruitmentStacks,
  ownedStates,
  ownedReadAt = "2026-07-01T00:00:00.000Z",
}: {
  initialResources?: PickupResources;
  initialDate?: Date;
  eventDataMap?: Map<string, PyroxeneTimelineEventData>;
  scheduleItems?: PyroxeneScheduleItem[];
  options?: PyroxenePlannerOptions;
  bandMode?: PyroxeneTimelineBandMode;
  collectedSourceKeys?: string[];
  recruitmentStacks?: RecruitmentStacks;
  ownedStates?: RecruitmentOwnedStates;
  ownedReadAt?: string;
} = {}) {
  return buildTimeline(
    initialResources,
    initialDate,
    eventDataMap,
    scheduleItems,
    options,
    bandMode,
    collectedSourceKeys,
    undefined,
    recruitmentStacks,
    ownedStates ? { readAt: ownedReadAt, states: ownedStates } : undefined,
  );
}

function getMaxBandDelta(left: ReturnType<typeof buildTestTimeline>, right: ReturnType<typeof buildTestTimeline>) {
  let optimistic = 0;
  let pessimistic = 0;
  let central = 0;
  const count = Math.min(left.length, right.length);

  for (let index = 0; index < count; index++) {
    central = Math.max(
      central,
      Math.abs(left[index].accumulatedResources.pyroxene - right[index].accumulatedResources.pyroxene),
    );

    const leftOptimistic = left[index].accumulatedResourcesBand?.optimistic.pyroxene;
    const rightOptimistic = right[index].accumulatedResourcesBand?.optimistic.pyroxene;
    if (leftOptimistic !== undefined && rightOptimistic !== undefined) {
      optimistic = Math.max(optimistic, Math.abs(leftOptimistic - rightOptimistic));
    }

    const leftPessimistic = left[index].accumulatedResourcesBand?.pessimistic.pyroxene;
    const rightPessimistic = right[index].accumulatedResourcesBand?.pessimistic.pyroxene;
    if (leftPessimistic !== undefined && rightPessimistic !== undefined) {
      pessimistic = Math.max(pessimistic, Math.abs(leftPessimistic - rightPessimistic));
    }
  }

  return { optimistic, pessimistic, central };
}

function ticketGainItem({
  uid = "ticket-gain",
  date = "2026-07-03T00:00:00.000Z",
  oneTimeTicketDelta = 0,
  tenTimeTicketDelta = 1,
}: {
  uid?: string;
  date?: string;
  oneTimeTicketDelta?: number;
  tenTimeTicketDelta?: number;
} = {}): PyroxeneScheduleItem {
  return {
    onetimeGain: {
      uid,
      source: "other",
      description: "모집 티켓 획득",
      date: new Date(date),
      oneTimeTicketDelta,
      tenTimeTicketDelta,
    },
  };
}

describe("calculatePickupTrialMoments", () => {
  it("calculates capped geometric mean and variance for three-star pickup rates", () => {
    const { mean, variance } = calculatePickupTrialMoments(0.007);
    // 천장 200으로 상한이 걸린 기하분포: 평균 ≈ 108, 표준편차 ≈ 71.
    expect(mean).toBeCloseTo(107.8, 0);
    expect(Math.sqrt(variance)).toBeCloseTo(71.1, 0);
  });

  it("calculates smaller mean and variance for two-star pickup rates", () => {
    const { mean, variance } = calculatePickupTrialMoments(0.03);
    expect(mean).toBeCloseTo(33.3, 0);
    expect(Math.sqrt(variance)).toBeCloseTo(32.4, 0);
  });

  it("returns the pity ceiling with zero variance when pickup rate is not positive", () => {
    expect(calculatePickupTrialMoments(0)).toEqual({ mean: 200, variance: 0 });
    expect(calculatePickupTrialMoments(-0.1)).toEqual({ mean: 200, variance: 0 });
  });
});

describe("normalizePyroxenePlannerOptions", () => {
  it("keeps stored pickupChance values and falls back to average_pity for missing or unknown values", () => {
    expect(normalizePyroxenePlannerOptions(null).event.pickupChance).toBe("average_pity");
    expect(normalizePyroxenePlannerOptions({}).event.pickupChance).toBe("average_pity");
    expect(normalizePyroxenePlannerOptions({ event: { pickupChance: "average" } }).event.pickupChance).toBe("average");
    expect(normalizePyroxenePlannerOptions({ event: { pickupChance: "average_pity" } }).event.pickupChance).toBe(
      "average_pity",
    );
    expect(normalizePyroxenePlannerOptions({ event: { pickupChance: "ceil" } }).event.pickupChance).toBe("ceil");
    expect(
      normalizePyroxenePlannerOptions({
        event: { pickupChance: "unexpected" as PyroxenePlannerOptions["event"]["pickupChance"] },
      }).event.pickupChance,
    ).toBe("average_pity");
  });

  it("normalizes old options to no exceptions and rejects overlapping ranges", () => {
    expect(normalizePyroxenePlannerOptions({}).consumption.apChargeExceptions).toEqual([]);
    expect(() =>
      normalizePyroxeneApChargeExceptions([
        { uid: "one", startDate: "2026-09-30", endDate: "2026-10-02", count: 2 },
        { uid: "two", startDate: "2026-10-02", endDate: "2026-10-03", count: 3 },
      ]),
    ).toThrow("겹쳐요");
  });
});

describe("buildTimeline collected sources", () => {
  it("ignores collected raid source keys for total assault rewards", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [raidItem({ uid: "raid-total", type: "total_assault", name: "비나" })],
      options: { ...defaultOptions, raid: { tier: "gold" } },
      collectedSourceKeys: ["raid:raid-total"],
    });

    const raidEntry = timeline.find((entry) => entry.source.uid === "raid-total");

    expect(raidEntry).toEqual(
      expect.objectContaining({
        source: expect.objectContaining({
          type: "raid",
          uid: "raid-total",
          description: "총력전 비나",
        }),
        resourceDelta: { pyroxene: 1_650, oneTimeTicket: 0, tenTimeTicket: 0 },
        accumulatedResources: { pyroxene: 101_650, oneTimeTicket: 0, tenTimeTicket: 0 },
      }),
    );
    expect(raidEntry?.source.collectedSourceKey).toBeUndefined();
  });

  it("ignores collected raid source keys for elimination rewards", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [raidItem({ uid: "raid-elimination", type: "elimination", name: "고즈" })],
      collectedSourceKeys: ["raid:raid-elimination"],
    });

    const raidEntries = timeline.filter((entry) => entry.source.type === "raid");

    expect(raidEntries).toHaveLength(2);
    const rewardEntry = timeline.find((entry) => entry.source.uid === "raid-elimination");
    expect(rewardEntry).toEqual(
      expect.objectContaining({
        date: expect.objectContaining({}),
        source: expect.objectContaining({
          uid: "raid-elimination",
          description: "대결전 고즈",
        }),
        resourceDelta: { pyroxene: 650, oneTimeTicket: 0, tenTimeTicket: 1 },
        accumulatedResources: { pyroxene: 100_650, oneTimeTicket: 0, tenTimeTicket: 1 },
      }),
    );
    expect(rewardEntry?.date.format("YYYY-MM-DD")).toBe("2026-07-04");
    expect(rewardEntry?.source.collectedSourceKey).toBeUndefined();
    expect(timeline.find((entry) => entry.source.uid === "raid-elimination::ten-time-ticket-expiry")).toBeDefined();
  });

  it("keeps a zero-delta event reward row when the event reward is already collected", () => {
    const timeline = buildTestTimeline({
      initialResources: { pyroxene: 10_000, oneTimeTicket: 0, tenTimeTicket: 0 },
      initialDate: new Date("2026-07-02T00:00:00.000Z"),
      scheduleItems: [
        eventItem({
          uid: "reward-event",
          earnablePyroxene: 1_200,
          recruitments: [],
          recruitmentPool: undefined,
        }),
      ],
      collectedSourceKeys: ["event_reward:reward-event"],
    });

    const rewardEntry = timeline.find((entry) => entry.source.collectedSourceKey === "event_reward:reward-event");

    expect(rewardEntry).toEqual(
      expect.objectContaining({
        source: expect.objectContaining({
          type: "event_reward",
          uid: "reward-event",
          description: "reward-event",
          collectedSourceKey: "event_reward:reward-event",
        }),
        resourceDelta: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 },
        accumulatedResources: { pyroxene: 10_000, oneTimeTicket: 0, tenTimeTicket: 0 },
      }),
    );
    expect(rewardEntry?.date.format("YYYY-MM-DD")).toBe("2026-07-03");
  });

  it("counts main story content and reading rewards as separate end and release date sources", () => {
    const contentUid = "main-story-s2-ex-2-1";
    const readingRewardUid = "main-story-reward:part-2-1";
    const scheduleItems = [
      eventItem({
        uid: contentUid,
        since: "2026-09-15T02:00:00.000Z",
        until: "2026-09-29T02:00:00.000Z",
        earnablePyroxene: 2_120,
        recruitments: [],
        recruitmentPool: undefined,
      }),
      eventItem({
        uid: readingRewardUid,
        since: "2026-09-29T02:00:00.000Z",
        until: "2026-09-30T02:00:00.000Z",
        rewardAt: "2026-09-29T02:00:00.000Z",
        earnablePyroxene: 660,
        recruitments: [],
        recruitmentPool: undefined,
      }),
      eventItem({
        uid: "main-story-no-reward",
        until: "2026-09-29T02:00:00.000Z",
        earnablePyroxene: null,
        recruitments: [],
        recruitmentPool: undefined,
      }),
    ];
    const timeline = buildTestTimeline({
      initialDate: new Date("2026-09-15T02:00:00.000Z"),
      scheduleItems,
    });
    const rewardEntries = timeline.filter((entry) => entry.source.type === "event_reward");
    const contentReward = rewardEntries.find((entry) => entry.source.uid === contentUid);
    const readingReward = rewardEntries.find((entry) => entry.source.uid === readingRewardUid);

    expect(rewardEntries).toHaveLength(2);
    expect(contentReward?.date.toISOString()).toBe("2026-09-29T02:00:00.000Z");
    expect(contentReward).toMatchObject({
      source: { collectedSourceKey: "event_reward:main-story-s2-ex-2-1" },
      resourceDelta: { pyroxene: 2_120, oneTimeTicket: 0, tenTimeTicket: 0 },
    });
    expect(readingReward?.date.toISOString()).toBe("2026-09-29T02:00:00.000Z");
    expect(readingReward).toMatchObject({
      source: { collectedSourceKey: "event_reward:main-story-reward:part-2-1" },
      resourceDelta: { pyroxene: 660, oneTimeTicket: 0, tenTimeTicket: 0 },
    });
    expect(contentReward?.source.uid).not.toBe(readingReward?.source.uid);

    const collectedTimeline = buildTestTimeline({
      initialDate: new Date("2026-09-15T02:00:00.000Z"),
      scheduleItems,
      collectedSourceKeys: ["event_reward:main-story-s2-ex-2-1"],
    });
    expect(collectedTimeline.find((entry) => entry.source.uid === contentUid)?.resourceDelta.pyroxene).toBe(0);
    expect(collectedTimeline.find((entry) => entry.source.uid === readingRewardUid)?.resourceDelta.pyroxene).toBe(660);
    expect(collectedTimeline.some((entry) => entry.source.uid === "main-story-no-reward")).toBe(false);
  });

  it.each([
    ["platinum", 1_850],
    ["gold", 1_650],
    ["silver", 1_450],
    ["bronze", 1_250],
  ] as const)("pays the %s total assault reward of %i pyroxene", (tier, pyroxene) => {
    const timeline = buildTestTimeline({
      scheduleItems: [raidItem({ uid: "raid-total", type: "total_assault", name: "비나" })],
      options: { ...defaultOptions, raid: { tier } },
    });

    expect(timeline.find((entry) => entry.source.uid === "raid-total")?.resourceDelta.pyroxene).toBe(pyroxene);
  });

  it("keeps existing raid and event reward behavior when sources are not collected", () => {
    const timeline = buildTestTimeline({
      initialResources: { pyroxene: 10_000, oneTimeTicket: 0, tenTimeTicket: 0 },
      initialDate: new Date("2026-07-02T00:00:00.000Z"),
      scheduleItems: [
        raidItem({ uid: "raid-total", type: "total_assault", name: "비나" }),
        raidItem({ uid: "raid-elimination", type: "elimination", name: "고즈" }),
        eventItem({
          uid: "reward-event",
          earnablePyroxene: 1_200,
          recruitments: [],
          recruitmentPool: undefined,
        }),
      ],
      options: { ...defaultOptions, raid: { tier: "gold" } },
    });

    expect(timeline.find((entry) => entry.source.uid === "raid-total")?.resourceDelta).toEqual({
      pyroxene: 1_650,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    });
    expect(timeline.find((entry) => entry.source.uid === "raid-elimination")?.resourceDelta).toEqual({
      pyroxene: 650,
      oneTimeTicket: 0,
      tenTimeTicket: 1,
    });
    expect(timeline.find((entry) => entry.source.uid === "raid-elimination::ten-time-ticket-expiry")).toEqual(
      expect.objectContaining({
        resourceDelta: { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: -1 },
      }),
    );
    expect(timeline.find((entry) => entry.source.uid === "reward-event")?.resourceDelta).toEqual({
      pyroxene: 1_200,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    });
  });
});

describe("D2: raid reward time (00:00 KST on the day after the raid ends)", () => {
  it("delivers the total assault reward at 00:00 KST on the day after the raid ends", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [raidItem({ uid: "raid-total", type: "total_assault", name: "비나" })],
      options: { ...defaultOptions, raid: { tier: "gold" } },
    });

    const rewardEntry = timeline.find((entry) => entry.source.uid === "raid-total");
    expect(rewardEntry?.date.tz("Asia/Seoul").format("YYYY-MM-DD HH:mm")).toBe("2026-07-04 00:00");
  });

  it("delivers the elimination reward at 00:00 KST and leaves the ten-time ticket expiry unaffected", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [raidItem({ uid: "raid-elimination", type: "elimination", name: "고즈" })],
    });

    const rewardEntry = timeline.find((entry) => entry.source.uid === "raid-elimination");
    const ticketExpiryEntry = timeline.find((entry) => entry.source.uid === "raid-elimination::ten-time-ticket-expiry");

    expect(rewardEntry?.date.tz("Asia/Seoul").format("YYYY-MM-DD HH:mm")).toBe("2026-07-04 00:00");
    // The ten-time ticket expires at the end of the month following the reward month.
    expect(ticketExpiryEntry?.date.tz("Asia/Seoul").format("YYYY-MM-DD HH:mm:ss.SSS")).toBe("2026-08-31 23:59:59.999");
  });
});

describe("buildTimeline pyroxene balance band", () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: new Date("2026-07-01T00:00:00.000Z") });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it("calculates the average-mode linear central path while keeping the uncapped probability band", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          until: "2026-07-05T00:00:00.000Z",
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(83_200);
    expect(eventEntry?.accumulatedResourcesBand?.optimistic.pyroxene).toBeGreaterThan(83_200);
    // 천장 미반영 모드는 3성 픽업의 90분위가 200회를 넘어섭니다.
    expectSampledPyroxene(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene, 60_640);
  });

  it("uses the average_pity DP central path from actual pickup probability", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          until: "2026-07-05T00:00:00.000Z",
        }),
      ],
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(87_040);
    expect(eventEntry?.accumulatedResourcesBand?.optimistic.pyroxene).toBeGreaterThan(87_040);
    expect(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene).toBe(76_000);
  });

  it("switches the planner probability distribution to call charge for post-anchor events", () => {
    const options = { ...defaultOptions, event: { pickupChance: "average_pity" as const } };
    const legacy = buildTestTimeline({
      scheduleItems: [eventItem({ uid: "legacy", recruitmentRuleSet: "legacy_points" })],
      options,
    });
    const callCharge = buildTestTimeline({
      scheduleItems: [eventItem({ uid: "call-charge", recruitmentRuleSet: "call_charge_v1" })],
      options,
    });
    const legacyCost =
      100_000 - (legacy.find((entry) => entry.source.event?.uid === "legacy")?.accumulatedResources.pyroxene ?? 0);
    const callChargeCost =
      100_000 -
      (callCharge.find((entry) => entry.source.event?.uid === "call-charge")?.accumulatedResources.pyroxene ?? 0);

    expect(callChargeCost).toBeLessThan(legacyCost);
  });

  it("treats manual input as total recruitment count before recruitment perks", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 200 }]]),
      scheduleItems: [eventItem({ uid: "event-a", recruitmentRuleSet: "call_charge_v1" })],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-19_200);
    expect(eventEntry?.accumulatedResources.pyroxene).toBe(80_800);
  });

  it("counts free recruitment toward perks for manual total recruitment input", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 120 }]]),
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitmentRuleSet: "call_charge_v1",
          tags: ["recruit_free_100"],
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-1_200);
  });

  it("subtracts 200 free recruits before perks for manual total recruitment input", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 300 }]]),
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitmentRuleSet: "call_charge_v1",
          tags: ["recruit_free_200"],
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    // 300 total - 200 free - 50 perk recruits (70, 130, 150, 170, 270) = 50 paid recruits.
    expect(eventEntry?.resourceDelta.pyroxene).toBe(-6_000);
  });

  it("applies 200 free recruits to the call-charge ceiling scenario", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [eventItem({ uid: "event-a", recruitmentRuleSet: "call_charge_v1", tags: ["recruit_free_200"] })],
      options: {
        ...defaultOptions,
        event: { pickupChance: "ceil" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    // 200 total - 200 free leaves nothing to pay.
    expect(eventEntry?.resourceDelta.pyroxene).toBe(0);
  });

  it("applies recruitment perks to the call-charge ceiling scenario", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [eventItem({ uid: "event-a", recruitmentRuleSet: "call_charge_v1" })],
      options: {
        ...defaultOptions,
        event: { pickupChance: "ceil" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-19_200);
  });

  it("does not apply call-charge perks to archive recruitment", () => {
    const archiveRecruitment = {
      ...pickupRecruitment(),
      recruitmentType: RecruitmentTypeEnum.Archive,
    };
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitmentRuleSet: "call_charge_v1",
          recruitments: [archiveRecruitment],
          tags: ["recruit_free_100"],
        }),
      ],
      options: {
        ...defaultOptions,
        event: { pickupChance: "ceil" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-24_000);
  });

  it("does not apply 200 free recruits to archive recruitment in the call-charge DP", () => {
    const archiveRecruitment = {
      ...pickupRecruitment(),
      recruitmentType: RecruitmentTypeEnum.Archive,
    };
    const buildWithTags = (tags: string[]) =>
      buildTestTimeline({
        scheduleItems: [
          eventItem({
            uid: "event-a",
            recruitmentRuleSet: "call_charge_v1",
            recruitments: [archiveRecruitment],
            tags,
          }),
        ],
        options: {
          ...defaultOptions,
          event: { pickupChance: "average_pity" },
        },
      }).find((entry) => entry.source.event?.uid === "event-a")?.resourceDelta.pyroxene;

    expect(buildWithTags(["recruit_free_200"])).toBe(buildWithTags([]));
  });

  it("uses the average-mode linear central path while keeping ticket spending order unchanged", () => {
    const timeline = buildTestTimeline({
      initialResources: {
        pyroxene: 24_000,
        oneTimeTicket: 5,
        tenTimeTicket: 1,
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta).toEqual({
      pyroxene: -15_000,
      oneTimeTicket: -5,
      tenTimeTicket: -1,
    });
    expect(eventEntry?.accumulatedResources).toEqual({
      pyroxene: 9_000,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    });
    expect(timeline.map((entry) => entry.accumulatedResources.pyroxene)).toEqual([9_000, 9_020, 9_040]);
  });

  it("uses the average_pity DP central path while keeping ticket spending order unchanged", () => {
    const timeline = buildTestTimeline({
      initialResources: {
        pyroxene: 24_000,
        oneTimeTicket: 5,
        tenTimeTicket: 1,
      },
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta).toEqual({
      pyroxene: -11_160,
      oneTimeTicket: -5,
      tenTimeTicket: -1,
    });
    expect(eventEntry?.accumulatedResources).toEqual({
      pyroxene: 12_840,
      oneTimeTicket: 0,
      tenTimeTicket: 0,
    });
    expect(timeline.map((entry) => entry.accumulatedResources.pyroxene)).toEqual([12_840, 12_860, 12_880]);
  });

  it("subtracts free recruitment trials from the average-mode linear central path", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          tags: ["recruit_free_100"],
          until: "2026-07-05T00:00:00.000Z",
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-4_800);
    expect(eventEntry?.accumulatedResources.pyroxene).toBe(95_200);
  });

  it("uses the paid-trial DP expectation for average_pity free recruitment events", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          tags: ["recruit_free_100"],
          until: "2026-07-05T00:00:00.000Z",
        }),
      ],
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-4_320);
    expect(eventEntry?.accumulatedResources.pyroxene).toBe(95_680);
  });

  it("subtracts 200 free recruitment trials from the average-mode linear central path", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          tags: ["recruit_free_200"],
          until: "2026-07-05T00:00:00.000Z",
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    // 140 average trials are fully covered by 200 free recruits.
    expect(eventEntry?.resourceDelta.pyroxene).toBe(0);
  });

  it("keeps separate average_pity expectations for 100 and 200 free recruits of the same event", () => {
    const buildWithTag = (tag: string) =>
      buildTestTimeline({
        scheduleItems: [
          eventItem({
            uid: "event-a",
            tags: [tag],
            until: "2026-07-05T00:00:00.000Z",
            recruitments: [pickupRecruitment(), pickupRecruitment({ name: "픽업 학생 B" })],
          }),
        ],
        options: {
          ...defaultOptions,
          event: { pickupChance: "average_pity" },
        },
      }).find((entry) => entry.source.event?.uid === "event-a")?.resourceDelta.pyroxene ?? 0;

    const free100 = buildWithTag("recruit_free_100");
    const free200 = buildWithTag("recruit_free_200");

    expect(free200).toBeGreaterThan(free100);
    expect(free200).toBeLessThan(0);
  });

  it("does not add a probability band for ceiling mode", () => {
    const timeline = buildTestTimeline({
      options: {
        ...defaultOptions,
        event: { pickupChance: "ceil" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(76_000);
    expect(eventEntry?.accumulatedResourcesBand).toBeUndefined();
  });

  it("does not add a probability band for a manual expectedTrials event", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 50 }]]),
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.resourceDelta.pyroxene).toBe(-6_000);
    expect(eventEntry?.accumulatedResourcesBand).toBeUndefined();
  });

  it("does not add a probability band for ceiling-mode multi-pickup events", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitments: [pickupRecruitment({ name: "픽업 학생 A" }), pickupRecruitment({ name: "픽업 학생 B" })],
        }),
      ],
      options: {
        ...defaultOptions,
        event: { pickupChance: "ceil" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(52_000);
    expect(eventEntry?.accumulatedResourcesBand).toBeUndefined();
  });

  it("applies central ticket discounts when calculating the default average_pity probability band", () => {
    const timeline = buildTestTimeline({
      initialResources: {
        pyroxene: 100_000,
        oneTimeTicket: 9,
        tenTimeTicket: 20,
      },
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources).toEqual({
      pyroxene: 100_000,
      oneTimeTicket: 1,
      tenTimeTicket: 10,
    });
    // 기본 밴드는 중앙선에서 사용한 티켓을 deterministic discount로 반영합니다.
    // 티켓이 많은 단일 이벤트에서는 exact resource-state 밴드보다 비관선이 낮을 수 있습니다.
    expect(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene).toBe(88_960);
  });

  it("keeps resource-state probability bands available as an exact comparison baseline", () => {
    const timeline = buildTestTimeline({
      initialResources: {
        pyroxene: 100_000,
        oneTimeTicket: 9,
        tenTimeTicket: 20,
      },
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
      bandMode: "resource_state",
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene).toBe(100_000);
  });

  it("uses the average-mode linear central path with uncapped bands for same-banner multi-pickup events", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitments: [pickupRecruitment({ name: "픽업 학생 A" }), pickupRecruitment({ name: "픽업 학생 B" })],
          recruitmentPool: { tier2Count: 150, tier3Count: 202 },
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(66_400);
    expectSampledPyroxene(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene, 34_000);
  });

  it("keeps uncapped average bands wide when ticket spending requires resource-state tracking", () => {
    const timeline = buildTestTimeline({
      initialResources: {
        pyroxene: 200_000,
        oneTimeTicket: 20,
        tenTimeTicket: 1,
      },
      scheduleItems: [
        eventItem({
          uid: "event-a",
          since: "2026-07-02T00:00:00.000Z",
          until: "2026-07-06T00:00:00.000Z",
          recruitments: [pickupRecruitment({ name: "픽업 학생 A" }), pickupRecruitment({ name: "픽업 학생 B" })],
        }),
        eventItem({
          uid: "event-b",
          since: "2026-07-03T00:00:00.000Z",
          until: "2026-07-06T00:00:00.000Z",
          recruitments: [pickupRecruitment({ name: "픽업 학생 C" }), pickupRecruitment({ name: "픽업 학생 D" })],
        }),
        eventItem({
          uid: "event-c",
          since: "2026-07-04T00:00:00.000Z",
          until: "2026-07-06T00:00:00.000Z",
          recruitments: [pickupRecruitment({ name: "픽업 학생 E" }), pickupRecruitment({ name: "픽업 학생 F" })],
        }),
      ],
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-c");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(102_880);
    expect(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene).toBeLessThan(60_000);
  });

  it("switches to ticket-aware bands only after tickets are actually available", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          since: "2026-07-02T00:00:00.000Z",
          until: "2026-07-06T00:00:00.000Z",
        }),
        ticketGainItem(),
        eventItem({
          uid: "event-b",
          since: "2026-07-04T00:00:00.000Z",
          until: "2026-07-06T00:00:00.000Z",
        }),
      ],
    });
    const firstEventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");
    const secondEventEntry = timeline.find((entry) => entry.source.event?.uid === "event-b");

    expectSampledPyroxene(firstEventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene, 60_640);
    expectSampledPyroxene(secondEventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene, 34_800);
  });

  it("keeps the simplified ticket band close to resource-state bands on representative fixtures", () => {
    const fourEvents = [
      eventItem({ uid: "event-a", since: "2026-07-02T00:00:00.000Z" }),
      eventItem({ uid: "event-b", since: "2026-07-03T00:00:00.000Z" }),
      eventItem({ uid: "event-c", since: "2026-07-04T00:00:00.000Z" }),
      eventItem({ uid: "event-d", since: "2026-07-05T00:00:00.000Z" }),
    ];
    const fixtures = [
      {
        label: "no tickets",
        initialResources: { pyroxene: 200_000, oneTimeTicket: 0, tenTimeTicket: 0 },
        scheduleItems: fourEvents,
        maxOptimisticDelta: 0,
      },
      {
        label: "one ten-time ticket",
        initialResources: { pyroxene: 200_000, oneTimeTicket: 0, tenTimeTicket: 1 },
        scheduleItems: fourEvents,
        maxOptimisticDelta: 1_200,
      },
      {
        label: "five ten-time tickets",
        initialResources: { pyroxene: 200_000, oneTimeTicket: 0, tenTimeTicket: 5 },
        scheduleItems: fourEvents,
        maxOptimisticDelta: 6_000,
      },
      {
        label: "ticket acquired between events",
        initialResources: { pyroxene: 200_000, oneTimeTicket: 0, tenTimeTicket: 0 },
        scheduleItems: [
          eventItem({ uid: "event-a", since: "2026-07-02T00:00:00.000Z" }),
          ticketGainItem(),
          eventItem({ uid: "event-b", since: "2026-07-04T00:00:00.000Z" }),
          eventItem({ uid: "event-c", since: "2026-07-05T00:00:00.000Z" }),
          eventItem({ uid: "event-d", since: "2026-07-06T00:00:00.000Z" }),
        ],
        maxOptimisticDelta: 1_200,
      },
    ];

    for (const pickupChance of ["average", "average_pity"] as const) {
      for (const fixture of fixtures) {
        const options = { ...defaultOptions, event: { pickupChance } };
        const simplified = buildTestTimeline({ ...fixture, options });
        const resourceState = buildTestTimeline({ ...fixture, options, bandMode: "resource_state" });
        const delta = getMaxBandDelta(simplified, resourceState);

        expect(delta.central).toBe(0);
        expect(delta.pessimistic).toBeLessThanOrEqual(1_200);
        expect(delta.optimistic).toBeLessThanOrEqual(fixture.maxOptimisticDelta);
      }
    }
  });

  it("uses the shared pickup distribution for same-banner multi-pickup average_pity central path and bands", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [
        eventItem({
          uid: "event-a",
          recruitments: [pickupRecruitment({ name: "픽업 학생 A" }), pickupRecruitment({ name: "픽업 학생 B" })],
          recruitmentPool: { tier2Count: 150, tier3Count: 202 },
        }),
      ],
      options: {
        ...defaultOptions,
        event: { pickupChance: "average_pity" },
      },
    });
    const eventEntry = timeline.find((entry) => entry.source.event?.uid === "event-a");

    expect(eventEntry?.accumulatedResources.pyroxene).toBe(77_080);
    expectSampledPyroxene(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene, 61_240);
    expect(eventEntry?.accumulatedResourcesBand?.pessimistic.pyroxene).toBeGreaterThan(56_560);
  });
});

describe("buildTimeline recruitment rework planning", () => {
  const ceilOptions = { ...defaultOptions, event: { pickupChance: "ceil" as const } };
  const limitedRecruitment = pickupRecruitment({ name: "한정 학생", recruitmentType: RecruitmentTypeEnum.Limited });

  function callChargeEvent(uid: string, since: string, recruitments = [pickupRecruitment()]) {
    const until = new Date(new Date(since).getTime() + 86_400_000).toISOString();
    return eventItem({ uid, since, until, recruitmentRuleSet: "call_charge_v1", recruitments });
  }

  function eventCost(timeline: ReturnType<typeof buildTestTimeline>, uid: string): number | undefined {
    return timeline.find((entry) => entry.source.type === "event" && entry.source.event?.uid === uid)?.resourceDelta
      .pyroxene;
  }

  it("maps target tiers to the copies an unowned student needs", () => {
    expect([3, 4, 5, 6, 7, 8, 9].map((tier) => getRecruitmentTargetCopies(tier as 3))).toEqual([1, 1, 3, 3, 4, 6, 8]);
  });

  it("starts the first event of a scope from the entered stack", () => {
    const timeline = buildTestTimeline({
      scheduleItems: [callChargeEvent("event-a", "2026-07-02T00:00:00.000Z")],
      options: ceilOptions,
      recruitmentStacks: { regular: 50, limited: 0 },
    });
    // 150 pulls earn the 70 and 130 mileage tickets, leaving 130 paid pulls.
    expect(eventCost(timeline, "event-a")).toBe(-15_600);
  });

  it("spends a one-time ticket for the last pull a carried stack leaves", () => {
    const timeline = buildTestTimeline({
      initialResources: { pyroxene: 1_000, oneTimeTicket: 1, tenTimeTicket: 0 },
      scheduleItems: [callChargeEvent("event-a", "2026-07-02T00:00:00.000Z")],
      options: ceilOptions,
      recruitmentStacks: { regular: 199, limited: 0 },
    });
    const entry = timeline.find((item) => item.source.event?.uid === "event-a");
    expect(entry?.resourceDelta).toEqual({ pyroxene: 0, oneTimeTicket: -1, tenTimeTicket: 0 });
  });

  it("carries a manual count over to the next event of the same scope", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 60 }]]),
      scheduleItems: [
        callChargeEvent("event-b", "2026-07-04T00:00:00.000Z"),
        callChargeEvent("event-a", "2026-07-02T00:00:00.000Z"),
      ],
      options: ceilOptions,
    });
    expect(eventCost(timeline, "event-a")).toBe(-7_200);
    // 140 pulls from a carried stack of 60; the 70 and 130 tickets leave 120 paid pulls.
    expect(eventCost(timeline, "event-b")).toBe(-14_400);
  });

  it("resets the stack after an automatic event and keeps scopes independent", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 80 }]]),
      scheduleItems: [
        callChargeEvent("event-a", "2026-07-02T00:00:00.000Z", [limitedRecruitment]),
        callChargeEvent("event-b", "2026-07-04T00:00:00.000Z"),
        callChargeEvent("event-c", "2026-07-06T00:00:00.000Z"),
      ],
      options: ceilOptions,
      recruitmentStacks: { regular: 100, limited: 0 },
    });
    // The limited event leaves the regular stack at 100: 100 pulls, one 70 ticket, 90 paid.
    expect(eventCost(timeline, "event-b")).toBe(-10_800);
    expect(eventCost(timeline, "event-c")).toBe(-19_200);
  });

  it("does not move the stack for a completed event", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: true, expectedTrials: 150 }]]),
      scheduleItems: [
        callChargeEvent("event-a", "2026-07-02T00:00:00.000Z"),
        callChargeEvent("event-b", "2026-07-04T00:00:00.000Z"),
      ],
      options: ceilOptions,
    });
    expect(eventCost(timeline, "event-a")).toBe(0);
    expect(eventCost(timeline, "event-b")).toBe(-19_200);
  });

  it("wraps a carried stack past the 200th pull guarantee", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 100 }]]),
      scheduleItems: [
        callChargeEvent("event-a", "2026-07-02T00:00:00.000Z"),
        callChargeEvent("event-b", "2026-07-04T00:00:00.000Z"),
      ],
      options: ceilOptions,
      recruitmentStacks: { regular: 150, limited: 0 },
    });
    // 150 + 100 passes the guaranteed 200th pull, so event-b starts from 50: 150 pulls, 130 paid.
    expect(eventCost(timeline, "event-b")).toBe(-15_600);
  });

  it("earns mileage tickets once on the pulls of both scopes", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([
        ["event-a", { completed: false, expectedTrials: null, targetTiers: { "student-3-한정 학생": 5 } }],
      ]),
      scheduleItems: [
        callChargeEvent("event-a", "2026-07-02T00:00:00.000Z", [pickupRecruitment(), limitedRecruitment]),
      ],
      options: ceilOptions,
    });
    // Regular 200 pulls plus limited ★5 (3 copies × 200 = 600 pulls): 800 pulls earn the 8 tickets once.
    expect(eventCost(timeline, "event-a")).toBe(-(800 - 80) * 120);
  });

  it("plans every copy a target tier needs under the legacy rules", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([
        ["event-a", { completed: false, expectedTrials: null, targetTiers: { "student-3-픽업 학생": 9 } }],
      ]),
      scheduleItems: [eventItem({ uid: "event-a", recruitmentRuleSet: "legacy_points" })],
      options: ceilOptions,
    });
    expect(eventCost(timeline, "event-a")).toBe(-8 * 200 * 120);
  });

  it("uses the event's own basis over the global basis", () => {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: null, pickupChance: "ceil" }]]),
      scheduleItems: [callChargeEvent("event-a", "2026-07-02T00:00:00.000Z")],
      options: { ...defaultOptions, event: { pickupChance: "average_pity" } },
    });
    const entry = timeline.find((item) => item.source.event?.uid === "event-a");
    expect(entry?.resourceDelta.pyroxene).toBe(-19_200);
    expect(entry?.accumulatedResourcesBand).toBeUndefined();
  });

  it("lowers the expected cost of a later event when an earlier manual count carries a stack", () => {
    const options = { ...defaultOptions, event: { pickupChance: "average_pity" as const } };
    const scheduleItems = [
      callChargeEvent("event-a", "2026-07-02T00:00:00.000Z"),
      callChargeEvent("event-b", "2026-07-04T00:00:00.000Z"),
    ];
    const withoutCarry = buildTestTimeline({ scheduleItems, options });
    const withCarry = buildTestTimeline({
      scheduleItems,
      options,
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials: 90 }]]),
    });
    expect(eventCost(withCarry, "event-b")!).toBeGreaterThan(eventCost(withoutCarry, "event-b")!);
  });
});

describe("buildTimeline mileage shared by both charge scopes", () => {
  const regularPickup = pickupRecruitment({ name: "모집 학생", recruitmentType: RecruitmentTypeEnum.Usual });
  const limitedPickup = pickupRecruitment({ name: "특별 학생", recruitmentType: RecruitmentTypeEnum.Limited });
  const bothScopes = [regularPickup, limitedPickup];
  const recruitmentPool = { tier2Count: 150, tier3Count: 202 };

  beforeAll(() => {
    jest.useFakeTimers({ now: new Date("2026-07-01T00:00:00.000Z") });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  function eventCost({
    pickupChance,
    recruitments = bothScopes,
    expectedTrials = null,
    targetTiers,
    tags = [],
    recruitmentStacks,
  }: {
    pickupChance: "average_pity" | "ceil";
    recruitments?: typeof bothScopes;
    expectedTrials?: number | null;
    targetTiers?: Record<string, 3 | 4 | 5 | 6 | 7 | 8 | 9>;
    tags?: string[];
    recruitmentStacks?: RecruitmentStacks;
  }): number | undefined {
    const timeline = buildTestTimeline({
      eventDataMap: new Map([["event-a", { completed: false, expectedTrials, targetTiers }]]),
      scheduleItems: [
        eventItem({ uid: "event-a", recruitmentRuleSet: "call_charge_v1", recruitments, recruitmentPool, tags }),
      ],
      options: { ...defaultOptions, event: { pickupChance } },
      recruitmentStacks,
    });
    return timeline.find((entry) => entry.source.event?.uid === "event-a")?.resourceDelta.pyroxene;
  }

  // The expected paid pulls from the rules alone: sum the pulls of both scopes, then take the mileage tickets
  // and the free pulls off once.
  function expectedAveragePyroxene(freePulls: number): number {
    const scopeDistribution = (recruitmentType: RecruitmentTypeEnum) => {
      const period: RecruitmentCostPeriod = {
        uid: "event-a",
        recruitmentType,
        targets: [{ key: "target", initialTier: 3, recruitmentType }],
        tier2PoolCount: recruitmentPool.tier2Count,
        tier3PoolCount: recruitmentPool.tier3Count,
      };
      return simulateRecruitmentCost(period, "call_charge_v1", { initialCharge: 0 });
    };
    const gross = convolvePullCostDistributions(
      scopeDistribution(RecruitmentTypeEnum.Usual),
      scopeDistribution(RecruitmentTypeEnum.Limited),
    );
    const paid = applyRecruitmentFunding(gross, { freePulls, recruitmentPerks: true });
    const total = paid.reduce((sum, probability) => sum + probability, 0);
    const mean = paid.reduce((sum, probability, pulls) => sum + (probability / total) * pulls, 0);
    return -Math.round(mean) * 120;
  }

  it("counts the mileage once on the pulls of both scopes for the average_pity distribution", () => {
    expect(eventCost({ pickupChance: "average_pity" })).toBe(expectedAveragePyroxene(0));
  });

  it("takes the free pulls off once and lets them earn mileage for the average_pity distribution", () => {
    expect(eventCost({ pickupChance: "average_pity", tags: ["recruit_free_200"] })).toBe(expectedAveragePyroxene(200));
  });

  it("counts the mileage once on a manual pull count split across both scopes", () => {
    // 150 pulls per scope, 300 together: the 70, 130, 150, 170 and 270 tickets leave 250 paid pulls.
    expect(eventCost({ pickupChance: "ceil", expectedTrials: 300 })).toBe(-250 * 120);
  });

  it("takes the free pulls off the shared total of a manual pull count", () => {
    // 300 pulls - 200 free - 5 tickets of 10 pulls = 50 paid pulls.
    expect(eventCost({ pickupChance: "ceil", expectedTrials: 300, tags: ["recruit_free_200"] })).toBe(-50 * 120);
  });

  it("counts the mileage once on the ceiling pulls of both scopes", () => {
    const targetTiers = { "student-3-특별 학생": 5 as const };
    // Regular 200 pulls plus limited ★5 600 pulls: 800 pulls earn 8 tickets once, leaving 720 paid pulls.
    expect(eventCost({ pickupChance: "ceil", targetTiers })).toBe(-720 * 120);
  });

  it("takes the free pulls off the shared total of the ceiling pulls", () => {
    const targetTiers = { "student-3-특별 학생": 5 as const };
    // 800 pulls - 200 free - 8 tickets of 10 pulls = 520 paid pulls.
    expect(eventCost({ pickupChance: "ceil", targetTiers, tags: ["recruit_free_200"] })).toBe(-520 * 120);
  });

  it("starts each scope of the ceiling pulls from its own stack and still counts the mileage once", () => {
    // Regular stack 100 leaves 100 pulls and limited stack 150 leaves 50: 150 together earn the 70 and 130 tickets.
    expect(eventCost({ pickupChance: "ceil", recruitmentStacks: { regular: 100, limited: 150 } })).toBe(-130 * 120);
  });

  it("gives the same tickets and pyroxene as the recruitment simulator for the same pulls and free pulls", () => {
    for (const ruleSet of ["call_charge_v1", "legacy_points"] as const) {
      for (const pulls of [60, 70, 80, 100, 120, 150, 160, 200, 300, 400]) {
        for (const freePulls of [0, 100, 200]) {
          const timeline = buildTestTimeline({
            eventDataMap: new Map([["event-a", { completed: false, expectedTrials: pulls }]]),
            scheduleItems: [
              eventItem({
                uid: "event-a",
                recruitmentRuleSet: ruleSet,
                recruitments: bothScopes,
                recruitmentPool,
                tags: freePulls > 0 ? [`recruit_free_${freePulls}`] : [],
              }),
            ],
            options: { ...defaultOptions, event: { pickupChance: "ceil" } },
          });
          const entry = timeline.find((item) => item.source.event?.uid === "event-a");
          const spending = calculateRecruitmentSpending({ ruleSet, pulls, freePulls });
          expect(entry?.pickupPlan?.pulls).toBe(pulls);
          expect(Math.abs(entry?.resourceDelta.pyroxene ?? 0)).toBe(spending.pyroxene);
          expect(spending.tickets).toBe(
            ruleSet === "call_charge_v1" ? getUsableRecruitmentPerkTenPullTicketCount(pulls) : 0,
          );
        }
      }
    }
  });

  it("keeps the mileage of a single scope as before", () => {
    // Regular only: 200 pulls earn 4 tickets, leaving 160 paid pulls.
    expect(eventCost({ pickupChance: "ceil", recruitments: [regularPickup] })).toBe(-160 * 120);
  });
});

describe("recruitment target copies from the owned state", () => {
  const ceilOptions = { ...defaultOptions, event: { pickupChance: "ceil" as const } };
  const pickupUid = "student-3-픽업 학생";
  const legacyEvent = eventItem({ uid: "event-a", recruitmentRuleSet: "legacy_points" });

  function eventEntry(timeline: ReturnType<typeof buildTestTimeline>) {
    return timeline.find((entry) => entry.source.type === "event" && entry.source.event?.uid === "event-a");
  }

  function targetData(targetTier: 3 | 4 | 5 | 6 | 7 | 8 | 9, expectedTrials: number | null = null) {
    return new Map<string, PyroxeneTimelineEventData>([
      [
        "event-a",
        { completed: false, expectedTrials, targetTiers: targetTier === 3 ? {} : { [pickupUid]: targetTier } },
      ],
    ]);
  }

  it("keeps the unowned counts when no owned state is given", () => {
    const tiers = [3, 4, 5, 6, 7, 8, 9] as const;
    expect(tiers.map((tier) => getRecruitmentTargetCopies(tier, undefined))).toEqual([1, 1, 3, 3, 4, 6, 8]);
    expect(tiers.map((tier) => getRecruitmentTargetCopies(tier, { tier: null, eleph: 0 }))).toEqual([
      1, 1, 3, 3, 4, 6, 8,
    ]);
  });

  it("subtracts held eleph from an unowned student but still needs the first copy", () => {
    // ★5 needs 220 eleph from ★3; 150 held plus the 100 first-acquisition bonus cover it.
    expect(getRecruitmentTargetCopies(5, { tier: null, eleph: 150 })).toBe(1);
    // ★9 needs 720; 300 held and the bonus leave 320, so four duplicates follow the first copy.
    expect(getRecruitmentTargetCopies(9, { tier: null, eleph: 300 })).toBe(5);
  });

  it("starts an owned student from its tier, counting duplicate and bonus eleph on the first copy", () => {
    // Owned ★3 to ★4 needs 100 eleph; the first copy gives 200.
    expect(getRecruitmentTargetCopies(4, { tier: 3, eleph: 0 })).toBe(1);
    // Owned ★4 with 50 eleph to ★5 needs 70 more.
    expect(getRecruitmentTargetCopies(5, { tier: 4, eleph: 50 })).toBe(1);
    // Owned ★4 with 50 eleph to ★9 needs 570 more: 200 from the first copy, then 4 × 100.
    expect(getRecruitmentTargetCopies(9, { tier: 4, eleph: 50 })).toBe(5);
  });

  it("needs no copy when the owned tier or held eleph already reaches the target", () => {
    expect(getRecruitmentTargetCopies(3, { tier: 3, eleph: 0 })).toBe(0);
    expect(getRecruitmentTargetCopies(5, { tier: 7, eleph: 0 })).toBe(0);
    expect(getRecruitmentTargetCopies(5, { tier: 4, eleph: 120 })).toBe(0);
  });

  it("merges owned tiers and held eleph and reports an unavailable source as null", () => {
    const readAt = "2026-07-01T00:00:00.000Z";
    expect(buildRecruitmentOwnedSnapshot(readAt, ["a", "b", "c", "a"], { a: 4 }, { a: 30, b: 120 })).toEqual({
      readAt,
      states: { a: { tier: 4, eleph: 30 }, b: { tier: null, eleph: 120 } },
    });
    // Eleph without an inventory record is null (not entered); a recorded 0 stays 0.
    expect(buildRecruitmentOwnedSnapshot(readAt, ["a", "b", "c"], { a: 4 }, { b: 0 })).toEqual({
      readAt,
      states: { a: { tier: 4, eleph: null }, b: { tier: null, eleph: 0 } },
    });
    expect(buildRecruitmentOwnedSnapshot(readAt, ["a"], null, {})).toBeNull();
    expect(buildRecruitmentOwnedSnapshot(readAt, ["a"], { a: 4 }, null)).toBeNull();
  });

  it("keeps the unowned start for an event that began before the owned state was read", () => {
    const timeline = buildTestTimeline({
      eventDataMap: targetData(9),
      scheduleItems: [legacyEvent],
      options: ceilOptions,
      ownedStates: { [pickupUid]: { tier: 4, eleph: 50 } },
      ownedReadAt: "2026-07-02T12:00:00.000Z",
    });
    expect(eventEntry(timeline)?.resourceDelta.pyroxene).toBe(-8 * 200 * 120);
  });

  it("plans fewer pulls for an owned ★4 student with eleph", () => {
    const unowned = buildTestTimeline({
      eventDataMap: targetData(9),
      scheduleItems: [legacyEvent],
      options: ceilOptions,
    });
    const owned = buildTestTimeline({
      eventDataMap: targetData(9),
      scheduleItems: [legacyEvent],
      options: ceilOptions,
      ownedStates: { [pickupUid]: { tier: 4, eleph: 50 } },
    });
    expect(eventEntry(unowned)?.resourceDelta.pyroxene).toBe(-8 * 200 * 120);
    expect(eventEntry(owned)?.resourceDelta.pyroxene).toBe(-5 * 200 * 120);
  });

  it("keeps a reached target as a target event with no pulls and leaves the stacks", () => {
    const timeline = buildTestTimeline({
      eventDataMap: targetData(3),
      scheduleItems: [eventItem({ uid: "event-a", recruitmentRuleSet: "call_charge_v1" })],
      options: ceilOptions,
      recruitmentStacks: { regular: 40, limited: 0 },
      ownedStates: { [pickupUid]: { tier: 3, eleph: 0 } },
    });
    const entry = eventEntry(timeline);
    expect(entry?.resourceDelta).toEqual({ pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 });
    expect(entry?.pickupPlan).toEqual({ basis: "ceil", basisOverridden: false, pulls: 0, freePulls: 0, stacks: [] });
  });

  it("still spends a manual count when the target is already reached", () => {
    const timeline = buildTestTimeline({
      eventDataMap: targetData(3, 30),
      scheduleItems: [legacyEvent],
      options: ceilOptions,
      ownedStates: { [pickupUid]: { tier: 5, eleph: 0 } },
    });
    expect(eventEntry(timeline)?.resourceDelta.pyroxene).toBe(-30 * 120);
    expect(eventEntry(timeline)?.pickupPlan?.basis).toBe("manual");
  });

  it("keeps one copy for a ★2 pickup student whatever its owned state", () => {
    const tier2 = pickupRecruitment({ initialTier: 2 });
    const event = eventItem({ uid: "event-a", recruitmentRuleSet: "legacy_points", recruitments: [tier2] });
    const withoutOwned = buildTestTimeline({ scheduleItems: [event], options: ceilOptions });
    const withOwned = buildTestTimeline({
      scheduleItems: [event],
      options: ceilOptions,
      ownedStates: { "student-2-픽업 학생": { tier: 5, eleph: 500 } },
    });
    expect(eventEntry(withOwned)?.resourceDelta).toEqual(eventEntry(withoutOwned)?.resourceDelta);
  });
});
