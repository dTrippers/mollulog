import {
  type ApiDeveloperScopeNames,
  type ApiScope,
  type ApiScopeResource,
  KOREAN_SCOPE_NAMES,
} from "~/domain/mollulog-api-spec";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import type { OAuthApplicationInputReason } from "~/models/mollulog-oauth";

const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** The developer center's tabs and its link to the change history. */
export const developerNavigationMessages = defineMessages({
  ko: {
    intro: "소개",
    docs: "API 문서",
    keys: "API 키",
    applications: "애플리케이션",
    comingSoon: "준비중",
    historyTitle: "데이터 변경 이력",
    historyShortTitle: "변경 이력",
    historyDescription: "API로 변경한 데이터 내역",
  },
  en: {
    intro: "Overview",
    docs: "API Docs",
    keys: "API Keys",
    applications: "Applications",
    comingSoon: "Coming Soon",
    historyTitle: "Data Change History",
    historyShortTitle: "Change History",
    historyDescription: "Data changed through the API",
  },
});

/** The introduction screen. */
export const developerHomeMessages = defineMessages({
  ko: {
    pageTitle: "몰루로그 개발자 센터",
    heroFirst: "몰루로그 데이터를",
    heroSecond: "다른 도구와 연결해요.",
    heroDescription:
      "개인용 도구부터 여러 사람이 함께 쓰는 서비스까지, API로 몰루로그의 데이터를 조회하고 수정할 수 있어요.",
    createKey: "API 키 만들기",
    signInForKey: "로그인하고 키 발급하기",
    viewDocs: "API 문서 보기",
    useCasesTitle: "이렇게 활용할 수 있어요",
    useData: { title: "데이터 활용", description: "필요한 데이터를 가져와 원하는 형태로 정리할 수 있어요." },
    automate: {
      title: "작업 자동화",
      description: "외부 도구와 연동해 반복적인 조회와 업데이트를 자동화할 수 있어요.",
    },
    share: {
      title: "함께 쓰는 도구",
      description: "내가 만든 도구에 API 연동 기능을 추가하면 다른 사람도 이용할 수 있어요.",
    },
    noticeTitle: "이용 안내",
    noticeUnofficial: "몰루로그 API는 블루 아카이브의 공식 API가 아니며 게임 개발/운영사와는 무관합니다.",
    noticePurpose:
      "몰루로그에 기록한 개인 데이터를 조회, 관리하기 위해서만 사용되며 인게임 데이터 제공을 목적으로 하지 않습니다.",
    noticeLimits: "과도한 요청 등 서비스 운영에 지장을 줄 수 있는 요청은 제한될 수 있습니다.",
    noticeFreeUse: "다른 유틸리티나 서비스에서도 자유롭게 사용할 수 있습니다. 마음껏 사용해주세요.",
    feedbackBefore: "기능 추가 등의 의견은",
    feedbackLink: "제안/문의",
    feedbackAfter: "페이지를 통해 알려주세요.",
    figureLabel: "몰루로그 API로 연결할 수 있는 도구 예시",
    spreadsheet: { title: "스프레드시트", description: "데이터 정리" },
    dashboard: { title: "개인 대시보드", description: "원하는 형태로 보기" },
    sharedTool: { title: "함께 쓰는 도구", description: "각자의 API 키로 연결" },
  },
  en: {
    pageTitle: "MolluLog Developer Center",
    heroFirst: "Connect your MolluLog data",
    heroSecond: "to other tools.",
    heroDescription:
      "From tools for yourself to services many people use, you can read and update MolluLog data through the API.",
    createKey: "Create an API key",
    signInForKey: "Sign in to get a key",
    viewDocs: "View API docs",
    useCasesTitle: "What you can do",
    useData: { title: "Use your data", description: "Pull the data you need and organize it the way you like." },
    automate: {
      title: "Automate tasks",
      description: "Connect external tools to automate repetitive lookups and updates.",
    },
    share: {
      title: "Shared tools",
      description: "Add API support to a tool you built, and other people can use it too.",
    },
    noticeTitle: "Usage Notes",
    noticeUnofficial:
      "The MolluLog API is not an official Blue Archive API and is not affiliated with the game's developer or publisher.",
    noticePurpose:
      "It is only for viewing and managing the personal data you record in MolluLog, not for providing in-game data.",
    noticeLimits: "Requests that could disrupt the service, such as excessive traffic, may be limited.",
    noticeFreeUse: "You are free to use it in other utilities and services. Make the most of it.",
    feedbackBefore: "Send feature requests and other ideas through the",
    feedbackLink: "Feedback & Contact",
    feedbackAfter: "page.",
    figureLabel: "Examples of tools you can connect with the MolluLog API",
    spreadsheet: { title: "Spreadsheet", description: "Organize data" },
    dashboard: { title: "Personal dashboard", description: "See it your way" },
    sharedTool: { title: "Shared tools", description: "Each with their own API key" },
  },
});

