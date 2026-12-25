import hangul from "hangul-js";
import { Attack, Defense } from "~/graphql/graphql";
import { formatInstant } from "~/lib/date-time";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { equipmentTypeOrder } from "~/locales/ko";
import type { Position, TacticRole } from "~/models/content.d";
import type { Role } from "~/models/student";
import type { StudentDirectoryStudent } from "~/models/student-directory";

export const STUDENT_DIRECTORY_SORTS = [
  "release",
  "name",
  "initialTier",
  "street",
  "outdoor",
  "indoor",
  "school",
  "club",
  "myTier",
  "myLevel",
  "myBond",
] as const;
export type StudentDirectorySort = (typeof STUDENT_DIRECTORY_SORTS)[number];
export type StudentDirectorySortDirection = "asc" | "desc";
export type StudentDirectoryGroupBy = "none" | "school" | "attackType" | "defenseType" | "role" | "position";
export type StudentDirectoryDisplayField =
  | "none"
  | "sortValue"
  | "school"
  | "attackType"
  | "defenseType"
  | "role"
  | "tacticRole"
  | "position"
  | "equipment1"
  | "equipment2"
  | "equipment3"
  | "initialTier"
  | "age"
  | "schoolYear"
  | "height"
  | "street"
  | "outdoor"
  | "indoor";

export const STUDENT_DIRECTORY_SCHOOLS = [
  "abydos",
  "gehenna",
  "millennium",
  "trinity",
  "hyakkiyako",
  "shanhaijing",
  "redwinter",
  "valkyrie",
  "srt",
  "arius",
  "highlander",
  "wildhunt",
  "odyssey",
  "schale",
  "others",
] as const;
export const STUDENT_DIRECTORY_SKILL_EFFECTS = [
  "debuff",
  "crowd_control",
  "heal",
  "shield",
  "cleanse",
  "knockback",
  "self_reposition",
  "summon",
  "obstacle",
] as const;
export const STUDENT_DIRECTORY_ACQUISITION_TYPES = [
  "regular",
  "limited",
  "festival",
  "event_reward",
  "archive",
] as const;
export const STUDENT_DIRECTORY_WEAPON_TYPES = [
  "sg",
  "smg",
  "ar",
  "gl",
  "hg",
  "rl",
  "sr",
  "mg",
  "rg",
  "mt",
  "ft",
] as const;
export const STUDENT_DIRECTORY_TERRAIN_RANKS = ["SS", "S", "A", "B", "C", "D"] as const;
export const STUDENT_DIRECTORY_INITIAL_TIERS = [1, 2, 3] as const;

export type StudentDirectoryFilterState = {
  attackTypes: Attack[];
  defenseTypes: Defense[];
  classes: Role[];
  roles: TacticRole[];
  recruitment: ("recruited" | "unrecruited")[];
  schools: string[];
  clubUids: string[];
  unaffiliatedClub: boolean;
  costumes: string[];
  baseCostume: boolean;
  positions: Position[];
  terrain: {
    street: string[];
    outdoor: string[];
    indoor: string[];
  };
  weaponTypes: string[];
  cover: boolean[];
  skillEffects: string[];
  acquisitionTypes: string[];
  initialTiers: number[];
  equipmentSlots: [string[], string[], string[]];
  sort: StudentDirectorySort;
  direction: StudentDirectorySortDirection;
  displayBy: StudentDirectoryDisplayField;
  groupBy: StudentDirectoryGroupBy;
  search: string;
};

export type StudentDirectoryPersonalRecord = {
  status: "unknown" | "unrecruited" | "recruited";
  tier: number | null;
  level: number | null;
  bondLevel: number | null;
};
export type StudentDirectoryPersonalState =
  | { status: "signed-out" }
  | { status: "failed" }
  | { status: "loaded"; byPrimaryUid: Record<string, StudentDirectoryPersonalRecord> };

export const defaultStudentDirectoryFilterState: StudentDirectoryFilterState = {
  attackTypes: [],
  defenseTypes: [],
  classes: [],
  roles: [],
  recruitment: [],
  schools: [],
  clubUids: [],
  unaffiliatedClub: false,
  costumes: [],
  baseCostume: false,
  positions: [],
  terrain: { street: [], outdoor: [], indoor: [] },
  weaponTypes: [],
  cover: [],
  skillEffects: [],
  acquisitionTypes: [],
  initialTiers: [],
  equipmentSlots: [[], [], []],
  sort: "release",
  direction: "desc",
  displayBy: "none",
  groupBy: "none",
  search: "",
};

