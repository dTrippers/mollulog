import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { API_GAME_VALUES, type ApiGameValueKind } from "~/domain/mollulog-api-game-values";
import {
  API_GUIDE_COPY,
  API_GUIDE_FULL,
  API_OAUTH_GUIDE,
  type ApiRouteGroupId,
  type ApiRouteId,
  getApiEndpointGuide,
  getApiStudentStateFieldNotes,
  routeTakesStudentState,
} from "~/domain/mollulog-api-guide";
import {
  API_CREDENTIAL_PLACEHOLDER,
  API_PUBLIC_ERRORS,
  API_ROUTE_GROUPS,
  type ApiPublicErrorCode,
  type ApiRouteParameter,
  type ApiRouteSpec,
  type ApiStudentStateField,
} from "~/domain/mollulog-api-spec";
import type { SiteLanguage } from "~/lib/site-language";
import {
  API_ERROR_CONDITIONS_ENGLISH,
  API_ERRORS_ENGLISH,
  API_FIELD_DESCRIPTIONS_ENGLISH,
  API_GAME_VALUES_ENGLISH,
  API_GUIDE_ENGLISH,
  API_OAUTH_GUIDE_ENGLISH,
  API_PAGE_FIELD_RULES_ENGLISH,
  API_PARAMETER_DESCRIPTIONS_ENGLISH,
  API_ROUTE_GROUP_TITLES_ENGLISH,
  API_ROUTE_NOTES_ENGLISH,
  API_ROUTE_SUMMARIES_ENGLISH,
  API_STATE_NOTE_WORDS_ENGLISH,
} from "./api-docs-english";
import {
  API_ERROR_CONDITIONS_JAPANESE,
  API_ERRORS_JAPANESE,
  API_FIELD_DESCRIPTIONS_JAPANESE,
  API_GAME_VALUES_JAPANESE,
  API_GUIDE_JAPANESE,
  API_OAUTH_GUIDE_JAPANESE,
  API_PAGE_FIELD_RULES_JAPANESE,
  API_PARAMETER_DESCRIPTIONS_JAPANESE,
  API_ROUTE_GROUP_TITLES_JAPANESE,
  API_ROUTE_NOTES_JAPANESE,
  API_ROUTE_SUMMARIES_JAPANESE,
  API_STATE_NOTE_WORDS_JAPANESE,
} from "./api-docs-japanese";

type NoteRoute = Parameters<typeof getApiStudentStateFieldNotes>[0];

/** The same shape as `Value` with the literal types of the Korean constants opened up, so another language fits it. */
type Widened<Value> = Value extends string
  ? string
  : Value extends (...parameters: infer Parameters) => infer Result
    ? (...parameters: Parameters) => Result
    : Value extends readonly (infer Item)[]
      ? readonly Widened<Item>[]
      : { readonly [Key in keyof Value]: Widened<Value[Key]> };

type CopySection =
  | "groups"
  | "connection"
  | "scopeTable"
  | "endpoint"
  | "parameterTable"
  | "fieldTable"
  | "errorTable"
  | "pageLimits";

/** What the developer screens write about the API. */
export type ApiDocsText = {
  [Section in CopySection]: Widened<(typeof API_GUIDE_COPY)[Section]>;
} & {
  pageTitle: string;
  /** Stands in the request examples for the key or token the caller fills in. */
  credential: string;
  documentLinks: readonly {
    key: (typeof API_GUIDE_COPY.documentLinks)[number]["key"];
    label: string;
    copyLabel: string;
  }[];
  sections: Record<"agent" | "connection" | "scopes" | "oauth" | "errors" | "limits" | "paging", string>;
  toc: string;
  agentPromptLabel: string;
  agentPromptTemplate: string;
  errorExampleLabel: string;
  cursorAndLimit: readonly string[];
  oauthGuide: Widened<Omit<typeof API_OAUTH_GUIDE, "authorizationRequest" | "tokenRequest">>;
  groupTitle: (group: ApiRouteGroupId) => string;
  routeSummary: (route: ApiRouteSpec) => string;
  /** What a route does beyond its summary, one sentence per line. */
  routeNotes: (route: ApiRouteSpec) => readonly string[];
  parameterDescription: (route: ApiRouteSpec, parameter: ApiRouteParameter) => string;
  /** The next three take the Korean text that the schemas and error table of `~/domain` carry. */
  fieldDescription: (korean: string) => string;
  valueMeaning: (korean: string) => string;
  errorCondition: (korean: string) => string;
  errorTitle: (code: ApiPublicErrorCode) => string;
  errorDescription: (code: ApiPublicErrorCode) => string;
  stateFieldNotes: (route: NoteRoute, field: ApiStudentStateField, kind: "body" | "response") => string[];
  codeRegionLabel: (label: string) => string;
};