/** The permission table of an API key or an application. */
export const permissionTableMessages = defineMessages({
  ko: {
    legend: "권한",
    data: "데이터",
    read: "읽기",
    write: "쓰기",
    readLabel: (resource: string) => `${resource} 읽기`,
    writeLabel: (resource: string) => `${resource} 쓰기`,
    noWrite: "쓰기 권한 없음",
  },
  en: {
    legend: "Permissions",
    data: "Data",
    read: "Read",
    write: "Write",
    readLabel: (resource: string) => `Read ${resource}`,
    writeLabel: (resource: string) => `Write ${resource}`,
    noWrite: "No write permission",
  },
});

/** The API key screen. */
export const apiKeyMessages = defineMessages({
  ko: {
    pageTitle: "API 키",
    heading: "API 키",
    newKey: "새 API 키 발급",
    name: "이름",
    namePlaceholder: "API 키 구분을 위한 이름",
    validityBefore: "발급일로부터",
    validityPeriod: "1년",
    validityAfter: "동안 사용할 수 있어요.",
    issueFailed: "키를 발급하지 못했어요.",
    cancel: "취소",
    issuing: "발급 중...",
    issue: "발급",
    issuedTitle: "API 키를 발급했어요",
    onlyNow: "키는 지금만 확인할 수 있어요.",
    viewDocs: "API 문서 보기",
    done: "확인했어요",
    revoked: "API 키를 삭제했어요.",
    revokedNamed: (name: string) => `“${name}” 키는 더 이상 사용할 수 없어요.`,
    revokedUnnamed: "선택한 키는 더 이상 사용할 수 없어요.",
    saved: "변경사항을 저장했어요.",
    updateFailed: "API 키를 수정하지 못했어요.",
    revokeFailed: "API 키를 삭제하지 못했어요.",
    loadFailed: "API 키 목록을 불러오지 못했어요.",
    reload: "다시 불러오기",
    loading: "불러오는 중...",
    emptyTitle: "사용할 수 있는 API 키가 없어요",
    emptyDescription: "필요한 권한을 선택해 새 키를 발급해주세요.",
    activeList: "사용 가능한 API 키",
    inactiveSummary: (count: number) => `만료·삭제된 키 ${count}개`,
    inactiveList: "만료되거나 삭제된 API 키",
    permissionList: "API 권한",
    statusRevoked: "삭제됨",
    statusActive: "사용 가능",
    statusExpired: "만료",
    issuedOn: "발급일",
    revokedOn: "삭제일",
    expiresOn: "만료일",
    lastUsed: "마지막 사용",
    neverUsed: "아직 사용하지 않음",
    lastUsedAt: (date: string, time: string) => `${date} ${time}`,
    history: "데이터 변경 이력",
    edit: "수정",
    remove: "삭제",
    // What a screen reader adds to a button's visible text to name the key it acts on.
    keyContext: "API 키",
    confirmLegend: (name: string) => `${name} API 키 삭제 확인`,
    confirmDescription: "삭제하면 이 키로 연결한 도구에서 더 이상 API를 사용할 수 없어요.",
    removing: "삭제 중...",
    confirmRemove: "삭제 확인",
    editTitle: "API 키 수정",
    saving: "저장 중...",
    save: "저장",
    tokenLabel: "API 키",
  },
  en: {
    pageTitle: "API Keys",
    heading: "API Keys",
    newKey: "New API key",
    name: "Name",
    namePlaceholder: "A name to tell this key apart",
    validityBefore: "Valid for",
    validityPeriod: "1 year",
    validityAfter: "from the day it is issued.",
    issueFailed: "Couldn't issue the key.",
    cancel: "Cancel",
    issuing: "Issuing...",
    issue: "Issue",
    issuedTitle: "API key issued",
    onlyNow: "You can only see this key now.",
    viewDocs: "View API docs",
    done: "Done",
    revoked: "API key deleted.",
    revokedNamed: (name: string) => `The key “${name}” can no longer be used.`,
    revokedUnnamed: "The selected key can no longer be used.",
    saved: "Changes saved.",
    updateFailed: "Couldn't update the API key.",
    revokeFailed: "Couldn't delete the API key.",
    loadFailed: "Couldn't load your API keys.",
    reload: "Try again",
    loading: "Loading...",
    emptyTitle: "No active API keys",
    emptyDescription: "Choose the permissions you need and issue a new key.",
    activeList: "Active API keys",
    inactiveSummary: (count: number) => plural(count, "expired or deleted key", "expired or deleted keys"),
    inactiveList: "Expired or deleted API keys",
    permissionList: "API permissions",
    statusRevoked: "Deleted",
    statusActive: "Active",
    statusExpired: "Expired",
    issuedOn: "Issued",
    revokedOn: "Deleted",
    expiresOn: "Expires",
    lastUsed: "Last used",
    neverUsed: "Not used yet",
    // The time is Korea time, which a reader outside Korea cannot tell from the number.
    lastUsedAt: (date: string, time: string) => `${date} ${time} KST`,
    // Short, so that the card's actions stay on one line on a phone.
    history: "Change History",
    edit: "Edit",
    remove: "Delete",
    keyContext: "API key",
    confirmLegend: (name: string) => `Confirm deletion of API key ${name}`,
    confirmDescription: "Once deleted, tools connected with this key can no longer use the API.",
    removing: "Deleting...",
    confirmRemove: "Delete key",
    editTitle: "Edit API key",
    saving: "Saving...",
    save: "Save",
    tokenLabel: "API key",
  },
});