export const studentDirectoryMessages = defineMessages({
  ko: {
    unknown: "알 수 없음",
    none: "없음",
    display: {
      none: "없음",
      sortValue: "정렬 값",
      school: "학교",
      attackType: "공격 타입",
      defenseType: "방어 타입",
      role: "클래스",
      tacticRole: "역할",
      position: "포지션",
      equipment1: "장비 1",
      equipment2: "장비 2",
      equipment3: "장비 3",
      initialTier: "초기 성급",
      age: "나이",
      schoolYear: "학년",
      height: "키",
      street: "시가지 적성",
      outdoor: "야외 적성",
      indoor: "실내 적성",
    },
    group: {
      none: "그룹 없음",
      school: "학교",
      attackType: "공격 타입",
      defenseType: "방어 타입",
      role: "클래스",
      position: "포지션",
    },
    sort: {
      release: "출시",
      name: "이름",
      initialTier: "초기 성급",
      street: "시가지 적성",
      outdoor: "야외 적성",
      indoor: "실내 적성",
      school: "학교",
      club: "동아리",
      myTier: "내 등급",
      myLevel: "내 레벨",
      myBond: "내 인연 랭크",
    },
    direction: {
      latest: "최신순",
      oldest: "과거순",
      nameAscending: "가나다순",
      nameDescending: "역순",
      highest: "높은 순",
      lowest: "낮은 순",
    },
    skillEffect: {
      debuff: "디버프",
      crowd_control: "군중 제어",
      heal: "회복",
      shield: "보호막",
      cleanse: "정화",
      knockback: "넉백",
      self_reposition: "위치 이동",
      summon: "소환",
      obstacle: "장애물",
    },
    acquisition: {
      regular: "통상",
      limited: "한정",
      festival: "페스",
      event_reward: "배포",
      archive: "아카이브",
    },
    recruitment: { recruited: "모집함", unrecruited: "미모집" },
    cover: { usable: "엄폐 가능", unusable: "엄폐 불가" },
    baseCostume: { label: "기본", accessibleLabel: "기본 이격" },
    upcoming: "예정",
    upcomingRelease: (date: string) => `${date} 출시 예정`,
    notEntered: "미입력",
    exclusiveWeapon: (stage: number) => `고유무기 ${stage}성`,
    myTier: (tier: number) => `내 등급 ${tier}성`,
    initialTier: (tier: number) => `초기 성급 ${tier}성`,
    tierChip: (tier: number) => `${tier}성`,
    terrainRank: (terrain: string, rank: string) => `${terrain} 적성 ${rank}`,
    terrainUnknown: (terrain: string) => `${terrain} 적성 알 수 없음`,
    equipmentChip: (slot: number, equipment: string) => `장비${slot} ${equipment}`,
  },
  en: {
    unknown: "Unknown",
    none: "None",
    display: {
      none: "None",
      sortValue: "Sort value",
      school: "School",
      attackType: "Attack Type",
      defenseType: "Defense Type",
      role: "Class",
      tacticRole: "Role",
      position: "Position",
      equipment1: "Equipment 1",
      equipment2: "Equipment 2",
      equipment3: "Equipment 3",
      initialTier: "Initial star level",
      age: "Age",
      schoolYear: "School year",
      height: "Height",
      street: "Urban adaptation",
      outdoor: "Field adaptation",
      indoor: "Indoor adaptation",
    },
    group: {
      none: "No groups",
      school: "School",
      attackType: "Attack Type",
      defenseType: "Defense Type",
      role: "Class",
      position: "Position",
    },
    sort: {
      release: "Release",
      name: "Name",
      initialTier: "Initial star level",
      street: "Urban adaptation",
      outdoor: "Field adaptation",
      indoor: "Indoor adaptation",
      school: "School",
      club: "Club",
      myTier: "My star level",
      myLevel: "My level",
      myBond: "My relationship rank",
    },
    direction: {
      latest: "Newest",
      oldest: "Oldest",
      nameAscending: "Ascending",
      nameDescending: "Descending",
      highest: "Highest",
      lowest: "Lowest",
    },
    skillEffect: {
      debuff: "Debuff",
      crowd_control: "Crowd Control",
      heal: "Recovery",
      shield: "Barrier",
      cleanse: "Debuff Removal",
      knockback: "Knockback",
      self_reposition: "Reposition",
      summon: "Summon",
      obstacle: "Obstacle",
    },
    acquisition: {
      regular: "Regular",
      limited: "Limited",
      festival: "Fest",
      event_reward: "Event",
      archive: "Archive",
    },
    recruitment: { recruited: "Recruited", unrecruited: "Not recruited" },
    cover: { usable: "Uses Cover", unusable: "Doesn't Use Cover" },
    baseCostume: { label: "Original", accessibleLabel: "Original outfit" },
    upcoming: "Upcoming",
    upcomingRelease: (date: string) => `Releases ${date}`,
    notEntered: "Not entered",
    exclusiveWeapon: (stage: number) => `Exclusive Weapon star level ${stage}`,
    myTier: (tier: number) => `My star level ${tier}`,
    initialTier: (tier: number) => `Initial star level ${tier}`,
    tierChip: (tier: number) => `${tier}★`,
    terrainRank: (terrain: string, rank: string) => `${terrain} adaptation ${rank}`,
    terrainUnknown: (terrain: string) => `${terrain} adaptation unknown`,
    equipmentChip: (slot: number, equipment: string) => `Equipment ${slot}: ${equipment}`,
  },
});

export const STUDENT_DIRECTORY_DISPLAY_OPTIONS = Object.keys(
  studentDirectoryMessages.ko.display,
) as StudentDirectoryDisplayField[];
export const STUDENT_DIRECTORY_GROUP_OPTIONS = Object.keys(
  studentDirectoryMessages.ko.group,
) as StudentDirectoryGroupBy[];

export function getStudentDirectoryDisplayOptions(
  language: SiteLanguage,
): { value: StudentDirectoryDisplayField; label: string }[] {
  const labels: Record<StudentDirectoryDisplayField, string> = studentDirectoryMessages[language].display;
  return STUDENT_DIRECTORY_DISPLAY_OPTIONS.map((value) => ({ value, label: labels[value] }));
}

