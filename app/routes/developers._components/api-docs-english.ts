import type { ApiGameValue, ApiGameValueKind } from "~/domain/mollulog-api-game-values";
import type { ApiRouteGroupId, ApiRouteId, ApiStudentStateNoteWords } from "~/domain/mollulog-api-guide";
import {
  API_GAME_DATA_UIDS_MAX,
  API_KEY_LIFETIME_MONTHS,
  API_READ_LIMIT_PER_MINUTE,
  API_STUDENT_PAGE_SIZE,
  API_STUDENT_PAGE_SIZE_MAX,
  API_STUDENT_QUERY_MAX_LENGTH,
  API_STUDENT_QUERY_MIN_LENGTH,
  API_WRITE_LIMIT_PER_MINUTE,
  type ApiPublicErrorCode,
  OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS,
} from "~/domain/mollulog-api-spec";
import { gameTerms } from "~/locales";

// The English text of the API documentation on the developer screens. The Korean text is in `~/domain`, which the
// documents served from the API host also use; those documents stay Korean, so their text is not repeated there.

const months = (value: number) =>
  value % 12 === 0 ? `${value / 12} ${value === 12 ? "year" : "years"}` : `${value} months`;

const SCOPE_NORMALIZATION_RULE = "Selecting a write permission also grants the read permission for the same data.";

export const API_GUIDE_ENGLISH = {
  pageTitle: "API Docs",
  groups: {
    guide: "Integration Guide",
    oauth: "OAuth Integration",
    api: "API Reference",
    common: "Common Rules",
  },
  sections: {
    agent: "Connect With a Coding Agent",
    connection: "Connection & Authentication",
    scopes: "Permissions",
    oauth: "Sign In With MolluLog",
    errors: "Errors",
    limits: "Limits & Rules",
    paging: "Pagination",
  },
  toc: "Contents",
  agentPromptLabel: "Example prompt",
  agentPromptTemplate:
    "Read {llmsUrl} to learn about the API of MolluLog, a service for managing Blue Archive data. Review how it could work with the tool I'm building and suggest an approach.",
  documentLinks: [
    { key: "llmsFull" as const, label: "Full guide (Korean)", copyLabel: "Copy llms-full.txt URL" },
    { key: "llms" as const, label: "Index (Korean)", copyLabel: "Copy llms.txt URL" },
    { key: "openApi" as const, label: "OpenAPI (Korean)", copyLabel: "Copy OpenAPI URL" },
  ],
  connection: {
    baseUrl: "Base URL",
    authorization: "Authentication",
    baseUrlCopyLabel: "Copy base URL",
    authorizationCopyLabel: "Copy authorization header",
  },
  scopeTable: { columns: ["Permission ID", "Name", "Route groups"] },
  endpoint: {
    requiredScopes: "Required permissions",
    noScopes: "None",
    scopeJoiner: "or",
    notes: "Notes",
    parameters: "Parameters",
    requestExample: "Request example",
    response: "Response",
    responseFields: "Response fields",
    expand: "Expand",
    collapse: "Collapse",
    linkCopy: (method: string, path: string) => `Copy link to ${method} ${path}`,
    responseExampleContext: (method: string, path: string) => `${method} ${path} response example`,
    requestExampleContext: (method: string, path: string) => `${method} ${path} request example`,
  },
  parameterTable: {
    columns: ["Name", "In", "Type", "Required", "Description"],
    locations: { path: "Path", query: "Query", body: "Body" },
    required: "Required",
    optional: "Optional",
  },
  fieldTable: {
    columns: ["Field", "Type", "Description"],
    range: "Range",
    values: (count: number) => `${count} ${count === 1 ? "value" : "values"}`,
    children: (count: number) => `${count} nested ${count === 1 ? "field" : "fields"}`,
  },
  errorTable: {
    columns: ["Status", "Code · Meaning"],
  },
  pageLimits: [
    { label: "Read limit", value: `${API_READ_LIMIT_PER_MINUTE} per minute per account` },
    { label: "Write limit", value: `${API_WRITE_LIMIT_PER_MINUTE} per minute per account` },
    { label: "Key lifetime", value: `${months(API_KEY_LIFETIME_MONTHS)} from issue` },
  ],
  cursorAndLimit: [
    `\`limit\` on list requests defaults to ${API_STUDENT_PAGE_SIZE} and can be at most ${API_STUDENT_PAGE_SIZE_MAX}.`,
    "To get the next page, send the response's `nextCursor` value as `cursor`. A null `nextCursor` means it is the last page.",
  ],
  errorExampleLabel: "Error response example",
};