/** What the API key screen's action answers when it refuses or fails. */
export const apiKeyActionMessages = defineMessages({
  ko: {
    nameRequired: "키 이름을 입력해주세요.",
    nameLength: "키 이름은 1자부터 80자까지 입력해주세요",
    scopeRequired: "권한을 하나 이상 선택해주세요",
    issueFailed: "API 키를 발급하지 못했어요. 잠시 후 다시 시도해주세요.",
    updateTargetMissing: "수정할 API 키를 찾지 못했어요.",
    updateNotFound: "수정할 수 있는 API 키를 찾지 못했어요.",
    updateFailed: "잠시 후 다시 시도해주세요.",
    revokeTargetMissing: "삭제할 API 키를 찾지 못했어요.",
    revokeNotFound: "삭제할 수 있는 API 키를 찾지 못했어요.",
    revokeFailed: "API 키를 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
    unknownRequest: "요청을 확인할 수 없어요.",
    invalidInput: "입력한 내용을 확인해주세요.",
  },
  en: {
    nameRequired: "Enter a key name.",
    nameLength: "Enter a key name of 1 to 80 characters.",
    scopeRequired: "Select at least one permission.",
    issueFailed: "Couldn't issue the API key. Try again shortly.",
    updateTargetMissing: "Couldn't find the API key to edit.",
    updateNotFound: "Couldn't find an API key you can edit.",
    updateFailed: "Try again shortly.",
    revokeTargetMissing: "Couldn't find the API key to delete.",
    revokeNotFound: "Couldn't find an API key you can delete.",
    revokeFailed: "Couldn't delete the API key. Try again shortly.",
    unknownRequest: "We couldn't verify the request.",
    invalidInput: "Check what you entered.",
  },
});

/** The application screens: the list, the new application form and one application. */
export const applicationMessages = defineMessages({
  ko: {
    listTitle: "애플리케이션",
    newTitle: "새 애플리케이션",
    detailTitle: "애플리케이션",
    heading: "애플리케이션",
    newApplication: "새 애플리케이션",
    loadFailed: "애플리케이션 목록을 불러오지 못했어요.",
    empty: "애플리케이션이 없어요",
    myApplications: "내 애플리케이션",
    createdTitle: "애플리케이션을 만들었어요",
    secretOnlyNow: "Client Secret은 지금만 확인할 수 있어요.",
    oauthGuide: "OAuth 문서",
    done: "확인했어요",
    name: "이름",
    redirectUriLabel: (number: number) => `Redirect URI ${number}`,
    removeRedirectUri: (number: number) => `Redirect URI ${number} 삭제`,
    addUri: "주소 추가",
    cancel: "취소",
    creating: "만드는 중...",
    create: "만들기",
    copy: "복사하기",
    credentials: "인증 정보",
    onlyNow: "지금만 확인할 수 있어요.",
    secretIssued: (date: string) => `${date} 발급`,
    regenerate: "재발급",
    regenerating: "재발급 중...",
    confirmRegenerate: "Client Secret 재발급 확인",
    regenerateDescription: "새 Client Secret을 발급하면 이전 secret은 바로 사용할 수 없어요.",
    settings: "설정",
    saved: "변경사항을 저장했어요.",
    save: "저장",
    deleteApplication: "애플리케이션 삭제",
    confirmDelete: "애플리케이션 삭제 확인",
    deleteDescription: "삭제하면 연결된 모든 사용자의 연결이 해제돼요.",
    deleting: "삭제 중...",
    remove: "삭제",
  },
  en: {
    listTitle: "Applications",
    newTitle: "New Application",
    detailTitle: "Application",
    heading: "Applications",
    newApplication: "New application",
    loadFailed: "Couldn't load your applications.",
    empty: "No applications yet",
    myApplications: "My applications",
    createdTitle: "Application created",
    secretOnlyNow: "You can only see the client secret now.",
    oauthGuide: "OAuth guide",
    done: "Done",
    name: "Name",
    redirectUriLabel: (number: number) => `Redirect URI ${number}`,
    removeRedirectUri: (number: number) => `Remove redirect URI ${number}`,
    addUri: "Add URI",
    cancel: "Cancel",
    creating: "Creating...",
    create: "Create",
    copy: "Copy",
    credentials: "Credentials",
    onlyNow: "You can only see it now.",
    secretIssued: (date: string) => `Issued ${date}`,
    regenerate: "Regenerate",
    regenerating: "Regenerating...",
    confirmRegenerate: "Confirm client secret regeneration",
    regenerateDescription: "A new client secret stops the old one from working right away.",
    settings: "Settings",
    saved: "Changes saved.",
    save: "Save",
    deleteApplication: "Delete application",
    confirmDelete: "Confirm application deletion",
    deleteDescription: "Deleting it disconnects every user who connected it.",
    deleting: "Deleting...",
    remove: "Delete",
  },
});

