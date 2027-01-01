import {
  addCalendarMonths,
  API_KEY_LIFETIME_MONTHS,
  API_MAX_REQUEST_SIZE_TEXT,
  API_PUBLIC_ERRORS,
  API_READ_LIMIT_PER_MINUTE,
  API_ROUTE_GROUPS,
  API_ROUTES,
  API_SELECTABLE_SCOPES,
  API_SCOPE_REGISTRY,
  API_STUDENT_PAGE_SIZE,
  API_STUDENT_PAGE_SIZE_MAX,
  API_STUDENT_STATE_FIELD_SPECS,
  API_EX_SKILL_MAX_LEVEL_NOTE,
  API_WRITE_LIMIT_PER_MINUTE,
  type ApiPublicErrorCode,
  type ApiRouteSpec,
  type ApiScope,
  type ApiStudentStateField,
  documentedRouteScopes,
  normalizeApiScopes,
  OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS,
} from "~/domain/mollulog-api-spec";
import { getApiSchemaDescription } from "~/domain/mollulog-api-schemas";
import { getWeaponLevelMaxByTier } from "~/domain/student-growth-state";

export type ApiRouteId = (typeof API_ROUTES)[number]["id"];
export type ApiRouteGroupId = (typeof API_ROUTE_GROUPS)[number]["id"];