const koreanText: ApiDocsText = {
  credential: API_CREDENTIAL_PLACEHOLDER,
  pageTitle: API_GUIDE_COPY.pageTitle,
  groups: API_GUIDE_COPY.groups,
  sections: API_GUIDE_COPY.sections,
  toc: API_GUIDE_COPY.toc,
  agentPromptLabel: API_GUIDE_COPY.agentPromptLabel,
  agentPromptTemplate: API_GUIDE_COPY.agentPromptTemplate,
  documentLinks: API_GUIDE_COPY.documentLinks,
  connection: API_GUIDE_COPY.connection,
  scopeTable: API_GUIDE_COPY.scopeTable,
  endpoint: API_GUIDE_COPY.endpoint,
  parameterTable: API_GUIDE_COPY.parameterTable,
  fieldTable: API_GUIDE_COPY.fieldTable,
  errorTable: API_GUIDE_COPY.errorTable,
  errorExampleLabel: API_GUIDE_COPY.errorExampleLabel,
  pageLimits: API_GUIDE_COPY.pageLimits,
  cursorAndLimit: API_GUIDE_FULL.cursorAndLimit,
  oauthGuide: API_OAUTH_GUIDE,
  groupTitle: (group) => API_ROUTE_GROUPS.find((candidate) => candidate.id === group)?.title ?? group,
  routeSummary: (route) => route.summary,
  routeNotes: (route) => [
    ...getApiEndpointGuide(route.id as ApiRouteId),
    ...(routeTakesStudentState(route) ? API_GUIDE_COPY.pageFieldRules : []),
  ],
  parameterDescription: (_route, parameter) => parameter.description,
  fieldDescription: (korean) => korean,
  valueMeaning: (korean) => korean,
  errorCondition: (korean) => korean,
  errorTitle: (code) => API_PUBLIC_ERRORS[code].title,
  errorDescription: (code) => API_PUBLIC_ERRORS[code].description,
  stateFieldNotes: (route, field, kind) => getApiStudentStateFieldNotes(route, field, kind),
  codeRegionLabel: (label) => `${label} 코드`,
};

const UID_RESOURCES: Partial<Record<string, "item" | "equipment" | "furniture">> = {
  listItems: "item",
  listEquipment: "equipment",
  listFurniture: "furniture",
};

type TranslatedDocs = {
  credential: string;
  codeRegionLabel: (label: string) => string;
  gameValues: typeof API_GAME_VALUES_ENGLISH | typeof API_GAME_VALUES_JAPANESE;
  guide: typeof API_GUIDE_ENGLISH | typeof API_GUIDE_JAPANESE;
  oauthGuide: typeof API_OAUTH_GUIDE_ENGLISH | typeof API_OAUTH_GUIDE_JAPANESE;
  groupTitles: typeof API_ROUTE_GROUP_TITLES_ENGLISH | typeof API_ROUTE_GROUP_TITLES_JAPANESE;
  routeSummaries: typeof API_ROUTE_SUMMARIES_ENGLISH | typeof API_ROUTE_SUMMARIES_JAPANESE;
  routeNotes: typeof API_ROUTE_NOTES_ENGLISH | typeof API_ROUTE_NOTES_JAPANESE;
  pageFieldRules: typeof API_PAGE_FIELD_RULES_ENGLISH | typeof API_PAGE_FIELD_RULES_JAPANESE;
  parameterDescriptions: typeof API_PARAMETER_DESCRIPTIONS_ENGLISH | typeof API_PARAMETER_DESCRIPTIONS_JAPANESE;
  fieldDescriptions: typeof API_FIELD_DESCRIPTIONS_ENGLISH | typeof API_FIELD_DESCRIPTIONS_JAPANESE;
  errorConditions: typeof API_ERROR_CONDITIONS_ENGLISH | typeof API_ERROR_CONDITIONS_JAPANESE;
  errors: typeof API_ERRORS_ENGLISH | typeof API_ERRORS_JAPANESE;
  stateNoteWords: typeof API_STATE_NOTE_WORDS_ENGLISH | typeof API_STATE_NOTE_WORDS_JAPANESE;
};

