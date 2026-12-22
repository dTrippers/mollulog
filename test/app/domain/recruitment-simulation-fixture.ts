import type { RecruitmentPoolSnapshot, SimulationStudent } from "~/domain/recruitment-simulator";
import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";

// A pool shaped like a real period: a few pickups, then the non-pickup students by tier.
function student(uid: string, initialTier: number): SimulationStudent {
  return {
    uid,
    name: uid,
    initialTier,
    attackType: "explosion" as Attack,
    defenseType: "light" as Defense,
    role: "striker" as SimulationStudent["role"],
  };
}

export type SnapshotOptions = {
  recruitmentType?: RecruitmentTypeEnum;
  pickups: { uid: string; initialTier: 2 | 3; recruitmentType: RecruitmentTypeEnum }[];
  tier1?: number;
  tier2?: number;
  tier3?: number;
};

/** Pickups are part of the tier pools, as in `buildRecruitmentPoolSnapshot`; the counts include them. */
export function buildFixtureSnapshot({
  recruitmentType = "limited" as RecruitmentTypeEnum,
  pickups,
  tier1 = 24,
  tier2 = 45,
  tier3 = 70,
}: SnapshotOptions): RecruitmentPoolSnapshot {
  const pickupStudents = pickups.map((pickup) => ({
    ...student(pickup.uid, pickup.initialTier),
    recruitmentType: pickup.recruitmentType,
  }));
  const pool = (tier: 1 | 2 | 3, count: number) => {
    const own = pickupStudents
      .filter((pickup) => pickup.initialTier === tier)
      .map(({ recruitmentType: _type, ...rest }) => rest);
    const fillers = Array.from({ length: Math.max(0, count - own.length) }, (_, index) =>
      student(`t${tier}-${index}`, tier),
    );
    return [...fillers, ...own];
  };
  return {
    recruitmentGroupUid: "fixture-group",
    recruitmentType,
    startAt: "2026-12-01T00:00:00.000Z",
    pickupStudents,
    nonPickupStudentsByTier: { tier1: pool(1, tier1), tier2: pool(2, tier2), tier3: pool(3, tier3) },
  };
}