export const API_OAUTH_GUIDE_ENGLISH = {
  flow: "Uses the Authorization Code flow. Open the authorization URL in a browser, then exchange the `code` sent to your redirect URI for an access token at the token URL.",
  authorizeUrlLabel: "Auth URL",
  tokenUrlLabel: "Token URL",
  authorizeUrlCopyContext: "authorization URL",
  tokenUrlCopyContext: "token URL",
  authorizationExampleLabel: "Authorization request example",
  tokenRequestExampleLabel: "Token request example",
  tokenResponseExampleLabel: "Token response",
  tokenResponseCopyContext: "token response example",
  rulesLabel: "Rules",
  rules: [
    "The redirect URI must exactly match a registered one.",
    "If you send `state`, the same value is passed back to the redirect URI.",
    "If you send `scope`, it must match the permissions registered for the application.",
    "PKCE is optional, and only `S256` is supported.",
    SCOPE_NORMALIZATION_RULE,
    `An access token is valid for ${months(OAUTH_ACCESS_TOKEN_LIFETIME_MONTHS)} from issue. No refresh token is issued, so go through authorization again after it expires.`,
  ],
};

export const API_ROUTE_GROUP_TITLES_ENGLISH = {
  gameData: "Game Data",
  account: "MolluLog Account Data",
  goals: "Growth Goals",
} as const satisfies Record<ApiRouteGroupId, string>;

export const API_ROUTE_SUMMARIES_ENGLISH = {
  findStudents: "List or search students",
  listItems: "List or look up items",
  listEquipment: "List or look up equipment",
  listFurniture: "List or look up furniture",
  getMe: "My profile",
  listRecruitedStudents: "List recruited students",
  getRecruitedStudent: "Get a recruited student",
  registerRecruitedStudent: "Register a recruited student",
  patchRecruitedStudent: "Update a recruited student",
  deleteRecruitedStudent: "Delete a recruited student",
  listMyItems: "List owned items",
  updateMyItems: "Update owned items",
  listMyEquipment: "List owned equipment",
  updateMyEquipment: "Update owned equipment",
  listMyFurniture: "List owned furniture",
  updateMyFurniture: "Update owned furniture",
  listStudentGoals: "List student growth goals",
  updateStudentGoal: "Update a student growth goal",
  deleteStudentGoal: "Delete a student growth goal",
  listGiftPlans: "List gift plans",
  replaceGiftPlan: "Replace a student's gift plan",
} as const satisfies Record<ApiRouteId, string>;

export const API_ROUTE_NOTES_ENGLISH = {
  getMe: [],
  findStudents: [],
  listItems: [],
  listEquipment: [],
  listFurniture: [],
  listRecruitedStudents: [],
  getRecruitedStudent: [],
  registerRecruitedStudent: ["studentUid, tier and weaponTier are required."],
  patchRecruitedStudent: ["Only the fields you send are changed."],
  deleteRecruitedStudent: [
    "Deletes the recruitment record, the current growth, and Relationship Rank and EXP.",
    "Growth goals, gift plans and planners are kept.",
  ],
  listMyItems: [
    "There may be UIDs that are not in `/items`; looking them up with `/items?uids=` puts them in `unknownUids`.",
  ],
  updateMyItems: [
    "Only the items you send are changed, and a quantity of 0 deletes the item.",
    "If any one of them is invalid, nothing is changed.",
  ],
  listMyEquipment: [
    "There may be UIDs that are not in `/equipment`; looking them up with `/equipment?uids=` puts them in `unknownUids`.",
  ],
  updateMyEquipment: [
    "Only the equipment you send is changed, and a quantity of 0 deletes it.",
    "If any one of them is invalid, nothing is changed.",
  ],
  listMyFurniture: [],
  updateMyFurniture: ["Only the furniture you send is changed.", "If any one of them is invalid, nothing is changed."],
  listStudentGoals: [],
  updateStudentGoal: [
    "Only the fields you send are changed, and sending null deletes that goal.",
    "Sending only `bond` does not add the student to the growth planner.",
  ],
  deleteStudentGoal: [
    "Deletes the growth goal and the target Relationship Rank.",
    "The current growth, Relationship Rank and gift plan are kept.",
  ],
  listGiftPlans: [],
  replaceGiftPlan: ["Replaces the student's gift plan with the list you send.", "An empty list deletes all of it."],
} as const satisfies Record<ApiRouteId, readonly string[]>;