// The meaning of a game value is found by its Korean text, which the field tables carry.
const gameValueMeanings = (values: TranslatedDocs["gameValues"]): Readonly<Record<string, string>> => Object.fromEntries(
  (Object.keys(API_GAME_VALUES) as ApiGameValueKind[]).flatMap((kind) =>
    Object.entries<string>(API_GAME_VALUES[kind]).map(([value, korean]) => [
      korean,
      (values[kind] as Record<string, string>)[value],
    ]),
  ),
);

// A description without a translation keeps its Korean text, which the screen marks as Korean; a test lists none.
function translatedText(texts: TranslatedDocs): ApiDocsText {
  const meanings = gameValueMeanings(texts.gameValues);
  return {
  credential: texts.credential,
  ...texts.guide,
  connection: {
    ...texts.guide.connection,
    authorizationValue: `Authorization: Bearer ${texts.credential}`,
  },
  oauthGuide: texts.oauthGuide,
  groupTitle: (group) => texts.groupTitles[group],
  routeSummary: (route) => texts.routeSummaries[route.id as ApiRouteId],
  routeNotes: (route) => [
    ...texts.routeNotes[route.id as ApiRouteId],
    ...(routeTakesStudentState(route) ? texts.pageFieldRules : []),
  ],
  parameterDescription: (route, parameter) => {
    const resource = UID_RESOURCES[route.id];
    if (parameter.name === "uids") {
      return resource ? texts.parameterDescriptions.uids(resource) : parameter.description;
    }
    const key = parameter.name as Exclude<keyof typeof texts.parameterDescriptions, "uids">;
    return texts.parameterDescriptions[key] ?? parameter.description;
  },
  fieldDescription: (korean) => texts.fieldDescriptions[korean] ?? korean,
  valueMeaning: (korean) => meanings[korean] ?? korean,
  errorCondition: (korean) => texts.errorConditions[korean] ?? korean,
  errorTitle: (code) => texts.errors[code].title,
  errorDescription: (code) => texts.errors[code].description,
  stateFieldNotes: (route, field, kind) =>
    getApiStudentStateFieldNotes(route, field, kind, texts.stateNoteWords),
  codeRegionLabel: texts.codeRegionLabel,
  };
}

const API_DOCS_TEXT: Record<SiteLanguage, ApiDocsText> = {
  ko: koreanText,
  en: translatedText({
    credential: "<API key or access token>",
    codeRegionLabel: (label) => `${label} code`,
    gameValues: API_GAME_VALUES_ENGLISH,
    guide: API_GUIDE_ENGLISH,
    oauthGuide: API_OAUTH_GUIDE_ENGLISH,
    groupTitles: API_ROUTE_GROUP_TITLES_ENGLISH,
    routeSummaries: API_ROUTE_SUMMARIES_ENGLISH,
    routeNotes: API_ROUTE_NOTES_ENGLISH,
    pageFieldRules: API_PAGE_FIELD_RULES_ENGLISH,
    parameterDescriptions: API_PARAMETER_DESCRIPTIONS_ENGLISH,
    fieldDescriptions: API_FIELD_DESCRIPTIONS_ENGLISH,
    errorConditions: API_ERROR_CONDITIONS_ENGLISH,
    errors: API_ERRORS_ENGLISH,
    stateNoteWords: API_STATE_NOTE_WORDS_ENGLISH,
  }),
  ja: translatedText({
    credential: "<APIキーまたはアクセストークン>",
    codeRegionLabel: (label) => `${label}のコード`,
    gameValues: API_GAME_VALUES_JAPANESE,
    guide: API_GUIDE_JAPANESE,
    oauthGuide: API_OAUTH_GUIDE_JAPANESE,
    groupTitles: API_ROUTE_GROUP_TITLES_JAPANESE,
    routeSummaries: API_ROUTE_SUMMARIES_JAPANESE,
    routeNotes: API_ROUTE_NOTES_JAPANESE,
    pageFieldRules: API_PAGE_FIELD_RULES_JAPANESE,
    parameterDescriptions: API_PARAMETER_DESCRIPTIONS_JAPANESE,
    fieldDescriptions: API_FIELD_DESCRIPTIONS_JAPANESE,
    errorConditions: API_ERROR_CONDITIONS_JAPANESE,
    errors: API_ERRORS_JAPANESE,
    stateNoteWords: API_STATE_NOTE_WORDS_JAPANESE,
  }),
};

export function getApiDocsText(language: SiteLanguage): ApiDocsText {
  return API_DOCS_TEXT[language];
}

export function useApiDocsText(): ApiDocsText {
  return getApiDocsText(useSiteLanguage());
}