export const API_GUIDE_COPY = {
  pageTitle: "API 문서",
  groups: {
    guide: "API 연동 가이드",
    oauth: "OAuth 연동",
    api: "API 목록",
    common: "공통 사항",
  },
  sections: {
    agent: "코딩 에이전트로 연동하기",
    connection: "연결과 인증",
    scopes: "권한",
    oauth: "몰루로그 계정으로 로그인",
    fields: "학생 상태 필드",
    gameValues: "게임 데이터 값",
    values: "값",
    errors: "오류",
    limits: "제한과 규칙",
    paging: "페이지네이션",
  },
  toc: "목차",
  agentPromptLabel: "프롬프트 예시",
  agentPromptTemplate:
    "{llmsUrl} 를 읽고, 블루 아카이브 데이터 관리 서비스인 몰루로그 API에 대해 파악해주세요. 개발중인 도구와 어떻게 연동할 수 있을지 검토 후 제안해주세요.",
  documentLinks: [
    { key: "llmsFull", label: "전체 안내", copyLabel: "llms-full.txt 주소 복사" },
    { key: "llms", label: "목차", copyLabel: "llms.txt 주소 복사" },
    { key: "openApi", label: "OpenAPI", copyLabel: "OpenAPI 주소 복사" },
  ],
  connection: {
    baseUrl: "Base URL",
    authorization: "인증",
    authorizationValue: "Authorization: Bearer <API 키 또는 액세스 토큰>",
    baseUrlCopyLabel: "Base URL 복사",
    authorizationCopyLabel: "인증 헤더 복사",
  },
  scopeTable: { columns: ["권한 id", "이름", "쓰는 경로 그룹"] },
  endpoint: {
    requiredScopes: "필요 권한",
    noScopes: "없음",
    scopeJoiner: "또는",
    notes: "안내",
    parameters: "파라미터",
    requestExample: "요청 예시",
    response: "응답",
    responseFields: "응답 필드",
    expand: "펼치기",
    collapse: "접기",
    linkCopy: (method: string, path: string) => `${method} ${path} 링크 복사`,
    responseExampleContext: (method: string, path: string) => `${method} ${path} 응답 예시`,
    requestExampleContext: (method: string, path: string) => `${method} ${path} 요청 예시`,
  },
  parameterTable: {
    columns: ["이름", "위치", "타입", "필수", "설명"],
    locations: { path: "경로", query: "쿼리", body: "본문" },
    required: "필수",
    optional: "선택",
  },
  fieldTable: {
    columns: ["필드", "타입", "설명"],
    range: "범위",
    values: (count: number) => `값 ${count}개`,
    children: (count: number) => `하위 필드 ${count}개`,
  },
  /** Columns of the student state field table in llms-full.txt. */
  llmsFieldTable: {
    columns: ["필드", "의미", "범위", "null로 비우기"],
    nullAllowed: "가능",
    nullForbidden: "불가",
  },
  fieldGroups: [
    { fields: ["tier"], meaning: "학생 성급", detail: "등록 시 필수" },
    {
      fields: ["weaponTier"],
      meaning: "고유무기 성급",
      detail: `${API_STUDENT_STATE_FIELD_SPECS.weaponTier.min}은 고유무기 없음 · 등록 시 필수`,
    },
    { fields: ["level"], meaning: "학생 Lv" },
    { fields: ["skillEx"], meaning: "EX 스킬", detail: API_EX_SKILL_MAX_LEVEL_NOTE },
    { fields: ["skillNormal", "skillEnhanced", "skillSub"], meaning: "기본 · 강화 · 서브 스킬" },
    { fields: ["equip1", "equip2", "equip3"], meaning: "장비 1 · 2 · 3 티어" },
    { fields: ["equip1Level", "equip2Level", "equip3Level"], meaning: "장비 1 · 2 · 3 레벨" },
    { fields: ["equipSpecial"], meaning: "애용품" },
    { fields: ["weaponLevel"], meaning: "고유무기 Lv", detail: "최댓값은 고유무기 성급에 따라 다름" },
    {
      fields: ["abilityHp", "abilityAtk", "abilityHeal"],
      meaning: "능력 해방 (HP · 공격력 · 치유력)",
      detail: `${API_STUDENT_STATE_FIELD_SPECS.abilityHp.min + 1} 이상은 고유무기가 있는 경우에만 허용`,
    },
    { fields: ["bond"], meaning: "인연 랭크" },
    { fields: ["bondExp"], meaning: "인연 누적 경험치", detail: "인연 랭크와 맞지 않으면 null로 저장" },
  ] as const,
  pageFieldRules: ["결과 상태가 규칙에 맞지 않으면 요청 전체를 거부합니다."],
  gameValueTable: { columns: ["종류", "값"] },
  errorTable: {
    columns: ["상태", "코드 · 의미"],
  },
  pageLimits: [
    { label: "읽기 한도", value: `계정당 분당 ${API_READ_LIMIT_PER_MINUTE}회` },
    { label: "쓰기 한도", value: `계정당 분당 ${API_WRITE_LIMIT_PER_MINUTE}회` },
    { label: "키 유효 기간", value: `발급 후 ${formatMonths(API_KEY_LIFETIME_MONTHS)}` },
  ],
  /** What a route does beyond its summary, one sentence per line. Errors are in the common error table. */
  routeGuides: {
    getMe: [],
    findStudents: [],
    listItems: [],
    listEquipment: [],
    listFurniture: [],
    listRecruitedStudents: [],
    getRecruitedStudent: [],
    registerRecruitedStudent: ["studentUid, tier, weaponTier는 필수입니다."],
    patchRecruitedStudent: ["보낸 필드만 변경됩니다."],
    deleteRecruitedStudent: [
      "모집 등록, 현재 성장도, 인연·경험치를 삭제합니다.",
      "육성 목표, 선물 계획, 플래너는 유지됩니다.",
    ],
    listMyItems: ["`/items`에 없는 UID가 있을 수 있으며, `/items?uids=`로 조회하면 `unknownUids`에 들어갑니다."],
    updateMyItems: [
      "보낸 아이템만 변경되며, quantity가 0이면 해당 아이템을 삭제합니다.",
      "하나라도 유효하지 않으면 아무것도 변경하지 않습니다.",
    ],
    listMyEquipment: [
      "`/equipment`에 없는 UID가 있을 수 있으며, `/equipment?uids=`로 조회하면 `unknownUids`에 들어갑니다.",
    ],
    updateMyEquipment: [
      "보낸 장비만 변경되며, quantity가 0이면 해당 장비를 삭제합니다.",
      "하나라도 유효하지 않으면 아무것도 변경하지 않습니다.",
    ],
    listMyFurniture: [],
    updateMyFurniture: ["보낸 가구만 변경됩니다.", "하나라도 유효하지 않으면 아무것도 변경하지 않습니다."],
    listStudentGoals: [],
    updateStudentGoal: [
      "보낸 필드만 변경되며, null을 보내면 해당 목표를 삭제합니다.",
      "`bond`만 보내면 성장 플래너에는 추가하지 않습니다.",
    ],
    deleteStudentGoal: ["성장 목표와 목표 인연 랭크를 삭제합니다.", "현재 성장도, 인연 랭크, 선물 계획은 유지됩니다."],
    listGiftPlans: [],
    replaceGiftPlan: ["해당 학생의 선물 계획을 보낸 목록으로 교체합니다.", "빈 목록이면 모두 삭제합니다."],
  } as const satisfies Record<ApiRouteId, readonly string[]>,
  errorExampleLabel: "오류 응답 예시",
  errorExample: {
    code: "invalid_request",
    message: "요청 내용을 확인해주세요.",
    fields: [
      {
        field: "level",
        message: `${API_STUDENT_STATE_FIELD_SPECS.level.min}부터 ${API_STUDENT_STATE_FIELD_SPECS.level.max} 사이여야 해요.`,
      },
    ],
  },
} as const;