/** What the application screens' actions answer when they refuse or fail. */
export const applicationActionMessages = defineMessages({
  ko: {
    checkRequest: "요청 내용을 확인해주세요.",
    unknownRequest: "요청을 확인할 수 없어요.",
    createFailed: "애플리케이션을 만들지 못했어요. 잠시 후 다시 시도해주세요.",
    saveFailed: "변경사항을 저장하지 못했어요. 잠시 후 다시 시도해주세요.",
    regenerateFailed: "Client Secret을 재발급하지 못했어요. 잠시 후 다시 시도해주세요.",
    deleteFailed: "애플리케이션을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
  },
  en: {
    checkRequest: "Check the request.",
    unknownRequest: "We couldn't verify the request.",
    createFailed: "Couldn't create the application. Try again shortly.",
    saveFailed: "Couldn't save your changes. Try again shortly.",
    regenerateFailed: "Couldn't regenerate the client secret. Try again shortly.",
    deleteFailed: "Couldn't delete the application. Try again shortly.",
  },
});

/** The English of each reason an application's input is refused; the Korean text comes with the error itself. */
export const applicationInputErrorsInEnglish = {
  name_length: "Enter a name of 1 to 80 characters.",
  redirect_uri_count: "Register 1 to 5 redirect URIs.",
  redirect_uri_invalid: "Enter an HTTPS URL or a localhost HTTP URL. Fragments are not allowed.",
  redirect_uri_duplicate: "The same redirect URI can't be registered more than once.",
  scope_unknown: "Check the permissions.",
  scope_required: "Select at least one permission.",
} as const satisfies Record<OAuthApplicationInputReason, string>;

/** The English of the permissions; the Korean text is in `~/domain`. Each says what its scope allows. */
const SCOPE_NAMES_IN_ENGLISH: Record<ApiScope, string> = {
  profile: "Profile",
  "account:read": "Read MolluLog Account Data",
  "account:write": "Write MolluLog Account Data",
  "goals:read": "Read Growth Goals",
  "goals:write": "Write Growth Goals",
  "students:read": "Read Students",
  "students:write": "Write Students",
};

type ScopeResource = ApiScopeResource["resource"];

const SCOPE_RESOURCES_IN_ENGLISH: Record<
  ScopeResource,
  { label: string; description: string; readWrite: string | null }
> = {
  profile: { label: "Profile", description: "Nickname · profile student", readWrite: null },
  account: {
    label: "MolluLog Account Data",
    description: "Recruited students, and the resources and furniture you own",
    readWrite: "Read & Write MolluLog Account Data",
  },
  goals: {
    label: "Growth Goals",
    description: "Student growth goals, Relationship Rank goals, gift plans",
    readWrite: "Read & Write Growth Goals",
  },
  students: {
    label: "Students",
    description: "Recruitment status, growth, Relationship Rank",
    readWrite: "Read & Write Students",
  },
};

export type DeveloperScopeText = {
  names: ApiDeveloperScopeNames;
  /** The data a row of the permission table covers, and what is in it. */
  resource: (resource: ApiScopeResource) => { label: string; description: string };
};

const developerScopeText: Record<SiteLanguage, DeveloperScopeText> = {
  ko: { names: KOREAN_SCOPE_NAMES, resource: ({ label, description }) => ({ label, description }) },
  en: {
    names: {
      read: (scope) => SCOPE_NAMES_IN_ENGLISH[scope],
      readWrite: (resource) => SCOPE_RESOURCES_IN_ENGLISH[resource].readWrite,
    },
    resource: ({ resource }) => SCOPE_RESOURCES_IN_ENGLISH[resource],
  },
};

export function getDeveloperScopeText(language: SiteLanguage): DeveloperScopeText {
  return developerScopeText[language];
}