export function getStudentDirectoryGroupOptions(
  language: SiteLanguage,
): { value: StudentDirectoryGroupBy; label: string }[] {
  const labels: Record<StudentDirectoryGroupBy, string> = studentDirectoryMessages[language].group;
  return STUDENT_DIRECTORY_GROUP_OPTIONS.map((value) => ({ value, label: labels[value] }));
}

export const STUDENT_DIRECTORY_ATTACK_TYPES = [
  Attack.Explosive,
  Attack.Piercing,
  Attack.Mystic,
  Attack.Sonic,
  Attack.Chemical,
] as const;
export const STUDENT_DIRECTORY_DEFENSE_TYPES = [
  Defense.Light,
  Defense.Heavy,
  Defense.Special,
  Defense.Elastic,
  Defense.Composite,
] as const;
export const STUDENT_DIRECTORY_CLASSES: Role[] = ["striker", "special"];
export const STUDENT_DIRECTORY_ROLES: TacticRole[] = ["attacker", "tank", "healer", "support", "tactical_support"];
export const STUDENT_DIRECTORY_POSITIONS: Position[] = ["front", "middle", "back"];
const allAttackTypes = [...STUDENT_DIRECTORY_ATTACK_TYPES, Attack.Normal];
const allDefenseTypes = [...STUDENT_DIRECTORY_DEFENSE_TYPES, Defense.Normal];
/** The Korean names, for screens that only exist in Korean. */
export const STUDENT_ACQUISITION_LABELS: Record<(typeof STUDENT_DIRECTORY_ACQUISITION_TYPES)[number], string> =
  studentDirectoryMessages.ko.acquisition;
const weaponLabels: Record<(typeof STUDENT_DIRECTORY_WEAPON_TYPES)[number], string> = {
  sg: "SG",
  smg: "SMG",
  ar: "AR",
  gl: "GL",
  hg: "HG",
  rl: "RL",
  sr: "SR",
  mg: "MG",
  rg: "RG",
  mt: "MT",
  ft: "FT",
};
const schoolOrder = new Map(STUDENT_DIRECTORY_SCHOOLS.map((school, index) => [school, index]));
const attackOrder = new Map(allAttackTypes.map((value, index) => [value, index]));
const defenseOrder = new Map(allDefenseTypes.map((value, index) => [value, index]));
const roleOrder = new Map(STUDENT_DIRECTORY_CLASSES.map((value, index) => [value, index]));
const positionOrder = new Map(STUDENT_DIRECTORY_POSITIONS.map((value, index) => [value, index]));
const rankOrder = new Map(
  STUDENT_DIRECTORY_TERRAIN_RANKS.map((value, index) => [value, STUDENT_DIRECTORY_TERRAIN_RANKS.length - index]),
);

// The costume (이격) name is the parenthesized suffix of a student's name, such as 수영복 in 히나(수영복). BAQL has no
// separate field for it. A name without the suffix is the student's base costume. Japanese names use full-width brackets.
export function getStudentCostumeName(name: string): string | null {
  return /[(（]([^()（）]+)[)）]$/.exec(name)?.[1].trim() || null;
}

/** The costume in the language its student's name is in. */
function studentCostume(student: StudentDirectoryStudent): GameText | null {
  if (student.name === null) return null;
  const value = getStudentCostumeName(gameTextValue(student.name));
  const language = gameTextLang(student.name);
  return value !== null && language ? { value, language } : value;
}

function compareGameTexts(a: GameText, b: GameText, language: SiteLanguage): number {
  return gameTextValue(a).localeCompare(gameTextValue(b), language);
}

/** Whether a name contains what the visitor typed. Korean also matches by partial syllables. */
function matchesSearch(name: string, search: string, language: SiteLanguage): boolean {
  if (language === "ko") return hangul.search(name, search) >= 0;
  // NFKC makes full-width brackets and half-width katakana equal to their usual forms.
  const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
  return normalize(name).includes(normalize(search));
}

export function getStudentDirectoryFilterOptions(students: StudentDirectoryStudent[], language: SiteLanguage) {
  const { schoolShort, equipmentType } = gameTerms[language];
  const schoolValues = new Set(students.map(({ school }) => school).filter(isKnownSchool));
  const schools = STUDENT_DIRECTORY_SCHOOLS.filter((school) => schoolValues.has(school)).map((value) => ({
    value,
    label: schoolShort[value],
  }));
  const knownSchools = new Set(schools.map(({ value }) => value));
  const clubs = new Map<string, { school: string; uid: string; name: GameText }>();
  for (const student of students) {
    if (student.club?.uid && student.club.name && isKnownSchool(student.school) && knownSchools.has(student.school)) {
      clubs.set(student.club.uid, { school: student.school, uid: student.club.uid, name: student.club.name });
    }
  }
  const clubGroups = [...clubs.values()]
    .sort((a, b) => schoolIndex(a.school) - schoolIndex(b.school) || compareGameTexts(a.name, b.name, language))
    .reduce<{ school: string; label: string; clubs: { uid: string; label: GameText }[] }[]>((groups, club) => {
      const previous = groups.at(-1);
      if (previous?.school === club.school) {
        previous.clubs.push({ uid: club.uid, label: club.name });
      } else {
        groups.push({
          school: club.school,
          label: schoolShort[club.school],
          clubs: [{ uid: club.uid, label: club.name }],
        });
      }
      return groups;
    }, []);
  const costumes = [
    ...new Map(
      students.flatMap((student) => {
        const costume = studentCostume(student);
        return costume === null ? [] : [[gameTextValue(costume), costume] as const];
      }),
    ).values(),
  ].sort((a, b) => compareGameTexts(a, b, language));
  const weaponValues = new Set(students.map(({ weaponType }) => weaponType).filter(isKnownWeaponType));
  const equipmentSlots = [0, 1, 2].map((slot) => {
    const values = new Set(
      students.map(({ equipments }) => equipments[slot]).filter((value) => Boolean(equipmentType[value])),
    );
    return equipmentTypeOrder
      .filter((value) => values.has(value))
      .map((value) => ({ value, label: equipmentType[value] }));
  }) as [{ value: string; label: string }[], { value: string; label: string }[], { value: string; label: string }[]];
  return {
    schools,
    clubGroups,
    clubUids: [...clubs.keys()],
    costumes,
    weaponTypes: STUDENT_DIRECTORY_WEAPON_TYPES.filter((value) => weaponValues.has(value)).map((value) => ({
      value,
      label: weaponLabels[value],
    })),
    equipmentSlots,
  };
}

