import {
  API_KEY_LIFETIME_MONTHS,
  API_MAX_REQUEST_SIZE_TEXT,
  API_PUBLIC_ERRORS,
  API_READ_LIMIT_PER_MINUTE,
  type API_ROUTES,
  API_STUDENT_PAGE_SIZE,
  API_STUDENT_PAGE_SIZE_MAX,
  API_STUDENT_STATE_FIELD_SPECS,
  API_WRITE_LIMIT,
  API_WRITE_WINDOW_MINUTES,
} from "~/domain/mollulog-api-spec";
import { getWeaponLevelMaxByTier } from "~/domain/student-growth-state";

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
    oauth: "몰루로그 계정으로 로그인",
    fields: "학생 상태 필드",
    gameValues: "게임 데이터 값",
    values: "값",
    errors: "오류",
    limits: "제한과 규칙",
  },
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
  parameterTable: { name: "파라미터", description: "설명" },
  requestExampleLabel: "요청 예시",
  responseLabel: "응답",
  fieldTable: {
    columns: ["필드", "의미", "범위", "null로 비우기"],
    nullAllowed: "가능",
    nullForbidden: "불가",
  },
  fieldGroups: [
    { fields: ["tier"], meaning: "학생 성급", detail: "등록할 때 필요" },
    {
      fields: ["weaponTier"],
      meaning: "고유무기 성급",
      detail: `${API_STUDENT_STATE_FIELD_SPECS.weaponTier.min}은 고유무기 없음 · 등록할 때 필요`,
    },
    { fields: ["level"], meaning: "학생 Lv" },
    { fields: ["skillEx"], meaning: "EX 스킬" },
    { fields: ["skillNormal", "skillEnhanced", "skillSub"], meaning: "기본 · 강화 · 서브 스킬" },
    { fields: ["equip1", "equip2", "equip3"], meaning: "장비 1 · 2 · 3 티어" },
    { fields: ["equip1Level", "equip2Level", "equip3Level"], meaning: "장비 1 · 2 · 3 레벨" },
    { fields: ["equipSpecial"], meaning: "애용품" },
    { fields: ["weaponLevel"], meaning: "고유무기 Lv", detail: "고유무기 성급에 따라 최대값이 달라요" },
    {
      fields: ["abilityHp", "abilityAtk", "abilityHeal"],
      meaning: "능력 해방 (HP · 공격력 · 치유력)",
      detail: `${API_STUDENT_STATE_FIELD_SPECS.abilityHp.min + 1} 이상은 고유무기가 있을 때만`,
    },
    { fields: ["bond"], meaning: "인연 랭크" },
    { fields: ["bondExp"], meaning: "인연 누적 경험치", detail: "인연 랭크와 맞지 않으면 비워져요" },
  ] as const,
  pageFieldRules: ["결과 상태가 규칙에 맞지 않으면 요청 전체를 거부해요"],
  gameValueTable: { columns: ["종류", "값"] },
  pageLimits: [
    { label: "읽기 한도", value: `계정당 분당 ${API_READ_LIMIT_PER_MINUTE}회` },
    { label: "쓰기 한도", value: `계정당 ${API_WRITE_WINDOW_MINUTES}분에 ${API_WRITE_LIMIT}회` },
    { label: "요청 크기", value: `본문 최대 ${API_MAX_REQUEST_SIZE_TEXT}` },
    { label: "키 유효 기간", value: `발급 후 ${formatKeyLifetime(API_KEY_LIFETIME_MONTHS)}` },
    { label: "재시도", value: "같은 요청을 다시 보내면 다시 처리돼요" },
  ],
  routeGuides: {
    getMe: {},
    findStudents: {},
    listItems: {},
    listEquipment: {},
    listFurniture: {},
    listRecruitedStudents: {},
    getRecruitedStudent: {
      note: "등록하지 않은 학생이면",
      error: "student_not_recruited",
    },
    registerRecruitedStudent: {
      required: "studentUid, tier, weaponTier는 꼭 보내야 해요.",
      readPermission: "`account:read` 권한이 있으면 응답에 현재 상태가 함께 와요",
      error: "student_already_recruited",
    },
    patchRecruitedStudent: {
      note: "보낸 필드만 바뀌어요 · 등록하지 않은 학생이면",
      error: "student_not_recruited",
    },
    deleteRecruitedStudent: {
      note: "모집 등록, 현재 성장도, 인연·경험치를 지워요 · 육성 목표, 선물 계획, 플래너는 남아요",
    },
    listMyResources: {},
    updateMyResources: {
      note: "보낸 재화만 바뀌고, quantity가 0이면 지워요 · 하나라도 맞지 않으면 아무것도 바꾸지 않아요",
    },
    listMyFurniture: {},
    updateMyFurniture: {
      note: "보낸 가구만 바뀌어요 · 하나라도 맞지 않으면 아무것도 바꾸지 않아요",
    },
    listStudentGoals: {},
    updateStudentGoal: {
      note: "보낸 필드만 바뀌고, null을 보내면 그 목표를 지워요 · `bond`만 보내면 성장 플래너에는 추가하지 않아요",
    },
    deleteStudentGoal: {
      note: "성장 목표와 목표 인연 랭크를 지워요 · 현재 성장도, 인연 랭크, 선물 계획은 남아요",
    },
    listGiftPlans: {},
    replaceGiftPlan: {
      note: "그 학생의 선물 계획을 보낸 목록으로 바꿔요 · 빈 목록이면 모두 지워요",
    },
  } as const,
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