const SCOPE_NORMALIZATION_RULE = "쓰기 권한을 선택하면 같은 항목의 읽기 권한도 함께 부여됩니다.";
const REQUEST_SIZE_RULE = `요청 본문은 ${API_MAX_REQUEST_SIZE_TEXT}까지 보낼 수 있습니다.`;
const RETRY_AFTER_RULE = "429 응답이면 Retry-After 초만큼 기다린 뒤 다시 보냅니다.";

export const API_GUIDE_FULL = {
  overview: "몰루로그 계정으로 로그인하고, 게임 데이터를 읽고, 몰루로그 계정 데이터와 육성 목표를 읽고 쓰는 API입니다.",
  authentication: [
    "요청마다 `Authorization: Bearer <API 키 또는 액세스 토큰>` 헤더를 보냅니다.",
    "API 키는 코드에 넣지 말고 `MOLLULOG_API_KEY` 환경 변수로 관리합니다.",
    SCOPE_NORMALIZATION_RULE,
  ],
  workflow: [
    "학생 찾기로 학생 UID를 확인합니다.",
    "모집 학생 조회가 `student_not_recruited`이면 POST로 등록합니다.",
    "이미 모집한 학생이면 PATCH로 바꿀 필드만 보냅니다.",
  ],
  fieldRules: [
    `고유무기 성급 ${API_STUDENT_STATE_FIELD_SPECS.weaponTier.min + 1} 이상은 학생 성급 ${API_STUDENT_STATE_FIELD_SPECS.tier.max}에서만 입력할 수 있습니다.`,
    `고유무기 Lv 상한은 고유무기 성급에 따라 다릅니다. ${weaponLevelTierRule()}`,
    `능력 해방 ${API_STUDENT_STATE_FIELD_SPECS.abilityHp.min + 1} 이상은 고유무기가 있을 때만 입력할 수 있습니다.`,
    "인연 경험치가 인연 랭크와 맞지 않으면 경험치는 null로 저장됩니다.",
    "등록할 때 보내지 않은 필드는 이미 저장된 값이 있으면 그 값을, 없으면 null을 저장하고, PATCH에서 보내지 않은 필드는 그대로 유지됩니다.",
    "결과가 규칙에 맞지 않으면 요청 전체를 거부합니다.",
  ],
  cursorAndLimit: [
    `목록 조회의 \`limit\` 기본값은 ${API_STUDENT_PAGE_SIZE}, 최댓값은 ${API_STUDENT_PAGE_SIZE_MAX}입니다.`,
    "다음 페이지는 응답의 `nextCursor` 값을 `cursor`로 보내 조회합니다. `nextCursor`가 null이면 마지막 페이지입니다.",
  ],
  gameData: [
    "학생 목록의 `released`는 한국 서버 출시 여부입니다.",
    "아이템·장비·가구 UID는 몰루로그가 발급하는 값이며 종류마다 다릅니다. 받은 값을 그대로 사용합니다.",
    "`uids`로 조회했지만 찾지 못한 UID는 `unknownUids`에 담깁니다.",
    "응답의 `ETag`를 `If-None-Match`로 보내면, 바뀌지 않았을 때 304를 받습니다.",
  ],
  errorFields: ["`code`로 오류 종류를 구분합니다. 입력 오류이면 `fields`에 문제가 된 필드와 이유가 담깁니다."],
  limits: [
    `읽기는 계정당 분당 ${API_READ_LIMIT_PER_MINUTE}회, 쓰기는 계정당 분당 ${API_WRITE_LIMIT_PER_MINUTE}회까지입니다. 읽기와 쓰기는 따로 계산합니다.`,
    REQUEST_SIZE_RULE,
    `API 키는 발급 후 ${formatMonths(API_KEY_LIFETIME_MONTHS)} 동안 사용할 수 있습니다.`,
  ],
  retry: [
    "쓰기 요청은 멱등하지 않습니다. 결과를 알 수 없으면 GET으로 현재 상태를 확인한 뒤 다시 보냅니다.",
    RETRY_AFTER_RULE,
  ],
  /** The heading of the limits and retry rules in llms-full.txt and the OpenAPI description. */
  limitsHeading: "한도와 재시도",
  /** OpenAPI: the request body limit on each write and the Retry-After header of a 429. */
  requestSizeRule: REQUEST_SIZE_RULE,
  retryAfterRule: RETRY_AFTER_RULE,
  retryAfterHeader: "다시 보내기 전에 기다릴 시간(초)",
  errorHandling: Object.fromEntries(
    Object.entries(API_PUBLIC_ERRORS).map(([code, error]) => [code, `${error.title} · ${error.description}`]),
  ),
} as const;