export const API_PAGE_FIELD_RULES_ENGLISH = ["The whole request is rejected if the resulting state breaks a rule."];

export const API_ERRORS_ENGLISH = {
  invalid_request: {
    title: "Invalid request",
    description:
      "A wrong request format or value, or an HTTP method the path does not support · when single fields are at fault, `fields` names them",
  },
  unauthorized: {
    title: "Authentication failed",
    description: "The API key or access token is missing, wrong, expired or deleted",
  },
  forbidden: {
    title: "Not permitted",
    description: "The token lacks the required permission, or the account is inactive",
  },
  not_found: {
    title: "Not found",
    description: "The API path or student UID does not exist",
  },
  student_not_recruited: {
    title: "Student not registered",
    description: "Register the student first with POST /me/students",
  },
  student_already_recruited: {
    title: "Student already registered",
    description: "Change values with PATCH /me/students/:studentUid",
  },
  rate_limited: {
    title: "Rate limit exceeded",
    description: "Wait for the number of seconds in the Retry-After header, then retry",
  },
  internal_error: {
    title: "Server error",
    description:
      "It is unknown whether the request was processed · check the current state with GET and retry if needed",
  },
  unavailable: {
    title: "Temporarily unavailable",
    description: "The request was not processed · retry shortly",
  },
} as const satisfies Record<ApiPublicErrorCode, { title: string; description: string }>;

/** By the Korean condition of `getApiRouteErrorConditions`. */
export const API_ERROR_CONDITIONS_ENGLISH: Readonly<Record<string, string>> = {
  "학생 목록에 없는 학생 UID를 경로에 넣은 경우": "The path has a student UID that is not in the student list",
  "학생 목록에 없거나 한국 서버에 출시되지 않은 학생의 UID로 등록 요청한 경우":
    "Registering a UID that is not in the student list, or of a student not released on the Korean server",
  "등록하지 않은 학생 UID로 요청한 경우": "The request names a student you have not registered",
  "이미 등록한 학생 UID로 요청한 경우": "The request names a student who is already registered",
};

export const API_PARAMETER_DESCRIPTIONS_ENGLISH = {
  limit: `Default ${API_STUDENT_PAGE_SIZE} · at most ${API_STUDENT_PAGE_SIZE_MAX}`,
  cursor: "The nextCursor of the previous response",
  // A search matches only the Korean names of students, besides their UIDs.
  query: `Student UID or Korean name to search for (${API_STUDENT_QUERY_MIN_LENGTH}–${API_STUDENT_QUERY_MAX_LENGTH} characters) · finds only students released in Korea · leave out to list all`,
  studentUid: "Student UID from the student search",
  uids: (resource: "item" | "equipment" | "furniture") =>
    `Comma-separated ${resource} UIDs (at most ${API_GAME_DATA_UIDS_MAX}) · can't be sent with \`limit\` or \`cursor\``,
};