export function getStudentDirectoryVisibleState(
  state: StudentDirectoryFilterState,
  personalStatus: StudentDirectoryPersonalState["status"],
): StudentDirectoryFilterState {
  if (personalStatus === "loaded") return state;
  const hasPersonalSort = state.sort.startsWith("my");
  return {
    ...state,
    recruitment: [],
    sort: hasPersonalSort ? "release" : state.sort,
    direction: hasPersonalSort ? "desc" : state.direction,
  };
}

export function clearStudentDirectoryFilters(state: StudentDirectoryFilterState): StudentDirectoryFilterState {
  return {
    ...defaultStudentDirectoryFilterState,
    sort: state.sort,
    direction: state.direction,
    displayBy: state.displayBy,
    groupBy: state.groupBy,
  };
}

export function hasStudentDirectoryFilters(state: StudentDirectoryFilterState): boolean {
  return Boolean(
    state.search ||
      state.attackTypes.length ||
      state.defenseTypes.length ||
      state.classes.length ||
      state.roles.length ||
      state.recruitment.length ||
      state.schools.length ||
      state.clubUids.length ||
      state.unaffiliatedClub ||
      state.costumes.length ||
      state.baseCostume ||
      state.positions.length ||
      Object.values(state.terrain).some((ranks) => ranks.length) ||
      state.weaponTypes.length ||
      state.cover.length ||
      state.skillEffects.length ||
      state.acquisitionTypes.length ||
      state.initialTiers.length ||
      state.equipmentSlots.some((slot) => slot.length),
  );
}

export function countStudentDirectoryFilterGroup(
  group:
    | keyof Pick<
        StudentDirectoryFilterState,
        | "schools"
        | "clubUids"
        | "costumes"
        | "positions"
        | "weaponTypes"
        | "cover"
        | "skillEffects"
        | "acquisitionTypes"
        | "initialTiers"
      >
    | "terrain"
    | "equipmentSlots",
  state: StudentDirectoryFilterState,
): number {
  if (group === "clubUids") return state.clubUids.length + Number(state.unaffiliatedClub);
  if (group === "costumes") return state.costumes.length + Number(state.baseCostume);
  if (group === "terrain") return Object.values(state.terrain).reduce((sum, ranks) => sum + ranks.length, 0);
  if (group === "equipmentSlots") return state.equipmentSlots.reduce((sum, slot) => sum + slot.length, 0);
  return state[group].length;
}

export function filterAndSortStudentDirectory(
  students: StudentDirectoryStudent[],
  state: StudentDirectoryFilterState,
  personal: StudentDirectoryPersonalState,
  language: SiteLanguage,
): StudentDirectoryStudent[] {
  const normalizedSearch = state.search.trim();
  const filtered = students.filter((student) => {
    if (state.attackTypes.length && !state.attackTypes.includes(student.attackType)) return false;
    if (state.defenseTypes.length && !state.defenseTypes.includes(student.defenseType)) return false;
    if (state.classes.length && !state.classes.includes(student.role)) return false;
    if (state.roles.length && !state.roles.includes(student.tacticRole)) return false;
    if (state.schools.length && (!isKnownSchool(student.school) || !state.schools.includes(student.school)))
      return false;
    if (state.positions.length && !state.positions.includes(student.position)) return false;
    if (state.clubUids.length || state.unaffiliatedClub) {
      const club = student.club;
      const hasKnownClub = Boolean(club?.uid && club.name);
      if (!(hasKnownClub && state.clubUids.includes(club?.uid ?? "")) && !(club === null && state.unaffiliatedClub)) {
        return false;
      }
    }
    if (state.costumes.length || state.baseCostume) {
      const costume = gameTextValue(studentCostume(student));
      if (!(costume !== null && state.costumes.includes(costume)) && !(costume === null && state.baseCostume))
        return false;
    }
    if (state.terrain.street.length && !state.terrain.street.includes(student.catalog?.terrainAdaptations.street ?? ""))
      return false;
    if (
      state.terrain.outdoor.length &&
      !state.terrain.outdoor.includes(student.catalog?.terrainAdaptations.outdoor ?? "")
    )
      return false;
    if (state.terrain.indoor.length && !state.terrain.indoor.includes(student.catalog?.terrainAdaptations.indoor ?? ""))
      return false;
    if (state.weaponTypes.length && !state.weaponTypes.includes(student.weaponType ?? "")) return false;
    if (state.cover.length && (student.canUseCover === null || !state.cover.includes(student.canUseCover)))
      return false;
    if (
      state.skillEffects.length &&
      !(student.skillEffectTags ?? []).some((effect) => state.skillEffects.includes(effect))
    ) {
      return false;
    }
    if (state.acquisitionTypes.length && !state.acquisitionTypes.includes(student.acquisitionType ?? "")) return false;
    if (state.initialTiers.length && !state.initialTiers.includes(student.initialTier)) return false;
    if (state.equipmentSlots.some((slot, index) => slot.length && !slot.includes(student.equipments[index] ?? "")))
      return false;
    if (state.recruitment.length) {
      if (personal.status !== "loaded") return false;
      const status = getStudentPersonalRecord(student, personal).status;
      const key = status === "recruited" ? "recruited" : status === "unrecruited" ? "unrecruited" : null;
      if (!key || !state.recruitment.includes(key)) return false;
    }
    if (
      normalizedSearch &&
      ![gameTextValue(student.name) ?? "", student.familyName ?? "", ...student.altNames].some((name) =>
        matchesSearch(name, normalizedSearch, language),
      )
    ) {
      return false;
    }
    return true;
  });
  return filtered.sort((a, b) => compareStudentDirectoryStudents(a, b, state.sort, state.direction, personal, language));
}