/** The OAuth guide: the applications screen shows it, and llms-full.txt repeats the same sentences. */
export const API_OAUTH_GUIDE = {
  flow: "Authorization Code flow를 사용합니다. 브라우저에서 인증 URL을 열고, Redirect URI로 전달된 `code`를 토큰 URL에서 액세스 토큰으로 교환합니다.",
  authorizeUrlLabel: "인증 URL",
  tokenUrlLabel: "토큰 URL",
  authorizeUrlCopyContext: "인증 URL",
  tokenUrlCopyContext: "토큰 URL",
  authorizationExampleLabel: "인증 요청 예시",
  tokenRequestExampleLabel: "토큰 요청 예시",
  tokenResponseExampleLabel: "토큰 응답",
  tokenResponseCopyContext: "토큰 응답 예시",
  rulesLabel: "규칙",
  rules: [
    "Redirect URI는 등록한 주소와 정확히 일치해야 합니다.",
    "`state`를 보내면 Redirect URI에 같은 값을 그대로 전달합니다.",
    "`scope`를 보내는 경우 애플리케이션에 등록한 권한과 같아야 합니다.",
    "PKCE는 선택 사항이며 `S256`만 지원합니다.",
    SCOPE_NORMALIZATION_RULE,
    `액세스 토큰의 유효 기간은 발급 후 ${formatMonths(OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS)}입니다. 갱신 토큰은 발급하지 않으므로 만료 후에는 인증 절차를 다시 진행해야 합니다.`,
  ],
  /** llms-full.txt only: the request parameters the screen shows as examples. */
  authorizationRequest:
    "인증 요청에는 `response_type=code`, `client_id=mllg_oc_<CLIENT_ID>`, 등록한 `redirect_uri`를 보냅니다.",
  tokenRequest:
    "토큰 요청은 `application/x-www-form-urlencoded`로 `grant_type=authorization_code`, `code`, `redirect_uri`를 보내고 Client ID·Client Secret으로 인증합니다. 응답에는 `access_token`, `token_type=Bearer`, `expires_in`(초), `scope`가 포함됩니다.",
} as const;

