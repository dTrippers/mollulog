import type { Attack, Defense } from "~/graphql/graphql";
import type { UtcIsoString } from "~/lib/date-time";
import type { GameTextLanguage } from "~/lib/game-text";
import type { Role } from "~/models/content.d";

// Student lookups, level limits and party slot views for the 2.0 season screens.

export type RaidPartyStudentInfo = {
  name: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  altNames?: string[];
  attackType: Attack;
  defenseType: Defense;
  role: Role;
  /** Set for records of a student with several forms. Ownership and statistics belong to the representative. */
  primaryUid?: string;
  formIndex?: number;
};

export type RaidPartyStudentMap = Record<string, RaidPartyStudentInfo>;

type RaidPartyStudentSource = Pick<RaidPartyStudentInfo, "name" | "attackType" | "defenseType" | "role"> & {
  altNames?: string[];
};

/**
 * Builds the student lookup for party slots. Party records name the exact form that was deployed, so every form
 * record is included with its representative and form number.
 */
export function buildRaidPartyStudentMap(
  students: Record<string, RaidPartyStudentSource>,
  forms: Record<string, RaidPartyStudentSource & { primaryUid: string; formIndex: number }>,
): RaidPartyStudentMap {
  const studentMap: RaidPartyStudentMap = {};
  for (const [uid, { name, altNames, attackType, defenseType, role }] of Object.entries(students)) {
    studentMap[uid] = {
      name,
      ...(altNames && altNames.length > 0 ? { altNames } : {}),
      attackType,
      defenseType,
      role,
    };
  }
  for (const [uid, { name, altNames, attackType, defenseType, role, primaryUid, formIndex }] of Object.entries(forms)) {
    const formAltNames = altNames ?? students[primaryUid]?.altNames;
    studentMap[uid] = {
      name,
      ...(formAltNames && formAltNames.length > 0 ? { altNames: formAltNames } : {}),
      attackType,
      defenseType,
      role,
      primaryUid,
      formIndex,
    };
  }
  return studentMap;
}

/** Whether statistics keyed by this UID belong to a listed student rather than to one of its other forms. */
export function isRepresentativeStudent(uid: string, student: RaidPartyStudentInfo | undefined): boolean {
  return student !== undefined && (student.primaryUid === undefined || student.primaryUid === uid);
}

export function isRecruitedStudent(
  uid: string,
  student: RaidPartyStudentInfo | undefined,
  recruitedStudentTiers: Record<string, number>,
): boolean {
  return recruitedStudentTiers[student?.primaryUid ?? uid] !== undefined;
}

const maximumLevels: Record<string, number> = {
  "2021-11-09": 70,
  "2022-03-22": 73,
  "2022-05-17": 75,
  "2022-09-06": 78,
  "2022-12-20": 80,
  "2023-03-28": 83,
  "2023-07-25": 85,
  "2024-01-30": 88,
  "2024-07-23": 90,
};

export function getMaxLevelAt(date: UtcIsoString | Date): number {
  const targetDate = date instanceof Date ? date : new Date(date);
  const dates = Object.keys(maximumLevels).sort();
  for (let i = dates.length - 1; i >= 0; i--) {
    if (targetDate >= new Date(dates[i])) {
      return maximumLevels[dates[i]];
    }
  }
  return 70;
}

/** One slot of a party as the 2.0 season screens draw it. A null uid is an empty slot. */
export type PartySlotView = {
  uid: string | null;
  name: string | null;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  attackType?: Attack | null;
  defenseType?: Defense | null;
  role?: Role | null;
  // The total tier: 1–5 stars, 6–9 exclusive weapon levels 1–4. Null when the record has none.
  tier: number | null;
  isAssist: boolean;
  // Starting skill order (1..5) when the rank or video record carries it.
  startingSkillOrder?: number | null;
  // Set when the Sensei has signed in and has not recruited the student.
  unrecruited: boolean;
};

type ServerSlotSource = {
  slot: "student" | "empty";
  student?: { uid: string; tier: number; weaponTier?: number; isAssist?: boolean; startingSkillOrder?: number | null };
};

type RankSlotSource = {
  studentUid: string | null;
  tier: number | null;
  isAssist: boolean | null;
  startingSkillOrder?: number | null;
};

function slotView(
  uid: string | null,
  tier: number | null,
  isAssist: boolean,
  startingSkillOrder: number | null,
  students: RaidPartyStudentMap,
  recruitedStudentTiers: Record<string, number> | null,
): PartySlotView {
  if (!uid) {
    return {
      uid: null,
      name: null,
      attackType: null,
      defenseType: null,
      role: null,
      tier: null,
      isAssist: false,
      startingSkillOrder: null,
      unrecruited: false,
    };
  }
  const student = students[uid];
  return {
    uid,
    name: student?.name ?? null,
    ...(student?.nameLanguage ? { nameLanguage: student.nameLanguage } : {}),
    attackType: student?.attackType ?? null,
    defenseType: student?.defenseType ?? null,
    role: student?.role ?? null,
    tier,
    isAssist,
    startingSkillOrder,
    unrecruited: recruitedStudentTiers !== null && !isRecruitedStudent(uid, student, recruitedStudentTiers),
  };
}

/** Slots of a party from the range statistics (often used parties). Their tier is the star and weapon tier apart. */
export function partySlotsFromServer(
  party: { students: ServerSlotSource[] },
  students: RaidPartyStudentMap,
  recruitedStudentTiers: Record<string, number> | null,
): PartySlotView[] {
  return party.students.map((slot) => {
    const student = slot.slot === "empty" ? undefined : slot.student;
    if (!student) return slotView(null, null, false, null, students, recruitedStudentTiers);
    const total = Number(student.tier || 0) + Number(student.weaponTier || 0);
    return slotView(
      student.uid,
      total > 0 ? total : null,
      student.isAssist ?? false,
      student.startingSkillOrder ?? null,
      students,
      recruitedStudentTiers,
    );
  });
}

/** Slots of a party from a rank entry, whose tier is already the total tier. */
export function partySlotsFromRank(
  slots: RankSlotSource[],
  students: RaidPartyStudentMap,
  recruitedStudentTiers: Record<string, number> | null,
): PartySlotView[] {
  return slots.map((slot) =>
    slotView(
      slot.studentUid,
      slot.tier,
      slot.isAssist ?? false,
      slot.startingSkillOrder ?? null,
      students,
      recruitedStudentTiers,
    ),
  );
}