export const API_STATE_NOTE_WORDS_ENGLISH: ApiStudentStateNoteWords = {
  noWeapon: (weaponTier) => `${weaponTier} means no Exclusive Weapon`,
  tierNeedsMax: (weaponTier, tier) =>
    `Only ${tier} is allowed if the resulting \`weaponTier\` is ${weaponTier} or higher`,
  weaponTierNeedsMax: (weaponTier, tier) =>
    `${weaponTier} or higher is allowed only when the resulting \`tier\` is ${tier}`,
  weaponLevels: (weaponTiers, maximums) =>
    `Exclusive Weapon star level (${maximums.join("·")} for levels ${weaponTiers.join("·")})`,
  weaponLevelMax: (weaponLevels) => `The maximum depends on the resulting ${weaponLevels}`,
  abilityNeedsWeapon: (level, weaponTier) =>
    `${level} or higher is allowed only when the resulting Exclusive Weapon star level is ${weaponTier} or higher`,
  bondExpOnRegistration: "Saved as null if it does not match the resulting Relationship Rank",
  bondExpOnPatch:
    "Saved as null if it does not match the resulting Relationship Rank · even when left out, saved as null if a change of `bond` makes it stop matching",
  goalTierPair: (pair) =>
    `Send it with \`${pair}\` · rejected if only one of them is null · both null deletes the star level goal`,
  goalWeaponTierNeedsMax: (weaponTier, tier) => `${weaponTier} or higher is allowed only when \`tier\` is ${tier}`,
  goalBasis: "without a star level goal the current Exclusive Weapon star level applies, and 0 without a current state",
  goalWeaponLevelMax: (weaponLevels, basis) =>
    `The maximum depends on the target ${weaponLevels}, saved goals included · ${basis}`,
  goalAbilityNeedsWeapon: (level, weaponTier, basis) =>
    `${level} or higher is allowed only when the target Exclusive Weapon star level is ${weaponTier} or higher, saved goals included · ${basis}`,
  goalTiersTogether: (pair) => `Both this and \`${pair}\` are null, or both are integers`,
  goalDelete: "Sending null deletes this goal",
  nullOnRegistration: "If left out, the saved value stays, or null without one · sending null saves null",
  nullOnPatch: "Sending null clears the value",
  goalUnset: () => "A goal that is not set is null",
  unset: "A value that was not entered is null",
};