/** The scopes the OAuth examples ask for: a write scope, which grants its read scope as well. */
const OAUTH_EXAMPLE_SCOPES: readonly ApiScope[] = ["profile", "account:write"];

export function createOAuthAuthorizationExample(authorizeUrl: string): string {
  return `${authorizeUrl}?response_type=code
&client_id=mllg_oc_<CLIENT_ID>
&redirect_uri=https%3A%2F%2Fexample.com%2Fcallback
&scope=${encodeURIComponent(OAUTH_EXAMPLE_SCOPES.join(" "))}
&state=<STATE>`;
}

export function createOAuthTokenRequestExample(tokenUrl: string): string {
  return `curl -X POST ${tokenUrl} \\
  -H 'Content-Type: application/x-www-form-urlencoded' \\
  -d 'grant_type=authorization_code' \\
  -d 'code=<CODE>' \\
  -d 'redirect_uri=https://example.com/callback' \\
  -d 'client_id=mllg_oc_<CLIENT_ID>' \\
  -d 'client_secret=<CLIENT_SECRET>'`;
}

/** The seconds an access token issued at `issuedAt` lasts: calendar months, so 365 or 366 days for a year. */
export function getOAuthAccessTokenLifetimeSeconds(issuedAt: Date): number {
  const expiresAt = addCalendarMonths(issuedAt, OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS);
  return Math.floor((expiresAt.getTime() - issuedAt.getTime()) / 1000);
}

export function createOAuthTokenResponseExample(expiresIn: number): string {
  return JSON.stringify(
    {
      access_token: "<ACCESS_TOKEN>",
      token_type: "Bearer",
      expires_in: expiresIn,
      scope: normalizeApiScopes(OAUTH_EXAMPLE_SCOPES).join(" "),
    },
    null,
    2,
  );
}

export function getApiEndpointGuide(routeId: ApiRouteId): readonly string[] {
  return API_GUIDE_COPY.routeGuides[routeId];
}

