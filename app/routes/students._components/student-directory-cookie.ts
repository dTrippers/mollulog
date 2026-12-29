import {
  STUDENT_DIRECTORY_ACQUISITION_TYPES,
  STUDENT_DIRECTORY_ATTACK_TYPES,
  STUDENT_DIRECTORY_CLASSES,
  STUDENT_DIRECTORY_DEFENSE_TYPES,
  STUDENT_DIRECTORY_DISPLAY_OPTIONS,
  STUDENT_DIRECTORY_GROUP_OPTIONS,
  STUDENT_DIRECTORY_INITIAL_TIERS,
  STUDENT_DIRECTORY_POSITIONS,
  STUDENT_DIRECTORY_ROLES,
  STUDENT_DIRECTORY_SKILL_EFFECTS,
  STUDENT_DIRECTORY_SORTS,
  STUDENT_DIRECTORY_TERRAIN_RANKS,
  defaultStudentDirectoryFilterState,
  getStudentDirectoryFilterOptions,
  type StudentDirectoryFilterState,
} from "~/domain/student-directory";
import { gameTextValue } from "~/lib/game-text";
import { SITE_LANGUAGES, type SiteLanguage } from "~/lib/site-language";
import type { StudentDirectoryStudent } from "~/models/student-directory";

export const MAX_STUDENT_DIRECTORY_COOKIE_SIZE = 2048;
export const STUDENT_DIRECTORY_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

/**
 * Where the cookie keeps the chosen outfits of each language. An outfit is known by its name, which differs between the
 * languages, so each language reads and writes its own choice and carries the other one along.
 */
const COSTUME_KEYS = { ko: "costumes", en: "costumesEn", ja: "costumesJa" } as const satisfies Record<SiteLanguage, string>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function filterValues<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  const allowSet = new Set<string>(allowed);
  return [...new Set(value.filter((item): item is T => typeof item === "string" && allowSet.has(item)))];
}

function filterNumbers(value: unknown, allowed: readonly number[]): number[] {
  if (!Array.isArray(value)) return [];
  const allowSet = new Set(allowed);
  return [...new Set(value.filter((item): item is number => typeof item === "number" && allowSet.has(item)))];
}

function filterBooleans(value: unknown): boolean[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is boolean => typeof item === "boolean"))];
}

function isLegacyStudentDirectoryFilterState(value: Record<string, unknown>): boolean {
  if (Object.hasOwn(value, "classes")) return false;
  if (Object.hasOwn(value, "tacticRoles")) return true;
  return (
    value.sort === "recent" ||
    value.sort === "old" ||
    value.sort === "tier" ||
    (Array.isArray(value.roles) && value.roles.some((role) => role === "striker" || role === "special"))
  );
}

function migrateLegacyStudentDirectoryFilterState(value: Record<string, unknown>): Record<string, unknown> {
  if (!isLegacyStudentDirectoryFilterState(value)) return value;

  const sort =
    value.sort === "old"
      ? { sort: "release", direction: "asc" }
      : value.sort === "name"
        ? { sort: "name", direction: "asc" }
        : value.sort === "tier"
          ? { sort: "initialTier", direction: "desc" }
          : { sort: "release", direction: "desc" };

  return {
    ...value,
    classes: value.roles,
    roles: value.tacticRoles,
    ...sort,
  };
}