export const API_GUIDE_FULL = {
  overview:
    "몰루로그 계정으로 로그인하고, 게임 데이터를 읽고, 계정 데이터와 육성 목표를 읽고 쓰는 API예요.",
  authentication: [
    "요청마다 `Authorization: Bearer <API 키 또는 액세스 토큰>` 헤더를 보내세요.",
    "API 키는 코드에 넣지 말고 `MOLLULOG_API_KEY` 환경 변수로 다루세요.",
    "쓰기 권한을 고르면 읽기 권한도 함께 부여돼요.",
  ],
  workflow: [
    "학생 찾기로 학생 UID를 확인해요.",
    "모집 학생 조회가 `student_not_recruited`이면 POST로 등록해요.",
    "이미 모집한 학생이면 PATCH로 바꿀 필드만 보내요.",
  ],
  fieldRules: [
    `고유무기 성급 ${API_STUDENT_STATE_FIELD_SPECS.weaponTier.min + 1} 이상은 학생 성급 ${API_STUDENT_STATE_FIELD_SPECS.tier.max}에서만 입력할 수 있어요.`,
    `고유무기 Lv 상한은 고유무기 성급에 따라 달라요. ${weaponLevelTierRule()}`,
    `능력 해방 ${API_STUDENT_STATE_FIELD_SPECS.abilityHp.min + 1} 이상은 고유무기가 있을 때만 입력할 수 있어요.`,
    "인연 경험치가 인연 랭크와 맞지 않으면 경험치는 null로 저장돼요.",
    "등록할 때 보내지 않은 필드는 null로 저장되고, PATCH에서 보내지 않은 필드는 그대로 남아요.",
    "결과가 규칙에 맞지 않으면 요청 전체를 거부해요.",
  ],
  cursorAndLimit: [
    `목록의 limit은 기본 ${API_STUDENT_PAGE_SIZE}, 최대 ${API_STUDENT_PAGE_SIZE_MAX}이에요.`,
    "다음 페이지는 응답의 nextCursor를 cursor로 보내요. nextCursor가 null이면 마지막 페이지예요.",
  ],
  gameData: [
    "학생 목록의 `released`는 한국 서버 출시 여부예요.",
    "`uids`로 조회했지만 찾지 못한 UID는 `unknownUids`에 담겨요.",
    "응답의 `ETag`를 `If-None-Match`로 보내면, 바뀌지 않았을 때 304를 받아요.",
  ],
  errorFields: [
    "`code`로 오류 종류를 구분하세요. 입력 오류면 `fields`에 문제 필드와 이유가 담겨요.",
  ],
  limits: [
    `읽기는 계정당 분당 ${API_READ_LIMIT_PER_MINUTE}회, 쓰기는 계정당 ${API_WRITE_WINDOW_MINUTES}분에 ${API_WRITE_LIMIT}회까지예요.`,
    `요청 본문은 ${API_MAX_REQUEST_SIZE_TEXT}까지 보낼 수 있어요.`,
    `API 키는 발급 후 ${formatKeyLifetime(API_KEY_LIFETIME_MONTHS)} 동안 쓸 수 있어요.`,
  ],
  retry: [
    "쓰기 요청은 멱등하지 않아요. 결과를 알 수 없으면 GET으로 현재 상태를 확인한 뒤 다시 보내세요.",
    "429 응답이면 Retry-After 초만큼 기다린 뒤 다시 보내세요.",
  ],
  errorHandling: Object.fromEntries(
    Object.entries(API_PUBLIC_ERRORS).map(([code, error]) => [code, `${error.title} · ${error.description}`]),
  ),
} as const;

export function getApiEndpointGuide(routeId: (typeof API_ROUTES)[number]["id"]) {
  return API_GUIDE_COPY.routeGuides[routeId as keyof typeof API_GUIDE_COPY.routeGuides];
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
  const noWeaponRule = `고유무기 성급 ${firstWeaponTier}이면 \`weaponLevel\`은 ${noWeaponLevelRange}이어야 해요.`;
  const weaponLevels = levelsByWeaponTier.slice(1);

  return `${noWeaponRule} 고유무기 성급 ${firstWeaponTier + 1}부터 ${lastWeaponTier}까지 각각 ${weaponLevels.join("·")}까지 입력할 수 있어요.`;
}

function formatKeyLifetime(months: number): string {
  return months % 12 === 0 ? `${months / 12}년` : `${months}개월`;
}
