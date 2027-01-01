import {
  API_SCOPE_REGISTRY,
  type ApiDeveloperScopeNames,
  type ApiScope,
  type ApiScopeResource,
  KOREAN_SCOPE_NAMES,
} from "~/domain/mollulog-api-spec";
import type { SiteLanguage } from "~/lib/site-language";
import {
  SCOPE_NAMES_JA,
  SCOPE_RESOURCES_JA,
  USER_SCOPE_DESCRIPTIONS_JA,
  USER_SCOPE_LABELS_JA,
} from "./api-scope-ja";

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

// What a user is told an app may do, on the screens of connected apps and the change history.
const USER_SCOPE_LABELS_IN_ENGLISH: Record<ApiScope, string> = {
  profile: "View profile",
  "account:read": "View MolluLog account data",
  "account:write": "View and change MolluLog account data",
  "goals:read": "View growth goals",
  "goals:write": "View and change growth goals",
  "students:read": "View recruited students",
  "students:write": "View and change recruited students",
};

// What each scope covers, on the page where a user allows an app.
const USER_SCOPE_DESCRIPTIONS_IN_ENGLISH: Record<ApiScope, string> = {
  profile: "Username · profile student",
  "account:read": "Recruited students, owned resources and furniture",
  "account:write": "Adding and removing recruited students, growth, Relationship Rank, owned resources and furniture",
  "goals:read": "Student growth goals, Relationship Rank goals, gift plans",
  "goals:write": "Student growth goals, Relationship Rank goals, gift plans",
  "students:read": "Recruitment status, growth, Relationship Rank",
  "students:write": "Adding and removing recruited students, growth, Relationship Rank",
};

type ScopeResource = ApiScopeResource["resource"];

const SCOPE_RESOURCES_IN_ENGLISH: Record<
  ScopeResource,
  { label: string; description: string; readWrite: string | null }
> = {
  profile: { label: "Profile", description: "Username · profile student", readWrite: null },
  account: {
    label: "MolluLog Account Data",
    description: "Recruited students, owned resources and furniture",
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

export type ApiScopeText = {
  names: ApiDeveloperScopeNames;
  /** What a user is told a scope allows. */
  userLabel: (scope: ApiScope) => string;
  /** What a user is told a scope covers. */
  userDescription: (scope: ApiScope) => string;
  /** The data a row of the permission table covers, and what is in it. */
  resource: (resource: ApiScopeResource) => { label: string; description: string };
};

const apiScopeText: Record<SiteLanguage, ApiScopeText> = {
  ko: {
    names: KOREAN_SCOPE_NAMES,
    userLabel: (scope) => API_SCOPE_REGISTRY[scope].userLabel,
    userDescription: (scope) => API_SCOPE_REGISTRY[scope].description,
    resource: ({ label, description }) => ({ label, description }),
  },
  en: {
    names: {
      read: (scope) => SCOPE_NAMES_IN_ENGLISH[scope],
      readWrite: (resource) => SCOPE_RESOURCES_IN_ENGLISH[resource].readWrite,
    },
    userLabel: (scope) => USER_SCOPE_LABELS_IN_ENGLISH[scope],
    userDescription: (scope) => USER_SCOPE_DESCRIPTIONS_IN_ENGLISH[scope],
    resource: ({ resource }) => SCOPE_RESOURCES_IN_ENGLISH[resource],
  },
  ja: {
    names: {
      read: (scope) => SCOPE_NAMES_JA[scope],
      readWrite: (resource) => SCOPE_RESOURCES_JA[resource].readWrite,
    },
    userLabel: (scope) => USER_SCOPE_LABELS_JA[scope],
    userDescription: (scope) => USER_SCOPE_DESCRIPTIONS_JA[scope],
    resource: ({ resource }) => SCOPE_RESOURCES_JA[resource],
  },
};

export function getApiScopeText(language: SiteLanguage): ApiScopeText {
  return apiScopeText[language];
}
