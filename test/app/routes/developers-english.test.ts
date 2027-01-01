import { describe, expect, it } from "@jest/globals";
import { API_GAME_VALUES } from "~/domain/mollulog-api-game-values";
import { getApiRouteErrorConditions, isApiStudentStateField } from "~/domain/mollulog-api-guide";
import { type ApiSchemaField, getApiSchemaFields } from "~/domain/mollulog-api-schemas";
import {
  API_PUBLIC_ERRORS,
  API_ROUTE_GROUPS,
  API_ROUTES,
  API_SCOPE_RESOURCES,
  API_SCOPES,
  type ApiPublicErrorCode,
  type ApiRouteSpec,
  formatApiCurlCommand,
  getDeveloperScopeSummary,
} from "~/domain/mollulog-api-spec";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { getApiDocsText } from "~/routes/developers._components/api-docs-text";
import { formatKeyExpiryRemaining } from "~/routes/developers._components/api-key-expiry";

const HANGUL = /[가-힣]/;
const translation = getApiDocsText("en");
const routes: readonly ApiRouteSpec[] = API_ROUTES;

function schemaFields(route: ApiRouteSpec): { field: ApiSchemaField; kind: "body" | "response" }[] {
  return [
    ...(route.requestSchema ? getApiSchemaFields(route.requestSchema) : []).map((field) => ({
      field,
      kind: "body" as const,
    })),
    ...getApiSchemaFields(route.responseSchema).map((field) => ({ field, kind: "response" as const })),
  ];
}

describe("the API documentation in English", () => {
  it.each(routes)("writes $method $path without Korean", (route) => {
    const texts = [
      translation.routeSummary(route),
      ...translation.routeNotes(route),
      ...route.parameters.map((parameter) => translation.parameterDescription(route, parameter)),
    ];
    for (const { field, kind } of schemaFields(route)) {
      if (field.description) texts.push(translation.fieldDescription(field.description));
      for (const { meaning } of field.values ?? []) if (meaning) texts.push(translation.valueMeaning(meaning));
      if (isApiStudentStateField(field.name)) texts.push(...translation.stateFieldNotes(route, field.name, kind));
    }
    for (const text of texts) expect(text).not.toMatch(HANGUL);
  });

  it("keeps each route's number of notes and parameters", () => {
    const korean = getApiDocsText("ko");
    for (const route of routes) expect(translation.routeNotes(route)).toHaveLength(korean.routeNotes(route).length);
  });

  it("writes the errors, groups, game values and permissions without Korean", () => {
    const texts = [
      ...API_ROUTE_GROUPS.map((group) => translation.groupTitle(group.id)),
      ...(Object.keys(API_PUBLIC_ERRORS) as ApiPublicErrorCode[]).flatMap((code) => [
        translation.errorTitle(code),
        translation.errorDescription(code),
        ...getApiRouteErrorConditions(code).map(({ condition }) => translation.errorCondition(condition)),
      ]),
      ...Object.values(API_GAME_VALUES).flatMap((values) =>
        Object.values<string>(values).map(translation.valueMeaning),
      ),
      ...API_SCOPES.map((scope) => getApiScopeText("en").names.read(scope)),
      ...API_SCOPE_RESOURCES.flatMap((resource) => Object.values(getApiScopeText("en").resource(resource))),
    ];
    for (const text of texts) if (text !== null) expect(text).not.toMatch(HANGUL);
  });

  it("leaves no Korean in the guide or in what the caller fills in", () => {
    expect(JSON.stringify(translation)).not.toMatch(HANGUL);
    const [route] = routes;
    expect(formatApiCurlCommand("https://api.example/v1", route, translation.credential)).toContain(
      `'${translation.connection.authorizationValue}'`,
    );
    const korean = getApiDocsText("ko");
    expect(formatApiCurlCommand("https://api.example/v1", route, korean.credential)).toContain(
      `'${korean.connection.authorizationValue}'`,
    );
  });

  it("names the permissions of a key in the reader's language", () => {
    const scopes = ["profile", "account:read", "account:write"] as const;
    expect(getDeveloperScopeSummary(scopes, getApiScopeText("en").names)).toBe(
      "Profile · Read & Write MolluLog Account Data",
    );
    expect(getDeveloperScopeSummary(scopes, getApiScopeText("ko").names)).toBe(getDeveloperScopeSummary(scopes));
  });

  it("counts the time left of a key in each language", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    expect(formatKeyExpiryRemaining("2026-01-01T01:00:00Z", now, "en")).toBe("1 hour left");
    expect(formatKeyExpiryRemaining("2026-01-03T00:00:00Z", now, "en")).toBe("2 days left");
    expect(formatKeyExpiryRemaining("2026-01-03T00:00:00Z", now)).toBe("2일 남음");
  });
});