/** By the Korean description of a request or response field, as the schemas of `~/domain` write it. */
export const API_FIELD_DESCRIPTIONS_ENGLISH: Readonly<Record<string, string>> = {
  "대표 학생 UID": "Primary student UID",
  "학생 찾기로 조회한 학생 UID": "Student UID from the student search",
  "다음 페이지 조회에 쓰는 cursor 값 · 마지막 페이지이면 null": "The cursor for the next page · null on the last page",
  "보유 수량": "Quantity owned",
  "전체 반영 또는 전체 미반영": "Applied all or nothing",
  "0이면 삭제": "0 deletes it",
  "uids로 조회했지만 찾지 못한 UID": "UIDs asked for with uids that were not found",
  "아이템 목록": "Items",
  "장비 목록": "Equipment",
  "가구 목록": "Furniture",
  "학생 목록": "Students",
  // Names come from the Korean server's text.
  "학생 이름": "Student name (Korean)",
  "한국 서버 출시 여부": "Whether the student is released on the Korean server",
  "동아리 이름 · 동아리가 없으면 null": "Club name (Korean) · null without a club",
  "초기 성급": "Initial star level",
  "지형 적성": "Terrain adaptation",
  "장비 1·2·3 슬롯": "Equipment slots 1, 2 and 3",
  "애용품 유무": "Whether the student has a Unique Item",
  "몰루로그가 발급한 아이템 UID": "Item UID issued by MolluLog",
  "몰루로그가 발급한 장비 UID": "Equipment UID issued by MolluLog",
  "몰루로그가 발급한 가구 UID": "Furniture UID issued by MolluLog",
  "아이템 이름": "Item name (Korean)",
  "장비 이름": "Equipment name (Korean)",
  "가구 이름": "Furniture name (Korean)",
  "테마 이름 · 테마가 없으면 null": "Theme name (Korean) · null without a theme",
  "이 가구와 상호작용하는 학생 UID": "UIDs of the students who interact with this furniture",
  "API 키에서는 계정별로, OAuth에서는 애플리케이션 연결별로 부여되는 사용자 ID":
    "User ID, given per account with an API key and per application connection with OAuth",
  닉네임: "Nickname",
  "프로필 학생 · 설정하지 않았으면 null": "Profile student · null if not set",
  "모집 학생 목록": "Recruited students",
  "삭제 완료 · 항상 true": "Deleted · always true",
  "학생 UID": "Student UID",
  "목표 인연 랭크": "Target Relationship Rank",
  "학생 육성 목표 목록": "Student growth goals",
  "/items의 선물 아이템 UID": "UID of a gift item in /items",
  "선물 수량": "Number of gifts",
  "선물 계획 목록": "Gift plans",
  "/items의 UID": "UID in /items",
  "/equipment의 UID": "UID in /equipment",
  "/furniture의 UID": "UID in /furniture",
  "해당 학생의 선물 계획 전체 · 빈 배열이면 모두 삭제":
    "The student's whole gift plan · an empty array deletes all of it",
  "해당 학생의 선물 계획 전체": "The student's whole gift plan",
  "/items의 UID · /items에 없으면 /items?uids= 조회 시 unknownUids에 포함":
    "UID in /items · one that is not in /items comes back in unknownUids from /items?uids=",
  "/equipment의 UID · /equipment에 없으면 /equipment?uids= 조회 시 unknownUids에 포함":
    "UID in /equipment · one that is not in /equipment comes back in unknownUids from /equipment?uids=",
  "보유 아이템 목록": "Owned items",
  "보유 장비 목록": "Owned equipment",
  "보유 가구 목록": "Owned furniture",
  "학생 성급": "Student star level",
  "고유무기 성급": "Exclusive Weapon star level",
  "학생 Lv": "Student level",
  "학생별 EX 스킬 상한 적용 · 상한이 6인 학생만 6 입력 가능":
    "Each student's own EX Skill cap applies · 6 only for students whose cap is 6",
  "기본 스킬": "Basic Skill",
  "강화 스킬": "Enhanced Skill",
  "서브 스킬": "Sub Skill",
  "장비 1 티어": "Equipment 1 tier",
  "장비 2 티어": "Equipment 2 tier",
  "장비 3 티어": "Equipment 3 tier",
  "장비 1 레벨": "Equipment 1 level",
  "장비 2 레벨": "Equipment 2 level",
  "장비 3 레벨": "Equipment 3 level",
  애용품: "Unique Item",
  "고유무기 Lv": "Exclusive Weapon level",
  "능력 해방 (HP)": "Talent Unlock (Max HP)",
  "능력 해방 (공격력)": "Talent Unlock (ATK)",
  "능력 해방 (치유력)": "Talent Unlock (Healing)",
  "인연 랭크": "Relationship Rank",
  "인연 누적 경험치": "Total Relationship EXP",
  // The names of the game value fields.
  학교: "School",
  "공격 타입": "Attack type",
  "방어 타입": "Defense type",
  스트라이커·스페셜: "Striker or Special",
  포지션: "Position",
  역할: "Role",
  "무기 종류": "Weapon type",
  시가지: "Urban",
  야외: "Field",
  실내: "Indoor",
  "장비 슬롯": "Equipment slot",
  희귀도: "Rarity",
  "아이템 분류": "Item category",
  "장비 분류": "Equipment category",
  "가구 분류": "Furniture category",
  "가구 하위 분류": "Furniture subcategory",
};

const terms = gameTerms.en;
const UNKNOWN = "Unclassified value";