export function getStudentPersonalRecord(
  student: Pick<StudentDirectoryStudent, "studentVariant">,
  personal: StudentDirectoryPersonalState,
): StudentDirectoryPersonalRecord {
  const primaryUid = student.studentVariant?.primaryStudent.uid;
  if (personal.status !== "loaded" || !primaryUid) {
    return { status: "unknown", tier: null, level: null, bondLevel: null };
  }
  return personal.byPrimaryUid[primaryUid] ?? { status: "unrecruited", tier: null, level: null, bondLevel: null };
}

export function compareStudentDirectoryStudents(
  a: StudentDirectoryStudent,
  b: StudentDirectoryStudent,
  sort: StudentDirectorySort,
  direction: StudentDirectorySortDirection,
  personal: StudentDirectoryPersonalState,
  language: SiteLanguage,
): number {
  const primary = comparePrimarySortValues(a, b, sort, direction, personal, language);
  if (primary !== 0) return primary;
  return b.order - a.order || compareGameTexts(a.name ?? "", b.name ?? "", language) || a.uid.localeCompare(b.uid);
}

function comparePrimarySortValues(
  a: StudentDirectoryStudent,
  b: StudentDirectoryStudent,
  sort: StudentDirectorySort,
  direction: StudentDirectorySortDirection,
  personal: StudentDirectoryPersonalState,
  language: SiteLanguage,
): number {
  const sign = direction === "desc" ? -1 : 1;
  if (sort === "myTier" || sort === "myLevel" || sort === "myBond") {
    const left = getStudentPersonalRecord(a, personal);
    const right = getStudentPersonalRecord(b, personal);
    const leftGroup = personalSortGroup(left, sort);
    const rightGroup = personalSortGroup(right, sort);
    if (leftGroup !== rightGroup) return leftGroup - rightGroup;
    if (leftGroup !== 0) return 0;
    const leftValue = personalSortValue(left, sort) ?? 0;
    const rightValue = personalSortValue(right, sort) ?? 0;
    return sign * (leftValue - rightValue);
  }

  const left = publicSortValue(a, sort, language);
  const right = publicSortValue(b, sort, language);
  if (left === null || right === null) {
    return left === null ? (right === null ? 0 : 1) : -1;
  }
  if (typeof left === "number" && typeof right === "number") return sign * (left - right);
  return sign * String(left).localeCompare(String(right), language);
}

function personalSortGroup(record: StudentDirectoryPersonalRecord, sort: "myTier" | "myLevel" | "myBond"): number {
  if (record.status === "unknown") return 3;
  if (record.status === "unrecruited") return 2;
  return personalSortValue(record, sort) === null ? 1 : 0;
}

function personalSortValue(
  record: StudentDirectoryPersonalRecord,
  sort: "myTier" | "myLevel" | "myBond",
): number | null {
  if (sort === "myTier") return record.tier;
  if (sort === "myLevel") return record.level;
  return record.bondLevel;
}

function publicSortValue(
  student: StudentDirectoryStudent,
  sort: Exclude<StudentDirectorySort, "myTier" | "myLevel" | "myBond">,
  language: SiteLanguage,
): number | string | null {
  // 최신순 and 과거순 follow `order`, not `releaseAt`.
  if (sort === "release") return student.order;
  if (sort === "name") return gameTextValue(student.name)?.trim() || null;
  if (sort === "initialTier") return student.initialTier > 0 ? student.initialTier : null;
  if (sort === "street" || sort === "outdoor" || sort === "indoor") {
    const rank = student.catalog?.terrainAdaptations[sort];
    if (rank === undefined) return null;
    return rankOrder.get(rank) ?? null;
  }
  if (sort === "school") {
    return isKnownSchool(student.school) ? gameTerms[language].schoolShort[student.school] : null;
  }
  if (student.club === null) return studentDirectoryMessages[language].none;
  return student.club.uid && student.club.name ? gameTextValue(student.club.name) : null;
}

