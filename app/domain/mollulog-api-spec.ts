import type { SiteLanguage } from "~/lib/site-language";
import { EX_SKILL_MAX_LEVEL } from "~/domain/student-skill-configuration";
import { getAccumulatedRelationshipExpForLevel } from "~/domain/relationship-level";
import {
  ABILITY_RELEASE_MAX_LEVEL,
  EQUIPMENT_LEVEL_MAX_LEVEL,
  WEAPON_LEVEL_MAX_LEVEL,
} from "~/domain/student-growth-state";

export const API_DOC_NAME = "MolluLog API";
export const API_DOC_VERSION = "1";
export const API_DOC_PATHS = {
  discovery: "/",
  llms: "/llms.txt",
  llmsFull: "/llms-full.txt",
  openApi: "/v1/openapi.json",
} as const;

export const API_STUDENT_PAGE_SIZE = 50;
export const API_STUDENT_PAGE_SIZE_MIN = 1;
export const API_STUDENT_PAGE_SIZE_MAX = 100;
export const API_STUDENT_QUERY_MIN_LENGTH = 1;
export const API_STUDENT_QUERY_MAX_LENGTH = 200;
/** The most UIDs one game data lookup (`?uids=`) takes. */
export const API_GAME_DATA_UIDS_MAX = API_STUDENT_PAGE_SIZE_MAX;
/** How long a client may reuse a game data response before it asks again with `If-None-Match`. */
export const API_GAME_DATA_MAX_AGE_SECONDS = 300;
export const API_MAX_REQUEST_BYTES = 1024 * 1024;
export const API_MAX_REQUEST_SIZE_TEXT = `${API_MAX_REQUEST_BYTES / (1024 * 1024)}MiB`;
export const API_MAX_BOND_EXP = getAccumulatedRelationshipExpForLevel(100);
// Reads and writes are counted per account in separate buckets over the same one-minute window. Cloudflare's rate
// limiter, which counts reads, takes only a 10- or 60-second period.
export const API_RATE_WINDOW_SECONDS = 60;
export const API_RATE_WINDOW_MS = API_RATE_WINDOW_SECONDS * 1000;
export const API_READ_LIMIT_PER_MINUTE = 60;
export const API_WRITE_LIMIT_PER_MINUTE = 60;
export const API_KEY_LIFETIME_MONTHS = 12;
export const OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS = 12;
export const OAUTH_AUTHORIZATION_CODE_LIFETIME_SECONDS = 5 * 60;