/** What each value of the game data fields means. Game terms are the site's own and the Global server's item names. */
export const API_GAME_VALUES_ENGLISH: { readonly [Kind in ApiGameValueKind]: Record<ApiGameValue<Kind>, string> } = {
  school: {
    abydos: terms.schoolShort.abydos,
    shanhaijing: terms.schoolShort.shanhaijing,
    hyakkiyako: terms.schoolShort.hyakkiyako,
    millennium: terms.schoolShort.millennium,
    srt: terms.schoolShort.srt,
    arius: terms.schoolShort.arius,
    trinity: terms.schoolShort.trinity,
    gehenna: terms.schoolShort.gehenna,
    valkyrie: terms.schoolShort.valkyrie,
    red_winter: terms.schoolShort.redwinter,
    sakugawa: terms.schoolShort.sakugawa,
    tokiwadai: terms.schoolShort.tokiwadai,
    highlander: terms.schoolShort.highlander,
    wild_hunt: terms.schoolShort.wildhunt,
    odyssey: terms.schoolShort.odyssey,
    other: terms.schoolShort.others,
    unknown: UNKNOWN,
  },
  attackType: {
    explosive: terms.attackType.explosive,
    piercing: terms.attackType.piercing,
    mystic: terms.attackType.mystic,
    sonic: terms.attackType.sonic,
    unknown: UNKNOWN,
  },
  defenseType: {
    light: terms.defenseType.light,
    heavy: terms.defenseType.heavy,
    special: terms.defenseType.special,
    elastic: terms.defenseType.elastic,
    composite: terms.defenseType.composite,
    unknown: UNKNOWN,
  },
  role: { striker: terms.role.striker, special: terms.role.special, unknown: UNKNOWN },
  position: {
    front: terms.position.front,
    middle: terms.position.middle,
    back: terms.position.back,
    unknown: UNKNOWN,
  },
  tacticRole: {
    attacker: terms.tacticRole.attacker,
    tank: terms.tacticRole.tank,
    healer: terms.tacticRole.healer,
    support: terms.tacticRole.support,
    tactical_support: terms.tacticRole.tactical_support,
    unknown: UNKNOWN,
  },
  weaponType: {
    SG: "SG",
    SMG: "SMG",
    AR: "AR",
    GL: "GL",
    HG: "HG",
    RL: "RL",
    SR: "SR",
    RG: "RG",
    MG: "MG",
    MT: "MT",
    FT: "FT",
    unknown: UNKNOWN,
  },
  terrainRank: { SS: "SS", S: "S", A: "A", B: "B", C: "C", D: "D", unknown: UNKNOWN },
  equipmentSlot: {
    hat: terms.equipmentType.hat,
    gloves: terms.equipmentType.gloves,
    shoes: terms.equipmentType.shoes,
    bag: terms.equipmentType.bag,
    badge: terms.equipmentType.badge,
    hairpin: terms.equipmentType.hairpin,
    charm: terms.equipmentType.charm,
    watch: terms.equipmentType.watch,
    necklace: terms.equipmentType.necklace,
    unknown: UNKNOWN,
  },
  rarity: { N: "N", R: "R", SR: "SR", SSR: "SSR", unknown: UNKNOWN },
  itemCategory: {
    material: "Materials · Keystones, Artifacts, Tactical Training Blu-rays, Tech Notes and more",
    eleph: "Eleph",
    gift: "Gifts",
    activity_report: "Activity Reports",
    coin: "Coins · content shop coins, Eligma, event currencies and more",
    consumable: "Consumables · boxes, selection tickets, AP recovery items and more",
    collectible: "Collectibles",
    recruit_point: "Recruitment Points",
    unknown: UNKNOWN,
  },
  equipmentCategory: {
    hat: terms.equipmentType.hat,
    gloves: terms.equipmentType.gloves,
    shoes: terms.equipmentType.shoes,
    bag: terms.equipmentType.bag,
    badge: terms.equipmentType.badge,
    hairpin: terms.equipmentType.hairpin,
    charm: terms.equipmentType.charm,
    watch: terms.equipmentType.watch,
    necklace: terms.equipmentType.necklace,
    enhancement_stone: "Enhancement Stone",
    spring: "Spring · Exclusive Weapon growth material",
    hammer: "Hammer · Exclusive Weapon growth material",
    barrel: "Barrel · Exclusive Weapon growth material",
    firing_pin: "Firing Pin · Exclusive Weapon growth material",
    unknown: UNKNOWN,
  },
  furnitureCategory: {
    furniture: "Furniture",
    decoration: "Decorations",
    interior: "Interiors",
    unknown: UNKNOWN,
  },
  furnitureSubCategory: {
    floor: "Floor",
    wallpaper: "Wallpaper",
    background: "Background",
    table: "Table",
    chair: "Chair",
    bed: "Bed",
    closet: "Storage",
    prop: "Prop",
    trophy: "Trophy",
    floor_decoration: "Floor decoration",
    wall_decoration: "Wall decoration",
    home_appliance: "Appliance",
    other: "Other",
    unknown: UNKNOWN,
  },
};