export function normalizeStudentDirectoryFilterState(
  value: unknown,
  students: StudentDirectoryStudent[],
): StudentDirectoryFilterState {
  if (!isRecord(value)) return { ...defaultStudentDirectoryFilterState };
  const migratedValue = migrateLegacyStudentDirectoryFilterState(value);
  // Only the values are read, which are the same in every language.
  const options = getStudentDirectoryFilterOptions(students, "ko");
  const terrain = isRecord(migratedValue.terrain) ? migratedValue.terrain : {};
  const equipmentSlots = Array.isArray(migratedValue.equipmentSlots) ? migratedValue.equipmentSlots : [];
  return {
    ...defaultStudentDirectoryFilterState,
    attackTypes: filterValues(migratedValue.attackTypes, STUDENT_DIRECTORY_ATTACK_TYPES),
    defenseTypes: filterValues(migratedValue.defenseTypes, STUDENT_DIRECTORY_DEFENSE_TYPES),
    classes: filterValues(migratedValue.classes, STUDENT_DIRECTORY_CLASSES),
    roles: filterValues(migratedValue.roles, STUDENT_DIRECTORY_ROLES),
    recruitment: filterValues(migratedValue.recruitment, ["recruited", "unrecruited"] as const),
    schools: filterValues(migratedValue.schools, options.schools.map(({ value: school }) => school)),
    clubUids: filterValues(migratedValue.clubUids, options.clubUids),
    unaffiliatedClub: migratedValue.unaffiliatedClub === true,
    costumes: filterValues(migratedValue.costumes, options.costumes.map((costume) => gameTextValue(costume))),
    baseCostume: migratedValue.baseCostume === true,
    positions: filterValues(migratedValue.positions, STUDENT_DIRECTORY_POSITIONS),
    terrain: {
      street: filterValues(terrain.street, STUDENT_DIRECTORY_TERRAIN_RANKS),
      outdoor: filterValues(terrain.outdoor, STUDENT_DIRECTORY_TERRAIN_RANKS),
      indoor: filterValues(terrain.indoor, STUDENT_DIRECTORY_TERRAIN_RANKS),
    },
    weaponTypes: filterValues(migratedValue.weaponTypes, options.weaponTypes.map(({ value: weaponType }) => weaponType)),
    cover: filterBooleans(migratedValue.cover),
    skillEffects: filterValues(migratedValue.skillEffects, STUDENT_DIRECTORY_SKILL_EFFECTS),
    acquisitionTypes: filterValues(migratedValue.acquisitionTypes, STUDENT_DIRECTORY_ACQUISITION_TYPES),
    initialTiers: filterNumbers(migratedValue.initialTiers, STUDENT_DIRECTORY_INITIAL_TIERS),
    equipmentSlots: [0, 1, 2].map((slot) =>
      filterValues(equipmentSlots[slot], options.equipmentSlots[slot].map(({ value: equipment }) => equipment)),
    ) as StudentDirectoryFilterState["equipmentSlots"],
    sort: STUDENT_DIRECTORY_SORTS.includes(migratedValue.sort as (typeof STUDENT_DIRECTORY_SORTS)[number])
      ? (migratedValue.sort as StudentDirectoryFilterState["sort"])
      : defaultStudentDirectoryFilterState.sort,
    direction: migratedValue.direction === "asc" || migratedValue.direction === "desc" ? migratedValue.direction : "desc",
    displayBy: STUDENT_DIRECTORY_DISPLAY_OPTIONS.includes(migratedValue.displayBy as (typeof STUDENT_DIRECTORY_DISPLAY_OPTIONS)[number])
      ? (migratedValue.displayBy as StudentDirectoryFilterState["displayBy"])
      : "none",
    groupBy: STUDENT_DIRECTORY_GROUP_OPTIONS.includes(migratedValue.groupBy as (typeof STUDENT_DIRECTORY_GROUP_OPTIONS)[number])
      ? (migratedValue.groupBy as StudentDirectoryFilterState["groupBy"])
      : "none",
    search: "",
  };
}

function readCookieValue(cookieHeader: string | null, cookieName: string): unknown {
  const encoded = cookieHeader
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  if (!encoded || encoded.length > MAX_STUDENT_DIRECTORY_COOKIE_SIZE) return null;
  try {
    return JSON.parse(decodeURIComponent(encoded));
  } catch {
    return null;
  }
}

export function readStudentDirectoryFilterStateFromCookie(
  cookieHeader: string | null,
  cookieName: string,
  students: StudentDirectoryStudent[],
  language: SiteLanguage,
): StudentDirectoryFilterState {
  const stored = readCookieValue(cookieHeader, cookieName);
  if (!isRecord(stored)) return { ...defaultStudentDirectoryFilterState };
  return normalizeStudentDirectoryFilterState({ ...stored, costumes: stored[COSTUME_KEYS[language]] }, students);
}

/** The outfits chosen in the other languages, as the cookie has them. Only their own directory can check the names. */
function readOtherCostumes(cookieHeader: string, cookieName: string, language: SiteLanguage): Record<string, string[]> {
  const stored = readCookieValue(cookieHeader, cookieName);
  if (!isRecord(stored)) return {};
  return Object.fromEntries(
    SITE_LANGUAGES.filter((other) => other !== language).flatMap((other) => {
      const costumes = stored[COSTUME_KEYS[other]];
      const names = Array.isArray(costumes) ? costumes.filter((name): name is string => typeof name === "string") : [];
      return names.length > 0 ? [[COSTUME_KEYS[other], names]] : [];
    }),
  );
}

export function serializeStudentDirectoryFilterStateCookie(
  state: StudentDirectoryFilterState,
  students: StudentDirectoryStudent[],
  language: SiteLanguage = "ko",
  otherCostumes: Record<string, string[]> = {},
): string | null {
  try {
    const { search: _search, costumes, ...persisted } = normalizeStudentDirectoryFilterState(state, students);
    const serialized = encodeURIComponent(
      JSON.stringify({ ...persisted, [COSTUME_KEYS[language]]: costumes, ...otherCostumes }),
    );
    return serialized.length <= MAX_STUDENT_DIRECTORY_COOKIE_SIZE ? serialized : null;
  } catch {
    return null;
  }
}

export function writeStudentDirectoryFilterStateCookie(
  cookieName: string,
  state: StudentDirectoryFilterState,
  students: StudentDirectoryStudent[],
  language: SiteLanguage,
): void {
  if (typeof document === "undefined") return;
  // Read at the time of writing, so a choice made in a tab of the other language since this page loaded is kept too.
  const otherCostumes = readOtherCostumes(document.cookie, cookieName, language);
  const serialized = serializeStudentDirectoryFilterStateCookie(state, students, language, otherCostumes);
  if (!serialized) return;
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie = `${cookieName}=${serialized}; Path=/; Max-Age=${STUDENT_DIRECTORY_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    // Keep the directory usable when browser cookies are unavailable.
  }
}