/** The same day `months` calendar months later, or that month's last day when it is shorter, in UTC. */
export function addCalendarMonths(value: Date, months: number): Date {
  const target = new Date(value);
  const day = target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

export const API_SCOPE_REGISTRY = {
  profile: {
    resource: "profile",
    operation: "read",
    developerLabel: "프로필",
    userLabel: "프로필 보기",
    description: "닉네임 · 프로필 학생",
  },
  "account:read": {
    resource: "account",
    operation: "read",
    developerLabel: "몰루로그 계정 데이터 읽기",
    userLabel: "몰루로그 계정 데이터 보기",
    description: "모집 학생, 보유 재화·가구",
  },
  "account:write": {
    resource: "account",
    operation: "write",
    developerLabel: "몰루로그 계정 데이터 쓰기",
    userLabel: "몰루로그 계정 데이터 보기·변경",
    description: "모집 등록·해제, 성장도, 인연 랭크, 보유 재화·가구",
  },
  "goals:read": {
    resource: "goals",
    operation: "read",
    developerLabel: "육성 목표 읽기",
    userLabel: "육성 목표 보기",
    description: "학생 성장 목표, 인연 랭크 목표, 선물 계획",
  },
  "goals:write": {
    resource: "goals",
    operation: "write",
    developerLabel: "육성 목표 쓰기",
    userLabel: "육성 목표 보기·변경",
    description: "학생 성장 목표, 인연 랭크 목표, 선물 계획",
  },
  "students:read": {
    resource: "students",
    operation: "read",
    developerLabel: "학생 읽기",
    userLabel: "모집 학생 보기",
    description: "모집 여부, 성장도, 인연 랭크",
  },
  "students:write": {
    resource: "students",
    operation: "write",
    developerLabel: "학생 쓰기",
    userLabel: "모집 학생 보기·변경",
    description: "모집 등록·해제, 성장도, 인연 랭크",
  },
} as const;

export type ApiScope = keyof typeof API_SCOPE_REGISTRY;
export const API_SCOPES = Object.keys(API_SCOPE_REGISTRY) as ApiScope[];

// The permission names of the screens that exist in English: a user's connected apps and data change history. The API
// documents and the consent page are Korean.
const ENGLISH_SCOPE_LABELS: Record<ApiScope, { developerLabel: string; userLabel: string }> = {
  profile: { developerLabel: "Profile", userLabel: "View profile" },
  "account:read": { developerLabel: "Read MolluLog account data", userLabel: "View MolluLog account data" },
  "account:write": {
    developerLabel: "Write MolluLog account data",
    userLabel: "View and change MolluLog account data",
  },
  "goals:read": { developerLabel: "Read growth goals", userLabel: "View growth goals" },
  "goals:write": { developerLabel: "Write growth goals", userLabel: "View and change growth goals" },
  "students:read": { developerLabel: "Read students", userLabel: "View recruited students" },
  "students:write": { developerLabel: "Write students", userLabel: "View and change recruited students" },
};

const ENGLISH_READ_WRITE_DEVELOPER_LABELS: Partial<Record<ApiScope, string>> = {
  "account:write": "Read and write MolluLog account data",
  "goals:write": "Read and write growth goals",
  "students:write": "Read and write students",
};

/**
 * The data a key or an app can be given, one row per kind in the permission tables, with the scope that reads it and,
 * when the API can change it, the scope that writes it. A write scope includes its read scope. A legacy row stays so
 * that keys issued with it keep working and keep showing what they hold; new keys and apps cannot choose it.
 */
export const API_SCOPE_RESOURCES = [
  {
    resource: "profile",
    label: "프로필",
    description: "닉네임 · 프로필 학생",
    read: "profile",
    write: null,
    readWriteDeveloperLabel: null,
    legacy: false,
  },
  {
    resource: "account",
    label: "몰루로그 계정 데이터",
    description: "모집 학생, 보유 재화·가구",
    read: "account:read",
    write: "account:write",
    readWriteDeveloperLabel: "몰루로그 계정 데이터 읽기/쓰기",
    legacy: false,
  },
  {
    resource: "goals",
    label: "육성 목표",
    description: "학생 성장 목표, 인연 랭크 목표, 선물 계획",
    read: "goals:read",
    write: "goals:write",
    readWriteDeveloperLabel: "육성 목표 읽기/쓰기",
    legacy: false,
  },
  {
    resource: "students",
    label: "학생",
    description: "모집 여부, 성장도, 인연 랭크",
    read: "students:read",
    write: "students:write",
    readWriteDeveloperLabel: "학생 읽기/쓰기",
    legacy: true,
  },
] as const satisfies readonly {
  resource: string;
  label: string;
  description: string;
  read: ApiScope;
  write: ApiScope | null;
  readWriteDeveloperLabel: string | null;
  legacy: boolean;
}[];

export type ApiScopeResource = (typeof API_SCOPE_RESOURCES)[number];

/** The rows a new key or app can choose from. */
export const API_SELECTABLE_SCOPE_RESOURCES = API_SCOPE_RESOURCES.filter((resource) => !resource.legacy);

/** The scopes a new key or app can ask for. Legacy scopes are recognized on existing keys but not granted anew. */
export const API_SELECTABLE_SCOPES: readonly ApiScope[] = API_SELECTABLE_SCOPE_RESOURCES.flatMap((resource) =>
  resource.write ? [resource.read, resource.write] : [resource.read],
);

export function normalizeApiScopes(scopes: readonly ApiScope[]): ApiScope[] {
  const normalized = new Set<ApiScope>(scopes);
  for (const resource of API_SCOPE_RESOURCES) {
    if (resource.write && normalized.has(resource.write)) normalized.add(resource.read);
  }
  return API_SCOPES.filter((scope) => normalized.has(scope));
}

/** The scopes to list one per line: a read scope whose write scope is also there goes without saying. */
export function withoutImpliedReadScopes(scopes: readonly ApiScope[]): ApiScope[] {
  const present = new Set(scopes);
  const implied = new Set<ApiScope>(
    API_SCOPE_RESOURCES.flatMap((resource) => (resource.write && present.has(resource.write) ? [resource.read] : [])),
  );
  return scopes.filter((scope) => !implied.has(scope));
}

/** Whether the granted scopes hold every scope asked for, as when an app asks again for what it was given. */
export function apiScopesInclude(scopes: readonly ApiScope[], requiredScopes: readonly ApiScope[]): boolean {
  const granted = new Set(normalizeApiScopes(scopes));
  return requiredScopes.every((scope) => granted.has(scope));
}

/** Whether the granted scopes open a route: a route lists the scopes any one of which opens it, none for any key. */
export function apiScopesAllowRoute(scopes: readonly ApiScope[], routeScopes: readonly ApiScope[]): boolean {
  if (routeScopes.length === 0) return true;
  const granted = new Set(normalizeApiScopes(scopes));
  return routeScopes.some((scope) => granted.has(scope));
}

function isLegacyScope(scope: ApiScope): boolean {
  return !API_SELECTABLE_SCOPES.includes(scope);
}

/** The scopes the documents show for a route; legacy scopes still open it but are not offered. */
export function documentedRouteScopes(routeScopes: readonly ApiScope[]): ApiScope[] {
  return routeScopes.filter((scope) => !isLegacyScope(scope));
}

export function getDeveloperScopeLabels(scopes: readonly ApiScope[], language: SiteLanguage = "ko"): string[] {
  const normalized = normalizeApiScopes(scopes);
  return API_SCOPE_RESOURCES.flatMap((resource) => {
    if (resource.write && resource.readWriteDeveloperLabel && normalized.includes(resource.write)) {
      return [
        language === "ko"
          ? resource.readWriteDeveloperLabel
          : (ENGLISH_READ_WRITE_DEVELOPER_LABELS[resource.write] ??
            ENGLISH_SCOPE_LABELS[resource.write].developerLabel),
      ];
    }
    if (!normalized.includes(resource.read)) return [];
    return [
      language === "ko"
        ? API_SCOPE_REGISTRY[resource.read].developerLabel
        : ENGLISH_SCOPE_LABELS[resource.read].developerLabel,
    ];
  });
}

/** The permissions a route needs, for the documents: routes that need none take any valid key or token. */
export function formatApiRequiredScopes(routeScopes: readonly ApiScope[]): string {
  const scopes = documentedRouteScopes(routeScopes);
  return scopes.length === 0
    ? "없음 · 인증만"
    : scopes.map((scope) => API_SCOPE_REGISTRY[scope].developerLabel).join(" 또는 ");
}

export function getDeveloperScopeSummary(scopes: readonly ApiScope[], language: SiteLanguage = "ko"): string {
  return getDeveloperScopeLabels(scopes, language).join(" · ");
}

export function getUserScopeSummary(scopes: readonly ApiScope[], language: SiteLanguage = "ko"): string {
  const normalized = normalizeApiScopes(scopes);
  const labels = language === "ko" ? API_SCOPE_REGISTRY : ENGLISH_SCOPE_LABELS;
  return API_SCOPE_RESOURCES.flatMap((resource) => {
    if (resource.write && normalized.includes(resource.write)) return [labels[resource.write].userLabel];
    return normalized.includes(resource.read) ? [labels[resource.read].userLabel] : [];
  }).join(" · ");
}

export const API_EX_SKILL_MAX_LEVEL_NOTE = "학생별 EX 스킬 상한 적용 · 상한이 6인 학생만 6 입력 가능";

export const API_STUDENT_STATE_FIELD_SPECS = {
  tier: { meaning: "학생 성급", min: 1, max: 5, nullable: false, requiredForRegistration: true },
  weaponTier: { meaning: "고유무기 성급", min: 0, max: 4, nullable: false, requiredForRegistration: true },
  level: { meaning: "학생 Lv", min: 1, max: 90, nullable: true, requiredForRegistration: false },
  skillEx: { meaning: "EX 스킬", min: 1, max: EX_SKILL_MAX_LEVEL, nullable: true, requiredForRegistration: false },
  skillNormal: { meaning: "기본 스킬", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  skillEnhanced: { meaning: "강화 스킬", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  skillSub: { meaning: "서브 스킬", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  equip1: { meaning: "장비 1 티어", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  equip2: { meaning: "장비 2 티어", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  equip3: { meaning: "장비 3 티어", min: 1, max: 10, nullable: true, requiredForRegistration: false },
  equip1Level: {
    meaning: "장비 1 레벨",
    min: 1,
    max: EQUIPMENT_LEVEL_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  equip2Level: {
    meaning: "장비 2 레벨",
    min: 1,
    max: EQUIPMENT_LEVEL_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  equip3Level: {
    meaning: "장비 3 레벨",
    min: 1,
    max: EQUIPMENT_LEVEL_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  equipSpecial: { meaning: "애용품", min: 1, max: 2, nullable: true, requiredForRegistration: false },
  weaponLevel: {
    meaning: "고유무기 Lv",
    min: 0,
    max: WEAPON_LEVEL_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  abilityHp: {
    meaning: "능력 해방 (HP)",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  abilityAtk: {
    meaning: "능력 해방 (공격력)",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  abilityHeal: {
    meaning: "능력 해방 (치유력)",
    min: 0,
    max: ABILITY_RELEASE_MAX_LEVEL,
    nullable: true,
    requiredForRegistration: false,
  },
  bond: { meaning: "인연 랭크", min: 1, max: 100, nullable: true, requiredForRegistration: false },
  bondExp: {
    meaning: "인연 누적 경험치",
    min: 0,
    max: API_MAX_BOND_EXP,
    nullable: true,
    requiredForRegistration: false,
  },
} as const;

export type ApiStudentStateField = keyof typeof API_STUDENT_STATE_FIELD_SPECS;
export type ApiPublicErrorCode = keyof typeof API_PUBLIC_ERRORS;

/**
 * The errors the API's own logic returns. They use only 400, 401, 403, 404, 429 and 500, and the code tells them
 * apart; HTTP's own responses (201, 204, 304) are not errors and are not listed here.
 */
export const API_PUBLIC_ERRORS = {
  invalid_request: {
    status: 400,
    title: "잘못된 요청",
    description: "요청 형식 또는 값 오류, 또는 경로가 지원하지 않는 HTTP 메서드 · 문제가 된 필드는 fields에 포함",
  },
  unauthorized: {
    status: 401,
    title: "인증 실패",
    description: "API 키 또는 액세스 토큰 누락, 잘못된 값, 만료 또는 삭제",
  },
  forbidden: {
    status: 403,
    title: "권한 없음",
    description: "토큰에 필요한 권한 없음 또는 비활성 계정",
  },
  not_found: {
    status: 404,
    title: "찾을 수 없음",
    description: "존재하지 않는 API 경로 또는 학생 UID",
  },
  student_not_recruited: {
    status: 404,
    title: "등록하지 않은 학생",
    description: "POST /me/students로 먼저 등록 필요",
  },
  student_already_recruited: {
    status: 400,
    title: "이미 등록한 학생",
    description: "값 변경은 PATCH /me/students/:studentUid로 요청",
  },
  rate_limited: {
    status: 429,
    title: "요청 한도 초과",
    description: "Retry-After 헤더의 초만큼 대기 후 재요청",
  },
  internal_error: {
    status: 500,
    title: "서버 오류",
    description: "처리 여부 불명 · GET으로 현재 상태 확인 후 필요하면 재요청",
  },
  unavailable: {
    status: 500,
    title: "잠시 사용할 수 없음",
    description: "요청 미처리 · 잠시 후 재요청",
  },
} as const satisfies Record<string, { status: number; title: string; description: string }>;

export const API_PUBLIC_ERROR_CODES = Object.keys(API_PUBLIC_ERRORS) as ApiPublicErrorCode[];

export type ApiRouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type ApiRouteParameter = {
  name: string;
  location: "query" | "path";
  required: boolean;
  description: string;
  type: "string" | "integer";
  /** The values a string parameter takes. */
  values?: readonly string[];
  min?: number;
  max?: number;
  default?: number;
  example: string | number;
};

export type ApiRouteSpec = {
  id: string;
  method: ApiRouteMethod;
  path: string;
  displayPath: string;
  /** Any one of these opens the route; none means any valid key or token. */
  requiredScopes: readonly ApiScope[];
  summary: string;
  parameters: readonly ApiRouteParameter[];
  requestExample: {
    path: string;
    headers: readonly { name: string; value: string }[];
    body?: unknown;
  };
  responseExample: { status: number; body: unknown };
  errors: readonly ApiPublicErrorCode[];
  requestSchema?:
    | "StudentRegistration"
    | "StudentPatch"
    | "OwnedItemUpdate"
    | "OwnedEquipmentUpdate"
    | "OwnedFurnitureUpdate"
    | "StudentGoalPatch"
    | "GiftPlanReplacement";
  responseSchema:
    | "MeResponse"
    | "StudentListResponse"
    | "ItemListResponse"
    | "EquipmentListResponse"
    | "FurnitureListResponse"
    | "RecruitedStudentListResponse"
    | "RecruitedStudentResponse"
    | "StudentDeleteResponse"
    | "OwnedItemListResponse"
    | "OwnedEquipmentListResponse"
    | "OwnedFurnitureListResponse"
    | "StudentGoalListResponse"
    | "StudentGoal"
    | "GiftPlanListResponse"
    | "StudentGiftPlanResponse";
};

const readErrors = [
  "invalid_request",
  "unauthorized",
  "forbidden",
  "rate_limited",
  "internal_error",
  "unavailable",
] as const;
const writeErrors = [
  "invalid_request",
  "unauthorized",
  "forbidden",
  "rate_limited",
  "internal_error",
  "unavailable",
] as const;
const pageSizeParameter = {
  name: "limit",
  location: "query",
  required: false,
  description: `기본 ${API_STUDENT_PAGE_SIZE} · 최대 ${API_STUDENT_PAGE_SIZE_MAX}`,
  type: "integer",
  min: API_STUDENT_PAGE_SIZE_MIN,
  max: API_STUDENT_PAGE_SIZE_MAX,
  default: API_STUDENT_PAGE_SIZE,
  example: API_STUDENT_PAGE_SIZE,
} as const satisfies ApiRouteParameter;
const cursorParameter = {
  name: "cursor",
  location: "query",
  required: false,
  description: "이전 응답에서 받은 nextCursor",
  type: "string",
  example: "<CURSOR>",
} as const satisfies ApiRouteParameter;
function uidsParameter(resourceLabel: string, example: string) {
  return {
    name: "uids",
    location: "query",
    required: false,
    description: `쉼표로 구분한 ${resourceLabel} UID (최대 ${API_GAME_DATA_UIDS_MAX}개) · \`limit\`·\`cursor\`와 함께 보낼 수 없음`,
    type: "string",
    example,
  } as const satisfies ApiRouteParameter;
}
const studentExample = {
  studentUid: "10000",
  name: "아루",
  released: true,
  school: "gehenna",
  clubName: "흥신소 68",
  initialTier: 3,
  attackType: "explosive",
  defenseType: "light",
  role: "striker",
  position: "back",
  tacticRole: "attacker",
  weaponType: "SR",
  terrain: { urban: "S", outdoor: "B", indoor: "D" },
  equipmentSlots: ["hat", "hairpin", "watch"],
  hasGear: true,
};
const stateExample = {
  tier: 5,
  weaponTier: 0,
  level: 90,
  skillEx: 5,
  skillNormal: 10,
  skillEnhanced: 10,
  skillSub: 10,
  equip1: 10,
  equip2: 10,
  equip3: 10,
  equip1Level: 70,
  equip2Level: 70,
  equip3Level: 70,
  equipSpecial: 2,
  weaponLevel: 0,
  abilityHp: 0,
  abilityAtk: 0,
  abilityHeal: 0,
  bond: 20,
  bondExp: getAccumulatedRelationshipExpForLevel(20),
};

const goalStateExample = {
  tier: 5,
  weaponTier: 2,
  level: 90,
  skillEx: 5,
  skillNormal: 10,
  skillEnhanced: 10,
  skillSub: 10,
  equip1: 10,
  equip2: 10,
  equip3: 10,
  equipSpecial: 2,
  weaponLevel: 40,
  abilityHp: null,
  abilityAtk: null,
  abilityHeal: null,
};
const readHeaders = [{ name: "Accept", value: "application/json" }] as const;

export const API_ROUTES = [
  {
    id: "findStudents",
    method: "GET",
    path: "/students",
    displayPath: "/students",
    requiredScopes: [],
    summary: "학생 목록·찾기",
    parameters: [
      {
        name: "query",
        location: "query",
        required: false,
        description: `학생 UID 또는 이름 검색어 (${API_STUDENT_QUERY_MIN_LENGTH}–${API_STUDENT_QUERY_MAX_LENGTH}자) · 보내지 않으면 전체 목록`,
        type: "string",
        min: API_STUDENT_QUERY_MIN_LENGTH,
        max: API_STUDENT_QUERY_MAX_LENGTH,
        example: "아루",
      },
      pageSizeParameter,
      cursorParameter,
    ],
    requestExample: {
      path: "/students?query=아루",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: { students: [studentExample], nextCursor: null },
    },
    errors: [...readErrors],
    responseSchema: "StudentListResponse",
  },
  {
    id: "listItems",
    method: "GET",
    path: "/items",
    displayPath: "/items",
    requiredScopes: [],
    summary: "아이템 목록·조회",
    parameters: [uidsParameter("아이템", "YE9WyVC7,2lt6DNVD"), pageSizeParameter, cursorParameter],
    requestExample: {
      path: "/items?uids=YE9WyVC7,2lt6DNVD",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: {
        items: [
          { uid: "YE9WyVC7", name: "초급 활동 보고서", rarity: "N", category: "activity_report" },
          { uid: "2lt6DNVD", name: "아루의 엘레프", rarity: "N", category: "eleph" },
        ],
        unknownUids: [],
        nextCursor: null,
      },
    },
    errors: [...readErrors],
    responseSchema: "ItemListResponse",
  },
  {
    id: "listEquipment",
    method: "GET",
    path: "/equipment",
    displayPath: "/equipment",
    requiredScopes: [],
    summary: "장비 목록·조회",
    parameters: [uidsParameter("장비", "yokS17ze,CB6hkJY0"), pageSizeParameter, cursorParameter],
    requestExample: {
      path: "/equipment?uids=yokS17ze,CB6hkJY0",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: {
        equipment: [
          { uid: "yokS17ze", name: "녹슨 스프링", rarity: "N", category: "spring" },
          { uid: "CB6hkJY0", name: "무지 캡모자", rarity: "N", category: "hat" },
        ],
        unknownUids: [],
        nextCursor: null,
      },
    },
    errors: [...readErrors],
    responseSchema: "EquipmentListResponse",
  },
  {
    id: "listFurniture",
    method: "GET",
    path: "/furniture",
    displayPath: "/furniture",
    requiredScopes: [],
    summary: "가구 목록·조회",
    parameters: [uidsParameter("가구", "9zgxKUNj"), pageSizeParameter, cursorParameter],
    requestExample: {
      path: "/furniture?uids=9zgxKUNj",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: {
        furniture: [
          {
            uid: "9zgxKUNj",
            name: "원목 대형 테이블",
            rarity: "N",
            category: "furniture",
            subCategory: "table",
            themeName: null,
            interactionStudentUids: ["20012"],
          },
        ],
        unknownUids: [],
        nextCursor: null,
      },
    },
    errors: [...readErrors],
    responseSchema: "FurnitureListResponse",
  },
  {
    id: "getMe",
    method: "GET",
    path: "/me",
    displayPath: "/me",
    requiredScopes: ["profile"],
    summary: "내 프로필",
    parameters: [],
    requestExample: {
      path: "/me",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: { userId: "<USER_ID>", username: "sensei", profileStudent: { studentUid: "10000", name: "아루" } },
    },
    errors: [...readErrors],
    responseSchema: "MeResponse",
  },
  {
    id: "listRecruitedStudents",
    method: "GET",
    path: "/me/students",
    displayPath: "/me/students",
    requiredScopes: ["account:read", "students:read"],
    summary: "모집 학생 목록",
    parameters: [pageSizeParameter, cursorParameter],
    requestExample: {
      path: `/me/students?limit=${API_STUDENT_PAGE_SIZE}&cursor=<CURSOR>`,
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: {
      status: 200,
      body: { students: [{ studentUid: "10000", ...stateExample }], nextCursor: null },
    },
    errors: [...readErrors],
    responseSchema: "RecruitedStudentListResponse",
  },
  {
    id: "getRecruitedStudent",
    method: "GET",
    path: "/me/students/:studentUid",
    displayPath: "/me/students/:studentUid",
    requiredScopes: ["account:read", "students:read"],
    summary: "모집 학생 조회",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: {
      path: "/me/students/10000",
      headers: [{ name: "Accept", value: "application/json" }],
    },
    responseExample: { status: 200, body: { studentUid: "10000", ...stateExample } },
    errors: [...readErrors.slice(0, 3), "not_found", "student_not_recruited", ...readErrors.slice(3)],
    responseSchema: "RecruitedStudentResponse",
  },
  {
    id: "registerRecruitedStudent",
    method: "POST",
    path: "/me/students",
    displayPath: "/me/students",
    requiredScopes: ["account:write", "students:write"],
    summary: "모집 학생 등록",
    parameters: [],
    requestExample: {
      path: "/me/students",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: { studentUid: "10000", tier: 5, weaponTier: 0, level: 90 },
    },
    // A new record: the fields the request leaves out are null (`registerApiRecruitedStudent`).
    responseExample: {
      status: 201,
      body: {
        studentUid: "10000",
        ...Object.fromEntries(Object.keys(stateExample).map((field) => [field, null])),
        tier: 5,
        weaponTier: 0,
        level: 90,
      },
    },
    errors: [...writeErrors.slice(0, 3), "not_found", "student_already_recruited", ...writeErrors.slice(3)],
    requestSchema: "StudentRegistration",
    responseSchema: "RecruitedStudentResponse",
  },
  {
    id: "patchRecruitedStudent",
    method: "PATCH",
    path: "/me/students/:studentUid",
    displayPath: "/me/students/:studentUid",
    requiredScopes: ["account:write", "students:write"],
    summary: "모집 학생 수정",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: {
      path: "/me/students/10000",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: { level: 90, bond: 20 },
    },
    responseExample: { status: 200, body: { studentUid: "10000", ...stateExample } },
    errors: [...writeErrors.slice(0, 3), "not_found", "student_not_recruited", ...writeErrors.slice(3)],
    requestSchema: "StudentPatch",
    responseSchema: "RecruitedStudentResponse",
  },
  {
    id: "deleteRecruitedStudent",
    method: "DELETE",
    path: "/me/students/:studentUid",
    displayPath: "/me/students/:studentUid",
    requiredScopes: ["account:write", "students:write"],
    summary: "모집 학생 삭제",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: { path: "/me/students/10000", headers: [] },
    responseExample: { status: 200, body: { studentUid: "10000", deleted: true } },
    errors: [...writeErrors.slice(0, 3), "not_found", "student_not_recruited", ...writeErrors.slice(3)],
    responseSchema: "StudentDeleteResponse",
  },
  {
    id: "listMyItems",
    method: "GET",
    path: "/me/items",
    displayPath: "/me/items",
    requiredScopes: ["account:read"],
    summary: "보유 아이템 목록",
    parameters: [],
    requestExample: { path: "/me/items", headers: readHeaders },
    responseExample: { status: 200, body: { items: [{ uid: "YE9WyVC7", quantity: 320 }] } },
    errors: [...readErrors],
    responseSchema: "OwnedItemListResponse",
  },
  {
    id: "updateMyItems",
    method: "PATCH",
    path: "/me/items",
    displayPath: "/me/items",
    requiredScopes: ["account:write"],
    summary: "보유 아이템 수정",
    parameters: [],
    requestExample: {
      path: "/me/items",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: {
        items: [
          { uid: "YE9WyVC7", quantity: 400 },
          { uid: "2lt6DNVD", quantity: 0 },
        ],
      },
    },
    responseExample: { status: 200, body: { items: [{ uid: "YE9WyVC7", quantity: 400 }] } },
    errors: [...writeErrors],
    requestSchema: "OwnedItemUpdate",
    responseSchema: "OwnedItemListResponse",
  },
  {
    id: "listMyEquipment",
    method: "GET",
    path: "/me/equipment",
    displayPath: "/me/equipment",
    requiredScopes: ["account:read"],
    summary: "보유 장비 목록",
    parameters: [],
    requestExample: { path: "/me/equipment", headers: readHeaders },
    responseExample: { status: 200, body: { equipment: [{ uid: "yokS17ze", quantity: 45 }] } },
    errors: [...readErrors],
    responseSchema: "OwnedEquipmentListResponse",
  },
  {
    id: "updateMyEquipment",
    method: "PATCH",
    path: "/me/equipment",
    displayPath: "/me/equipment",
    requiredScopes: ["account:write"],
    summary: "보유 장비 수정",
    parameters: [],
    requestExample: {
      path: "/me/equipment",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: {
        equipment: [
          { uid: "yokS17ze", quantity: 50 },
          { uid: "CB6hkJY0", quantity: 0 },
        ],
      },
    },
    responseExample: { status: 200, body: { equipment: [{ uid: "yokS17ze", quantity: 50 }] } },
    errors: [...writeErrors],
    requestSchema: "OwnedEquipmentUpdate",
    responseSchema: "OwnedEquipmentListResponse",
  },
  {
    id: "listMyFurniture",
    method: "GET",
    path: "/me/furniture",
    displayPath: "/me/furniture",
    requiredScopes: ["account:read"],
    summary: "보유 가구 목록",
    parameters: [],
    requestExample: { path: "/me/furniture", headers: readHeaders },
    responseExample: { status: 200, body: { furniture: [{ uid: "9zgxKUNj", quantity: 2 }] } },
    errors: [...readErrors],
    responseSchema: "OwnedFurnitureListResponse",
  },
  {
    id: "updateMyFurniture",
    method: "PATCH",
    path: "/me/furniture",
    displayPath: "/me/furniture",
    requiredScopes: ["account:write"],
    summary: "보유 가구 수정",
    parameters: [],
    requestExample: {
      path: "/me/furniture",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: { furniture: [{ uid: "9zgxKUNj", quantity: 3 }] },
    },
    responseExample: { status: 200, body: { furniture: [{ uid: "9zgxKUNj", quantity: 3 }] } },
    errors: [...writeErrors],
    requestSchema: "OwnedFurnitureUpdate",
    responseSchema: "OwnedFurnitureListResponse",
  },
  {
    id: "listStudentGoals",
    method: "GET",
    path: "/goals/students",
    displayPath: "/goals/students",
    requiredScopes: ["goals:read"],
    summary: "학생 육성 목표 목록",
    parameters: [pageSizeParameter, cursorParameter],
    requestExample: { path: "/goals/students", headers: readHeaders },
    responseExample: {
      status: 200,
      body: { goals: [{ studentUid: "10000", ...goalStateExample, bond: 50 }], nextCursor: null },
    },
    errors: [...readErrors],
    responseSchema: "StudentGoalListResponse",
  },
  {
    id: "updateStudentGoal",
    method: "PATCH",
    path: "/goals/students/:studentUid",
    displayPath: "/goals/students/:studentUid",
    requiredScopes: ["goals:write"],
    summary: "학생 육성 목표 수정",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: {
      path: "/goals/students/10000",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: { level: 90, skillEx: 5, abilityHp: null, bond: 50 },
    },
    responseExample: { status: 200, body: { studentUid: "10000", ...goalStateExample, bond: 50 } },
    errors: [...writeErrors.slice(0, 3), "not_found", ...writeErrors.slice(3)],
    requestSchema: "StudentGoalPatch",
    responseSchema: "StudentGoal",
  },
  {
    id: "deleteStudentGoal",
    method: "DELETE",
    path: "/goals/students/:studentUid",
    displayPath: "/goals/students/:studentUid",
    requiredScopes: ["goals:write"],
    summary: "학생 육성 목표 삭제",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: { path: "/goals/students/10000", headers: [] },
    responseExample: { status: 200, body: { studentUid: "10000", deleted: true } },
    errors: [...writeErrors.slice(0, 3), "not_found", ...writeErrors.slice(3)],
    responseSchema: "StudentDeleteResponse",
  },
  {
    id: "listGiftPlans",
    method: "GET",
    path: "/goals/gifts",
    displayPath: "/goals/gifts",
    requiredScopes: ["goals:read"],
    summary: "선물 계획 목록",
    parameters: [pageSizeParameter, cursorParameter],
    requestExample: { path: "/goals/gifts", headers: readHeaders },
    responseExample: {
      status: 200,
      body: { gifts: [{ studentUid: "10000", itemUid: "5wf4b4Sj", quantity: 12 }], nextCursor: null },
    },
    errors: [...readErrors],
    responseSchema: "GiftPlanListResponse",
  },
  {
    id: "replaceGiftPlan",
    method: "PUT",
    path: "/goals/gifts/:studentUid",
    displayPath: "/goals/gifts/:studentUid",
    requiredScopes: ["goals:write"],
    summary: "학생 선물 계획 교체",
    parameters: [
      {
        name: "studentUid",
        location: "path",
        required: true,
        description: "학생 찾기로 조회한 학생 UID",
        type: "string",
        example: "10000",
      },
    ],
    requestExample: {
      path: "/goals/gifts/10000",
      headers: [{ name: "Content-Type", value: "application/json" }],
      body: { gifts: [{ itemUid: "5wf4b4Sj", quantity: 12 }] },
    },
    responseExample: { status: 200, body: { studentUid: "10000", gifts: [{ itemUid: "5wf4b4Sj", quantity: 12 }] } },
    errors: [...writeErrors.slice(0, 3), "not_found", ...writeErrors.slice(3)],
    requestSchema: "GiftPlanReplacement",
    responseSchema: "StudentGiftPlanResponse",
  },
] as const satisfies readonly ApiRouteSpec[];

export const API_ROUTE_GROUPS = [
  { id: "gameData", title: "게임 데이터", routeIds: ["findStudents", "listItems", "listEquipment", "listFurniture"] },
  {
    id: "account",
    title: "몰루로그 계정 데이터",
    routeIds: [
      "getMe",
      "listRecruitedStudents",
      "getRecruitedStudent",
      "registerRecruitedStudent",
      "patchRecruitedStudent",
      "deleteRecruitedStudent",
      "listMyItems",
      "updateMyItems",
      "listMyEquipment",
      "updateMyEquipment",
      "listMyFurniture",
      "updateMyFurniture",
    ],
  },
  {
    id: "goals",
    title: "육성 목표",
    routeIds: ["listStudentGoals", "updateStudentGoal", "deleteStudentGoal", "listGiftPlans", "replaceGiftPlan"],
  },
] as const satisfies readonly { id: string; title: string; routeIds: readonly (typeof API_ROUTES)[number]["id"][] }[];

export function routePathToOpenApiPath(path: string): string {
  return path.replace(/:([A-Za-z][A-Za-z0-9_]*)/g, "{$1}");
}

/** The developer docs anchor of an API error code. */
export function createApiErrorDocsUrl(host: string, code: keyof typeof API_PUBLIC_ERRORS): string {
  return `${host.replace(/\/+$/, "")}/developers/docs#error-${code}`;
}

/** The JSON body of an API error response. */
export function createApiErrorBody(
  host: string,
  code: keyof typeof API_PUBLIC_ERRORS,
  message: string,
  fields?: readonly { field: string; message: string }[],
) {
  return {
    error: {
      code,
      message,
      ...(fields ? { fields } : {}),
      docs: createApiErrorDocsUrl(host, code),
    },
  };
}

export function resolveApiDocumentUrls(apiHost: string | undefined, requestUrl: string) {
  const origin = apiHost ? `https://${apiHost}` : new URL(requestUrl).origin;
  return {
    origin,
    baseUrl: `${origin}/v1`,
    llmsUrl: `${origin}${API_DOC_PATHS.llms}`,
    llmsFullUrl: `${origin}${API_DOC_PATHS.llmsFull}`,
    openApiUrl: `${origin}${API_DOC_PATHS.openApi}`,
  };
}

export function formatApiCurlCommand(baseUrl: string, route: ApiRouteSpec): string {
  const argumentsList = [
    `--request ${route.method}`,
    `--url '${baseUrl}${route.requestExample.path}'`,
    "--header 'Authorization: Bearer <API 키 또는 액세스 토큰>'",
    ...route.requestExample.headers.map(({ name, value }) => `--header '${name}: ${value}'`),
    ...(route.requestExample.body === undefined ? [] : [`--data '${JSON.stringify(route.requestExample.body)}'`]),
  ];
  const lines = argumentsList.map((argument, index) => {
    const line = (index === 0 ? "curl " : "  ") + argument;
    return index < argumentsList.length - 1 ? `${line} \\` : line;
  });
  return lines.join("\n");
}

export function formatApiErrorExampleJson(body: {
  error: {
    code: string;
    message: string;
    fields?: readonly { field: string; message: string }[];
    docs: string;
  };
}): string {
  const { error } = body;
  const fieldsLine = error.fields
    ? `    "fields": [${error.fields
        .map(({ field, message }) => `{ "field": ${JSON.stringify(field)}, "message": ${JSON.stringify(message)} }`)
        .join(", ")}],`
    : undefined;
  return [
    "{",
    '  "error": {',
    `    "code": ${JSON.stringify(error.code)},`,
    `    "message": ${JSON.stringify(error.message)},`,
    ...(fieldsLine ? [fieldsLine] : []),
    `    "docs": ${JSON.stringify(error.docs)}`,
    "  }",
    "}",
  ].join("\n");
}

export function matchApiRoutePath(pathTemplate: string, pathname: string): Record<string, string> | null {
  const names: string[] = [];
  const pattern = pathTemplate
    .split("/")
    .map((segment) => {
      if (segment.startsWith(":")) {
        names.push(segment.slice(1));
        return "([^/]+)";
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  const match = new RegExp(`^${pattern}$`).exec(pathname);
  if (!match) return null;
  return Object.fromEntries(names.map((name, index) => [name, match[index + 1]]));
}

export function findApiRoute(method: string, pathname: string) {
  for (const route of API_ROUTES) {
    if (route.method !== method) continue;
    const params = matchApiRoutePath(route.path, pathname);
    if (params) return { route, params };
  }
  return null;
}

export function isKnownApiRoutePath(pathname: string): boolean {
  return API_ROUTES.some((route) => matchApiRoutePath(route.path, pathname) !== null);
}