/** The in-page anchor of a route: `GET /me/students/:studentUid` is `get-me-students-studentuid`. */
export function getApiRouteAnchor(route: Pick<ApiRouteSpec, "method" | "path">): string {
  return `${route.method}${route.path}`
    .toLowerCase()
    .replace(/:/g, "")
    .replace(/\//g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export const API_ROUTE_GROUP_ANCHORS = {
  gameData: "game-data",
  account: "account-data",
  goals: "goals",
} as const satisfies Record<ApiRouteGroupId, string>;

/** The in-page anchors of the docs sections, for the table of contents. */
export const API_DOCS_ANCHORS = {
  guide: "guide",
  agent: "agent",
  connection: "connection",
  authorization: "oauth",
  api: "api",
  common: "common",
  errors: "errors",
  limits: "limits",
  paging: "paging",
} as const;

export function getApiRouteGroupRoutes(groupId: ApiRouteGroupId) {
  const group = API_ROUTE_GROUPS.find((candidate) => candidate.id === groupId);
  if (!group) throw new Error(`Unknown route group ${groupId}.`);
  return API_ROUTES.filter((route) => group.routeIds.some((id) => id === route.id));
}

/** The routes that page with `limit` and `cursor`. */
export const API_PAGED_ROUTES = API_ROUTES.filter((route) =>
  (route.parameters as ApiRouteSpec["parameters"]).some((parameter) => parameter.name === "cursor"),
);

/** The scopes a new key or app can choose, with the route groups whose routes they open. */
export function getApiScopeRows(): { scope: ApiScope; label: string; groupIds: ApiRouteGroupId[] }[] {
  return API_SELECTABLE_SCOPES.map((scope) => ({
    scope,
    label: API_SCOPE_REGISTRY[scope].developerLabel,
    groupIds: API_ROUTE_GROUPS.filter((group) =>
      getApiRouteGroupRoutes(group.id).some((route) => documentedRouteScopes(route.requiredScopes).includes(scope)),
    ).map((group) => group.id),
  }));
}

const STUDENT_PATH_PARAMETER = ":studentUid";

/**
 * When the errors that only some routes return happen, and on which routes. The routes come from each route's
 * `errors`; the conditions follow `api/src/mollulog-api.server.ts`: a path UID is looked up among all students, a
 * registered UID only among students released on the Korean server.
 */
const ROUTE_ERROR_CONDITIONS: Partial<
  Record<ApiPublicErrorCode, readonly { condition: string; applies: (route: ApiRouteSpec) => boolean }[]>
> = {
  not_found: [
    {
      condition: "학생 목록에 없는 학생 UID를 경로에 넣은 경우",
      applies: (route) => route.path.includes(STUDENT_PATH_PARAMETER),
    },
    {
      condition: "학생 목록에 없거나 한국 서버에 출시되지 않은 학생의 UID로 등록 요청한 경우",
      applies: (route) => !route.path.includes(STUDENT_PATH_PARAMETER),
    },
  ],
  student_not_recruited: [{ condition: "등록하지 않은 학생 UID로 요청한 경우", applies: () => true }],
  student_already_recruited: [{ condition: "이미 등록한 학생 UID로 요청한 경우", applies: () => true }],
};

export type ApiRouteErrorCondition = { condition: string; routes: (typeof API_ROUTES)[number][] };

export function getApiRouteErrorConditions(code: ApiPublicErrorCode): ApiRouteErrorCondition[] {
  const conditions = ROUTE_ERROR_CONDITIONS[code] ?? [];
  return conditions
    .map(({ condition, applies }) => ({
      condition,
      routes: API_ROUTES.filter(
        (route) => (route.errors as readonly ApiPublicErrorCode[]).includes(code) && applies(route),
      ),
    }))
    .filter(({ routes }) => routes.length > 0);
}

/** The condition under which one route returns a route-specific error, for that route's text in llms-full.txt. */
export function getApiRouteErrorCondition(code: ApiPublicErrorCode, routeId: ApiRouteId): string | null {
  return (
    getApiRouteErrorConditions(code).find(({ routes }) => routes.some((route) => route.id === routeId))?.condition ??
    null
  );
}

const STATE_FIELD_NAMES = new Set<string>(Object.keys(API_STUDENT_STATE_FIELD_SPECS));
const ABILITY_FIELDS = new Set<string>(["abilityHp", "abilityAtk", "abilityHeal"]);
const GOAL_ROUTE_IDS = new Set<string>(API_ROUTE_GROUPS.find((group) => group.id === "goals")?.routeIds ?? []);

export function isApiStudentStateField(name: string): name is ApiStudentStateField {
  return STATE_FIELD_NAMES.has(name);
}

/** The words of the field notes in one language. The rules they describe are in `getApiStudentStateFieldNotes`. */
export type ApiStudentStateNoteWords = {
  noWeapon: (weaponTier: number) => string;
  tierNeedsMax: (weaponTier: number, tier: number) => string;
  weaponTierNeedsMax: (weaponTier: number, tier: number) => string;
  /** The weapon level maximum of each weapon tier. */
  weaponLevels: (weaponTiers: readonly number[], maximums: readonly number[]) => string;
  weaponLevelMax: (weaponLevels: string) => string;
  abilityNeedsWeapon: (level: number, weaponTier: number) => string;
  bondExpOnRegistration: string;
  bondExpOnPatch: string;
  goalTierPair: (pair: string) => string;
  goalWeaponTierNeedsMax: (weaponTier: number, tier: number) => string;
  goalBasis: string;
  goalWeaponLevelMax: (weaponLevels: string, basis: string) => string;
  goalAbilityNeedsWeapon: (level: number, weaponTier: number, basis: string) => string;
  goalTiersTogether: (pair: string) => string;
  goalDelete: string;
  nullOnRegistration: string;
  nullOnPatch: string;
  goalUnset: () => string;
  unset: string;
};

const KOREAN_STATE_NOTE_WORDS: ApiStudentStateNoteWords = {
  noWeapon: (weaponTier) => `${weaponTier}은 고유무기 없음`,
  tierNeedsMax: (weaponTier, tier) => `결과 \`weaponTier\`가 ${weaponTier} 이상이면 ${tier}만 허용`,
  weaponTierNeedsMax: (weaponTier, tier) => `${weaponTier} 이상은 결과 \`tier\`가 ${tier}인 경우에만 허용`,
  weaponLevels: (weaponTiers, maximums) => `고유무기 성급 ${weaponTiers.join("·")}에서 각각 ${maximums.join("·")}`,
  weaponLevelMax: (weaponLevels) => `최댓값은 결과 ${weaponLevels}`,
  abilityNeedsWeapon: (level, weaponTier) => `${level} 이상은 결과 고유무기 성급이 ${weaponTier} 이상인 경우에만 허용`,
  bondExpOnRegistration: "결과 인연 랭크와 맞지 않으면 null로 저장",
  bondExpOnPatch: "결과 인연 랭크와 맞지 않으면 null로 저장 · 생략해도 `bond` 변경으로 맞지 않게 되면 null로 저장",
  goalTierPair: (pair) => `\`${pair}\`와 함께 전송 · 하나만 null이면 거부 · 둘 다 null이면 성급 목표 삭제`,
  goalWeaponTierNeedsMax: (weaponTier, tier) => `${weaponTier} 이상은 \`tier\`가 ${tier}인 경우에만 허용`,
  goalBasis: "성급 목표가 없으면 현재 고유무기 성급 기준, 현재 상태가 없으면 0 기준",
  goalWeaponLevelMax: (weaponLevels, basis) => `최댓값은 목표 ${weaponLevels} (저장된 목표 포함) · ${basis}`,
  goalAbilityNeedsWeapon: (level, weaponTier, basis) =>
    `${level} 이상은 목표 고유무기 성급이 ${weaponTier} 이상인 경우에만 허용 (저장된 목표 포함) · ${basis}`,
  goalTiersTogether: (pair) => `\`${pair}\`와 둘 다 null이거나 둘 다 정수`,
  goalDelete: "null 전송 시 해당 목표 삭제",
  nullOnRegistration: "생략 시 이미 저장된 값 유지, 저장된 값이 없으면 null · null 전송 시 null로 저장",
  nullOnPatch: "null 전송 시 값 비움",
  goalUnset: () => getApiSchemaDescription("StudentGoal") ?? "",
  unset: "입력하지 않은 값은 null",
};

function weaponLevelMaxText(words: ApiStudentStateNoteWords): string {
  const { min, max } = API_STUDENT_STATE_FIELD_SPECS.weaponTier;
  const studentTier = API_STUDENT_STATE_FIELD_SPECS.tier.max;
  const tiers = Array.from({ length: max - min + 1 }, (_, index) => min + index);
  return words.weaponLevels(
    tiers,
    tiers.map((tier) => getWeaponLevelMaxByTier(studentTier + tier)),
  );
}

/**
 * The rules one route applies to a student state field, for that field's row in the route's tables. The conditions
 * follow the validators: the current state is checked on the merged result (`mergeAndValidateApiStudentState`,
 * `getInternalTier`), a goal by `parseApiStudentGoalPatch` and `validateMergedStudentGrowthTarget`, and the weapon
 * level maximum by `getWeaponLevelMaxByTier`.
 */
export function getApiStudentStateFieldNotes(
  route: Pick<ApiRouteSpec, "id" | "method" | "responseSchema">,
  field: ApiStudentStateField,
  kind: "body" | "response",
  words: ApiStudentStateNoteWords = KOREAN_STATE_NOTE_WORDS,
): string[] {
  const spec = API_STUDENT_STATE_FIELD_SPECS[field];
  const isGoal = GOAL_ROUTE_IDS.has(route.id);
  const isRegistration = route.method === "POST";
  const weaponTierFirst = API_STUDENT_STATE_FIELD_SPECS.weaponTier.min;
  const tierMax = API_STUDENT_STATE_FIELD_SPECS.tier.max;
  const notes: string[] = [];
  if (field === "weaponTier") notes.push(words.noWeapon(weaponTierFirst));

  if (kind === "body" && !isGoal) {
    if (field === "tier") notes.push(words.tierNeedsMax(weaponTierFirst + 1, tierMax));
    if (field === "weaponTier") notes.push(words.weaponTierNeedsMax(weaponTierFirst + 1, tierMax));
    if (field === "weaponLevel") notes.push(words.weaponLevelMax(weaponLevelMaxText(words)));
    if (ABILITY_FIELDS.has(field)) notes.push(words.abilityNeedsWeapon(spec.min + 1, weaponTierFirst + 1));
    if (field === "bondExp") notes.push(isRegistration ? words.bondExpOnRegistration : words.bondExpOnPatch);
  }

  if (kind === "body" && isGoal) {
    if (field === "tier" || field === "weaponTier") {
      notes.push(words.goalTierPair(field === "tier" ? "weaponTier" : "tier"));
      if (field === "weaponTier") notes.push(words.goalWeaponTierNeedsMax(weaponTierFirst + 1, tierMax));
      return notes;
    }
    const basis = words.goalBasis;
    if (field === "weaponLevel") notes.push(words.goalWeaponLevelMax(weaponLevelMaxText(words), basis));
    if (ABILITY_FIELDS.has(field)) {
      notes.push(words.goalAbilityNeedsWeapon(spec.min + 1, weaponTierFirst + 1, basis));
    }
  }

  // A goal answers both tiers from one stored target tier (`toApiGoalTiers`), so they are null or set together.
  if (kind === "response" && isGoal && (field === "tier" || field === "weaponTier")) {
    notes.push(words.goalTiersTogether(field === "tier" ? "weaponTier" : "tier"));
  }

  const nullable = isGoal || spec.nullable;
  if (nullable) {
    if (kind === "body") {
      notes.push(isGoal ? words.goalDelete : isRegistration ? words.nullOnRegistration : words.nullOnPatch);
    } else {
      notes.push(isGoal ? words.goalUnset() : words.unset);
    }
  }
  return notes.filter(Boolean);
}

/** Whether a route's request body carries student state fields, so its notes add the whole-request rule. */
export function routeTakesStudentState(route: Pick<ApiRouteSpec, "requestSchema">): boolean {
  return (
    route.requestSchema === "StudentRegistration" ||
    route.requestSchema === "StudentPatch" ||
    route.requestSchema === "StudentGoalPatch"
  );
}

function weaponLevelTierRule(): string {
  const firstWeaponTier = API_STUDENT_STATE_FIELD_SPECS.weaponTier.min;
  const lastWeaponTier = API_STUDENT_STATE_FIELD_SPECS.weaponTier.max;
  const studentTier = API_STUDENT_STATE_FIELD_SPECS.tier.max;
  const levelsByWeaponTier = Array.from({ length: lastWeaponTier - firstWeaponTier + 1 }, (_, index) => {
    const weaponTier = firstWeaponTier + index;
    return getWeaponLevelMaxByTier(studentTier + weaponTier);
  });
  const noWeaponLevelMax = levelsByWeaponTier[0];
  const noWeaponLevelRange = noWeaponLevelMax === 0 ? "0 또는 null" : `0부터 ${noWeaponLevelMax}까지 또는 null`;
  const noWeaponRule = `고유무기 성급 ${firstWeaponTier}이면 \`weaponLevel\`은 ${noWeaponLevelRange}이어야 합니다.`;
  const weaponLevels = levelsByWeaponTier.slice(1);

  return `${noWeaponRule} 고유무기 성급 ${firstWeaponTier + 1}부터 ${lastWeaponTier}까지 각각 ${weaponLevels.join("·")}까지 입력할 수 있습니다.`;
}

function formatMonths(months: number): string {
  return months % 12 === 0 ? `${months / 12}년` : `${months}개월`;
}