function dateTime(value: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

export function groupStudentDirectoryStudents(
  students: StudentDirectoryStudent[],
  groupBy: StudentDirectoryGroupBy,
  language: SiteLanguage,
): { key: string; label: string | null; students: StudentDirectoryStudent[] }[] {
  if (groupBy === "none") return students.length ? [{ key: "all", label: null, students }] : [];
  const groups = new Map<string, StudentDirectoryStudent[]>();
  for (const student of students) {
    const value = groupValue(student, groupBy);
    const key = value ?? "__unknown__";
    groups.set(key, [...(groups.get(key) ?? []), student]);
  }
  return [...groups.entries()]
    .map(([key, items]) => ({
      key,
      label: key === "__unknown__" ? studentDirectoryMessages[language].unknown : groupLabel(key, groupBy, language),
      students: items,
    }))
    .sort((a, b) => compareGroupKeys(a.key, b.key, groupBy));
}

function groupTerms(
  groupBy: Exclude<StudentDirectoryGroupBy, "none">,
  language: SiteLanguage,
): Partial<Record<string, string>> {
  const terms = gameTerms[language];
  if (groupBy === "school") return terms.schoolShort;
  if (groupBy === "attackType") return terms.attackType;
  if (groupBy === "defenseType") return terms.defenseTypeShort;
  if (groupBy === "role") return terms.role;
  return terms.position;
}

function groupValue(
  student: StudentDirectoryStudent,
  groupBy: Exclude<StudentDirectoryGroupBy, "none">,
): string | null {
  const value = student[groupBy];
  if (groupBy === "school") return isKnownSchool(value) ? value : null;
  // Every language names the same values.
  return groupTerms(groupBy, "ko")[value] ? value : null;
}

function groupLabel(
  key: string,
  groupBy: Exclude<StudentDirectoryGroupBy, "none">,
  language: SiteLanguage,
): string {
  return groupTerms(groupBy, language)[key] ?? studentDirectoryMessages[language].unknown;
}

function compareGroupKeys(a: string, b: string, groupBy: Exclude<StudentDirectoryGroupBy, "none">): number {
  if (a === "__unknown__") return b === "__unknown__" ? 0 : 1;
  if (b === "__unknown__") return -1;
  const order =
    groupBy === "school"
      ? schoolOrder
      : groupBy === "attackType"
        ? attackOrder
        : groupBy === "defenseType"
          ? defenseOrder
          : groupBy === "role"
            ? roleOrder
            : positionOrder;
  return (
    (order.get(a as never) ?? Number.MAX_SAFE_INTEGER) - (order.get(b as never) ?? Number.MAX_SAFE_INTEGER) ||
    a.localeCompare(b)
  );
}

export type StudentDirectoryLabel = {
  kind: "text" | "initialTier" | "personalTier" | "terrain" | "attackType" | "defenseType" | "class";
  value: string;
  narrowValue?: string;
  ariaLabel: string;
  /** Set when the value is not in the language of the page. */
  language?: GameTextLanguage;
  /** A `personalTier` above five stars, which is the star level of the exclusive weapon. */
  exclusiveWeapon?: boolean;
};

export function getStudentDirectoryLabel(
  student: StudentDirectoryStudent,
  displayBy: StudentDirectoryDisplayField,
  sort: StudentDirectorySort,
  personal: StudentDirectoryPersonalState,
  timeZone: string | null | undefined,
  language: SiteLanguage,
): StudentDirectoryLabel | null {
  const t = studentDirectoryMessages[language];
  const terms = gameTerms[language];
  const textLabel = (value: GameText | null) => toTextLabel(value, t.unknown);
  if (displayBy === "none") return null;
  if (displayBy === "sortValue") {
    if (sort === "name") return null;
    if (sort === "release") {
      const date = formatStudentReleaseDate(student.releaseAt, timeZone);
      if (!date) return textLabel(null);
      if (!student.released) {
        return { kind: "text", value: t.upcoming, narrowValue: t.upcoming, ariaLabel: t.upcomingRelease(date) };
      }
      return {
        kind: "text",
        value: date,
        narrowValue: formatStudentReleaseDate(student.releaseAt, timeZone, "YY/MM/DD") ?? date,
        ariaLabel: date,
      };
    }
    if (sort === "myTier" || sort === "myLevel" || sort === "myBond") {
      return getPersonalLabel(student, sort, personal, language);
    }
    if (sort === "initialTier") return initialTierLabel(student.initialTier, language);
    if (sort === "street" || sort === "outdoor" || sort === "indoor") return terrainLabel(student, sort, language);
    if (sort === "school") return textLabel(isKnownSchool(student.school) ? terms.schoolShort[student.school] : null);
    return textLabel(student.club === null ? t.none : (student.club?.name ?? null));
  }

  if (displayBy === "school")
    return textLabel(isKnownSchool(student.school) ? terms.schoolShort[student.school] : null);
  if (displayBy === "attackType") return attributeLabel(student.attackType, "attackType", language);
  if (displayBy === "defenseType") return attributeLabel(student.defenseType, "defenseType", language);
  if (displayBy === "role") return attributeLabel(student.role, "class", language);
  if (displayBy === "tacticRole") return textLabel(terms.tacticRole[student.tacticRole] ?? null);
  if (displayBy === "position") return textLabel(terms.position[student.position] ?? null);
  if (displayBy === "equipment1" || displayBy === "equipment2" || displayBy === "equipment3") {
    const index = Number(displayBy.slice(-1)) - 1;
    return textLabel(terms.equipmentType[student.equipments[index] ?? ""] ?? null);
  }
  if (displayBy === "initialTier") return initialTierLabel(student.initialTier, language);
  if (displayBy === "age" || displayBy === "schoolYear" || displayBy === "height") {
    return textLabel(student.catalog?.profile[displayBy] || null);
  }
  return terrainLabel(student, displayBy, language);
}

function getPersonalLabel(
  student: StudentDirectoryStudent,
  sort: "myTier" | "myLevel" | "myBond",
  personal: StudentDirectoryPersonalState,
  language: SiteLanguage,
): StudentDirectoryLabel {
  const t = studentDirectoryMessages[language];
  const textLabel = (value: string) => toTextLabel(value, t.unknown);
  const record = getStudentPersonalRecord(student, personal);
  if (record.status === "unknown") return textLabel(t.unknown);
  if (record.status === "unrecruited") return textLabel(t.recruitment.unrecruited);
  if (sort === "myTier") {
    if (record.tier === null) return textLabel(t.notEntered);
    const stage = record.tier - 5;
    return record.tier > 5
      ? { kind: "personalTier", value: String(stage), ariaLabel: t.exclusiveWeapon(stage), exclusiveWeapon: true }
      : { kind: "personalTier", value: String(record.tier), ariaLabel: t.myTier(record.tier) };
  }
  if (sort === "myLevel") return record.level === null ? textLabel(t.notEntered) : textLabel(`Lv.${record.level}`);
  return record.bondLevel === null ? textLabel(t.notEntered) : textLabel(String(record.bondLevel));
}

function initialTierLabel(tier: number, language: SiteLanguage): StudentDirectoryLabel {
  const t = studentDirectoryMessages[language];
  if (tier <= 0) return toTextLabel(null, t.unknown);
  return { kind: "initialTier", value: String(tier), ariaLabel: t.initialTier(tier) };
}

function terrainLabel(
  student: StudentDirectoryStudent,
  field: "street" | "outdoor" | "indoor",
  language: SiteLanguage,
): StudentDirectoryLabel {
  const t = studentDirectoryMessages[language];
  const area = gameTerms[language].terrain[field];
  const rank = student.catalog?.terrainAdaptations[field];
  if (rank === undefined) return { kind: "text", value: t.unknown, ariaLabel: t.terrainUnknown(area) };
  return { kind: "terrain", value: rank, ariaLabel: t.terrainRank(area, rank) };
}

function attributeLabel(
  value: string,
  kind: "attackType" | "defenseType" | "class",
  language: SiteLanguage,
): StudentDirectoryLabel {
  const terms = gameTerms[language];
  const label =
    kind === "attackType"
      ? terms.attackType[value as Attack]
      : kind === "defenseType"
        ? terms.defenseTypeShort[value as Defense]
        : terms.role[value as Role];
  return label ? { kind, value: label, ariaLabel: label } : toTextLabel(null, studentDirectoryMessages[language].unknown);
}

function toTextLabel(text: GameText | null, unknown: string): StudentDirectoryLabel {
  const label = gameTextValue(text) || unknown;
  const language = gameTextLang(text);
  return { kind: "text", value: label, ariaLabel: label, ...(language ? { language } : {}) };
}

export function formatStudentReleaseDate(
  releaseAt: string | null,
  timeZone?: string | null,
  format: "YYYY/MM/DD" | "YY/MM/DD" = "YYYY/MM/DD",
): string | null {
  if (dateTime(releaseAt) === null || releaseAt === null) return null;
  return formatInstant(releaseAt, { timeZone, format });
}

export function getStudentDirectorySortLabel(
  sort: StudentDirectorySort,
  direction: StudentDirectorySortDirection,
  language: SiteLanguage,
): string {
  const t = studentDirectoryMessages[language].direction;
  if (sort === "release") return direction === "desc" ? t.latest : t.oldest;
  if (sort === "name" || sort === "school" || sort === "club") {
    return direction === "desc" ? t.nameDescending : t.nameAscending;
  }
  return direction === "desc" ? t.highest : t.lowest;
}

export function getStudentDirectorySortTitle(sort: StudentDirectorySort, language: SiteLanguage): string {
  return studentDirectoryMessages[language].sort[sort];
}

export function defaultStudentDirectorySortDirection(sort: StudentDirectorySort): StudentDirectorySortDirection {
  return sort === "name" || sort === "school" || sort === "club" ? "asc" : "desc";
}

type StudentDirectoryAppliedFilter = {
  key: string;
  label: GameText;
  ariaLabel?: string;
  terrainRank?: (typeof STUDENT_DIRECTORY_TERRAIN_RANKS)[number];
  // A star tier chip, shown as a star icon and the number.
  tier?: number;
  remove: (state: StudentDirectoryFilterState) => StudentDirectoryFilterState;
};

export function getStudentDirectoryAppliedFilters(
  students: StudentDirectoryStudent[],
  state: StudentDirectoryFilterState,
  language: SiteLanguage,
): StudentDirectoryAppliedFilter[] {
  const t = studentDirectoryMessages[language];
  const terms = gameTerms[language];
  const options = getStudentDirectoryFilterOptions(students, language);
  const chips: StudentDirectoryAppliedFilter[] = [];
  const addValues = <T extends string>(
    key: string,
    selected: T[],
    labels: object,
    field: keyof StudentDirectoryFilterState,
  ) => {
    for (const value of selected) {
      const label = (labels as Record<string, string>)[value];
      if (!label) continue;
      chips.push({
        key: `${key}:${value}`,
        label,
        remove: (current) => ({ ...current, [field]: (current[field] as T[]).filter((item) => item !== value) }),
      });
    }
  };
  addValues("attack", state.attackTypes, terms.attackType, "attackTypes");
  addValues("defense", state.defenseTypes, terms.defenseTypeShort, "defenseTypes");
  addValues("class", state.classes, terms.role, "classes");
  addValues("role", state.roles, terms.tacticRole, "roles");
  addValues("position", state.positions, terms.position, "positions");
  addValues(
    "school",
    state.schools,
    Object.fromEntries(options.schools.map(({ value, label }) => [value, label])),
    "schools",
  );
  addValues("weapon", state.weaponTypes, weaponLabels, "weaponTypes");
  addValues("skill", state.skillEffects, t.skillEffect, "skillEffects");
  addValues("acquisition", state.acquisitionTypes, t.acquisition, "acquisitionTypes");
  for (const value of state.initialTiers) {
    chips.push({
      key: `tier:${value}`,
      label: t.tierChip(value),
      ariaLabel: t.initialTier(value),
      tier: value,
      remove: (current) => ({ ...current, initialTiers: current.initialTiers.filter((tier) => tier !== value) }),
    });
  }
  for (const value of state.recruitment) {
    chips.push({
      key: `recruitment:${value}`,
      label: t.recruitment[value],
      remove: (current) => ({ ...current, recruitment: current.recruitment.filter((item) => item !== value) }),
    });
  }
  for (const value of state.clubUids) {
    const club = options.clubGroups
      .flatMap(({ school, clubs }) => clubs.map((item) => ({ ...item, school })))
      .find((item) => item.uid === value);
    if (!club) continue;
    const sameNameAcrossSchools = options.clubGroups.some(
      ({ school, clubs }) => school !== club.school && clubs.some((item) => gameTextValue(item.label) === gameTextValue(club.label)),
    );
    const clubLanguage = gameTextLang(club.label);
    const label = `${sameNameAcrossSchools ? `${terms.schoolShort[club.school]} ` : ""}${gameTextValue(club.label)}`;
    chips.push({
      key: `club:${value}`,
      label: clubLanguage ? { value: label, language: clubLanguage } : label,
      remove: (current) => ({ ...current, clubUids: current.clubUids.filter((uid) => uid !== value) }),
    });
  }
  if (state.unaffiliatedClub)
    chips.push({ key: "club:none", label: t.none, remove: (current) => ({ ...current, unaffiliatedClub: false }) });
  if (state.baseCostume)
    chips.push({
      key: "costume:base",
      label: t.baseCostume.label,
      ariaLabel: t.baseCostume.accessibleLabel,
      remove: (current) => ({ ...current, baseCostume: false }),
    });
  for (const value of state.costumes) {
    const costume = options.costumes.find((option) => gameTextValue(option) === value);
    if (costume === undefined) continue;
    chips.push({
      key: `costume:${value}`,
      label: costume,
      remove: (current) => ({ ...current, costumes: current.costumes.filter((item) => item !== value) }),
    });
  }
  for (const field of ["street", "outdoor", "indoor"] as const) {
    const title = terms.terrain[field];
    for (const rank of state.terrain[field]) {
      if (!isStudentDirectoryTerrainRank(rank)) continue;
      chips.push({
        key: `terrain:${field}:${rank}`,
        label: title,
        ariaLabel: t.terrainRank(title, rank),
        terrainRank: rank,
        remove: (current) => ({
          ...current,
          terrain: { ...current.terrain, [field]: current.terrain[field].filter((value) => value !== rank) },
        }),
      });
    }
  }
  for (const cover of state.cover) {
    chips.push({
      key: `cover:${cover}`,
      label: cover ? t.cover.usable : t.cover.unusable,
      remove: (current) => ({ ...current, cover: current.cover.filter((value) => value !== cover) }),
    });
  }
  for (const [slotIndex, selected] of state.equipmentSlots.entries()) {
    for (const value of selected) {
      const label = terms.equipmentType[value] ?? t.unknown;
      chips.push({
        key: `equipment:${slotIndex}:${value}`,
        label: t.equipmentChip(slotIndex + 1, label),
        remove: (current) => ({
          ...current,
          equipmentSlots: current.equipmentSlots.map((slot, index) =>
            index === slotIndex ? slot.filter((item) => item !== value) : slot,
          ) as StudentDirectoryFilterState["equipmentSlots"],
        }),
      });
    }
  }
  return chips;
}

function isKnownSchool(value: string): value is (typeof STUDENT_DIRECTORY_SCHOOLS)[number] {
  return schoolOrder.has(value as (typeof STUDENT_DIRECTORY_SCHOOLS)[number]) && Boolean(gameTerms.ko.schoolShort[value]);
}

function isStudentDirectoryTerrainRank(value: string): value is (typeof STUDENT_DIRECTORY_TERRAIN_RANKS)[number] {
  return STUDENT_DIRECTORY_TERRAIN_RANKS.some((rank) => rank === value);
}

function isKnownWeaponType(value: string | null): value is (typeof STUDENT_DIRECTORY_WEAPON_TYPES)[number] {
  return value !== null && (STUDENT_DIRECTORY_WEAPON_TYPES as readonly string[]).includes(value);
}

function schoolIndex(value: string): number {
  return schoolOrder.get(value as (typeof STUDENT_DIRECTORY_SCHOOLS)[number]) ?? Number.MAX_SAFE_INTEGER;
}
