/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoutesStub } from "react-router";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

import { API_GAME_VALUES } from "~/domain/mollulog-api-game-values";
import { API_DOCS_ANCHORS, API_GUIDE_COPY, API_ROUTE_GROUP_ANCHORS, getApiRouteAnchor } from "~/domain/mollulog-api-guide";
import {
  API_MAX_REQUEST_SIZE_TEXT,
  API_PUBLIC_ERROR_CODES,
  API_PUBLIC_ERRORS,
  API_ROUTE_GROUPS,
  API_ROUTES,
  API_EX_SKILL_MAX_LEVEL_NOTE,
  API_STUDENT_STATE_FIELD_SPECS,
  createApiErrorDocsUrl,
} from "~/domain/mollulog-api-spec";
import { getApiSchemaFields } from "~/domain/mollulog-api-schemas";
import DevelopersLayout from "~/routes/developers";
import { pickCurrentTocId, tocPassLine } from "~/routes/developers._components/ApiDocsToc";
import DevelopersDocs, { loader } from "~/routes/developers.docs";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

const siteHost = "https://dev.example.ts.net";

/** The anchors the routes had when they were first published; a link someone saved must keep working. */
const PUBLISHED_ROUTE_ANCHORS = [
  "get-students",
  "get-items",
  "get-equipment",
  "get-furniture",
  "get-me",
  "get-me-students",
  "get-me-students-studentuid",
  "post-me-students",
  "patch-me-students-studentuid",
  "delete-me-students-studentuid",
  "get-me-items",
  "patch-me-items",
  "get-me-equipment",
  "patch-me-equipment",
  "get-me-furniture",
  "patch-me-furniture",
  "get-goals-students",
  "patch-goals-students-studentuid",
  "delete-goals-students-studentuid",
  "get-goals-gifts",
  "put-goals-gifts-studentuid",
];

const SECTION_ANCHORS = [
  "guide",
  "agent",
  "connection",
  "api",
  "game-data",
  "account-data",
  "goals",
  "common",
  "errors",
  "limits",
  "paging",
];

function docsLoaderData() {
  return loader({
    request: new Request("http://127.0.0.1:8789/developers/docs"),
    context: { cloudflare: { env: { API_HOST: "api.mollulog.net", HOST: siteHost } } },
  } as never);
}

function docsRoutes(canManageApplications: boolean) {
  const loaderData = docsLoaderData();
  const RoutesStub = createRoutesStub([
    {
      id: "developers",
      path: "/developers",
      loader: () => ({ canManageApplications }),
      Component: DevelopersLayout,
      children: [{ id: "developers-docs", path: "docs", loader: () => loaderData, Component: DevelopersDocs }],
    },
  ]);
  const hydrationData = {
    loaderData: { developers: { canManageApplications }, "developers-docs": loaderData },
  };
  return { RoutesStub, hydrationData };
}

/** The server-rendered page, as a browser without JavaScript receives it. */
function renderDocsMarkup(canManageApplications = false) {
  const { RoutesStub, hydrationData } = docsRoutes(canManageApplications);
  return renderToStaticMarkup(
    createElement(RoutesStub, { initialEntries: ["/developers/docs"], hydrationData }),
  );
}

function parse(markup: string) {
  const container = document.createElement("div");
  container.innerHTML = markup;
  return container;
}

function renderDocsDom(canManageApplications = false) {
  return parse(renderDocsMarkup(canManageApplications));
}

function docsMain(root: HTMLElement) {
  const main = root.querySelector<HTMLElement>(".v2-main");
  if (!main) throw new Error("The docs page has no main column.");
  return main;
}

function text(element: Element) {
  return (element.textContent ?? "").replace(/\s+/g, " ");
}

function ownHeadingText(heading: Element) {
  return (heading.childNodes[0]?.textContent ?? "").trim();
}

function collectStringLeaves(value: unknown, path: string): Array<{ path: string; value: string }> {
  if (typeof value === "string") return [{ path, value }];
  if (Array.isArray(value)) {
    return value.flatMap((child, index) => collectStringLeaves(child, `${path}[${index}]`));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => collectStringLeaves(child, `${path}.${key}`));
  }
  return [];
}

function valueListCodes(details: Element) {
  return Array.from(details.querySelectorAll("dl dt code"), (code) => code.textContent);
}

describe("developers API documentation page", () => {
  it.each([
    [undefined, "http://127.0.0.1:8789"],
    ["staging-api.example.com", "https://staging-api.example.com"],
  ] as const)("uses the API host or the local request origin when API_HOST is %s", (apiHost, origin) => {
    const result = loader({
      request: new Request("http://127.0.0.1:8789/developers/docs"),
      context: { cloudflare: { env: { API_HOST: apiHost, HOST: "https://dev.example.ts.net" } } },
    } as never);

    expect(result).toEqual({
      siteHost: "https://dev.example.ts.net",
      urls: {
        origin,
        baseUrl: `${origin}/v1`,
        llmsUrl: `${origin}/llms.txt`,
        llmsFullUrl: `${origin}/llms-full.txt`,
        openApiUrl: `${origin}/v1/openapi.json`,
      },
    });
  });

  it("renders the agent entry point, document links, connection rows, and scope table", () => {
    const main = docsMain(renderDocsDom());
    const content = text(main);

    expect(content).toContain("코딩 에이전트로 연동하기");
    expect(content).toContain("프롬프트 예시");
    expect(content).toContain(
      "https://api.mollulog.net/llms.txt 를 읽고, 블루 아카이브 데이터 관리 서비스인 몰루로그 API에 대해 파악해주세요. 개발중인 도구와 어떻게 연동할 수 있을지 검토 후 제안해주세요.",
    );
    for (const url of [
      "https://api.mollulog.net/llms-full.txt",
      "https://api.mollulog.net/llms.txt",
      "https://api.mollulog.net/v1/openapi.json",
    ]) {
      const link = main.querySelector<HTMLAnchorElement>(`a[href="${url}"]`);
      expect(link?.target).toBe("_blank");
      expect(link?.querySelector("code")?.textContent).toBe(url);
    }
    for (const label of ["llms-full.txt 주소 복사", "llms.txt 주소 복사", "OpenAPI 주소 복사", "Base URL 복사", "인증 헤더 복사"]) {
      expect(main.querySelector(`button[aria-label="${label}"]`)).not.toBeNull();
    }
    expect(content).toContain("https://api.mollulog.net/v1");
    expect(content).toContain("Authorization: Bearer <API 키 또는 액세스 토큰>");

    // The old #oauth link lands on the authorization header row.
    const authorization = main.querySelector(`#${API_DOCS_ANCHORS.authorization}`);
    expect(authorization?.textContent).toContain("Authorization: Bearer");
    expect(authorization?.className).toContain("target:bg-v2-highlight");

    const scopeTable = main.querySelector('section[aria-label="권한"] table');
    expect(Array.from(scopeTable?.querySelectorAll("thead th") ?? [], (th) => th.textContent)).toEqual([
      "권한 id",
      "이름",
      "쓰는 경로 그룹",
    ]);
    const scopeIds = Array.from(scopeTable?.querySelectorAll("tbody tr td:first-child code") ?? [], (code) => code.textContent);
    expect(scopeIds).toEqual(["profile", "account:read", "account:write", "goals:read", "goals:write"]);

    const headings = Array.from(main.querySelectorAll("h2, h3, h4"), (heading) => `${heading.tagName[1]}:${ownHeadingText(heading)}`);
    expect(headings).toEqual([
      "2:API 문서",
      "3:API 연동 가이드",
      "4:코딩 에이전트로 연동하기",
      "4:연결과 인증",
      "3:API 목록",
      "4:게임 데이터",
      "4:몰루로그 계정 데이터",
      "4:육성 목표",
      "3:공통 사항",
      "4:오류",
      "4:제한과 규칙",
      "4:페이지네이션",
    ]);
  });

  it("renders every route in the fixed order with its scopes, parameters, examples, and response fields", () => {
    const main = docsMain(renderDocsDom());

    expect(API_ROUTE_GROUPS.flatMap((group) => group.routeIds)).toEqual(API_ROUTES.map((route) => route.id));
    for (const route of API_ROUTES) {
      const card = main.querySelector(`#${getApiRouteAnchor(route)}`);
      if (!card) throw new Error(`${route.method} ${route.path} has no card.`);
      const content = text(card);
      expect(card.querySelector("summary")?.textContent).toContain(route.displayPath);
      expect(card.querySelector("summary")?.textContent).toContain(route.summary);
      expect(content).toContain(API_GUIDE_COPY.endpoint.requiredScopes);
      expect(content).toContain(API_GUIDE_COPY.endpoint.requestExample);
      expect(content).toContain(API_GUIDE_COPY.endpoint.responseFields);
      expect(card.textContent).toContain(JSON.stringify(route.responseExample.body, null, 2));
      expect(card.querySelector(`button[aria-label="${route.method} ${route.path} 링크 복사"]`)).not.toBeNull();
      // No error area on a route card: route-specific errors are described in the common error table.
      expect(card.querySelector('a[href^="#error-"]')).toBeNull();
      expect(content).not.toContain("오류");
    }
    for (const field of Object.keys(API_STUDENT_STATE_FIELD_SPECS)) expect(text(main)).toContain(field);

    const registration = main.querySelector("#post-me-students");
    const registrationParameters = registration?.querySelector('section[aria-label="파라미터"] table');
    expect(Array.from(registrationParameters?.querySelectorAll("thead th") ?? [], (th) => th.textContent)).toEqual([
      "이름",
      "위치",
      "타입",
      "필수",
      "설명",
    ]);
    const tierRow = Array.from(registrationParameters?.querySelectorAll("tbody tr") ?? []).find(
      (row) => row.querySelector("td code")?.textContent === "tier",
    );
    expect(tierRow && text(tierRow)).toContain("필수");
    expect(text(registration as Element)).toContain("studentUid, tier, weaponTier는 필수입니다.");
    expect(text(registration as Element)).toContain("결과 상태가 규칙에 맞지 않으면 요청 전체를 거부합니다.");

    expect(text(main.querySelector("#get-students") as Element)).toContain("없음");
    expect(text(main.querySelector("#delete-me-students-studentuid") as Element)).toContain(
      "모집 등록, 현재 성장도, 인연·경험치를 삭제합니다.",
    );
    expect(main.querySelector("#delete-me-students-studentuid")?.textContent).toContain(
      "\n  --url 'https://api.mollulog.net/v1/me/students/10000'",
    );
  });

  it("gives every route a stable anchor and opens routes by default without JavaScript", () => {
    const main = docsMain(renderDocsDom());

    expect(API_ROUTES.map(getApiRouteAnchor)).toEqual(PUBLISHED_ROUTE_ANCHORS);
    for (const anchor of PUBLISHED_ROUTE_ANCHORS) {
      const card = main.querySelector(`section#${anchor}`);
      expect(card).not.toBeNull();
      expect(card?.hasAttribute("data-toc-target")).toBe(true);
      expect(card?.className).toContain("@min-[48rem]/page-available:scroll-mt-4");
      expect(card?.className).toContain("var(--mobile-header-height,0px)");
      expect(card?.className).toContain("target:outline-v2-accent");
      expect(card?.querySelector(":scope > details")?.hasAttribute("open")).toBe(true);
    }
    expect(main.querySelectorAll("details[open]")).toHaveLength(PUBLISHED_ROUTE_ANCHORS.length);
    const allIds = Array.from(main.querySelectorAll("[id]"), (element) => element.id);
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it("lists every section and route in a table of contents navigation", () => {
    const root = renderDocsDom();
    const navigations = Array.from(root.querySelectorAll('nav[aria-label="목차"]'));

    // One beside Main (Aside) and one stacked above it; CSS shows one of them per layout.
    expect(navigations).toHaveLength(2);
    for (const navigation of navigations) {
      const targets = Array.from(navigation.querySelectorAll("a"), (link) => link.getAttribute("href"));
      for (const anchor of [...SECTION_ANCHORS, ...PUBLISHED_ROUTE_ANCHORS]) expect(targets).toContain(`#${anchor}`);
      expect(targets).toHaveLength(SECTION_ANCHORS.length + PUBLISHED_ROUTE_ANCHORS.length);
      for (const target of targets) expect(root.querySelector(target as string)).not.toBeNull();
    }
    const stacked = root.querySelector("details.v2-stacked-only");
    expect(stacked?.querySelector("summary")?.textContent).toContain("목차");
    expect(stacked?.querySelector('nav[aria-label="목차"]')).not.toBeNull();
    expect(Object.values(API_ROUTE_GROUP_ANCHORS)).toEqual(["game-data", "account-data", "goals"]);
  });

  it("shows game data values inside their field rows, with no top-level value table", () => {
    const main = docsMain(renderDocsDom());
    const valueLists = Array.from(main.querySelectorAll("details.group\\/values"));

    expect(valueLists.length).toBeGreaterThan(0);
    for (const details of valueLists) {
      expect(details.closest("td")).not.toBeNull();
      expect(details.closest("section[data-toc-target][id]")?.id).toMatch(
        new RegExp(`^(${PUBLISHED_ROUTE_ANCHORS.join("|")})$`),
      );
      expect(details.hasAttribute("open")).toBe(false);
    }
    const listed = valueLists.map(valueListCodes);
    for (const [kind, values] of Object.entries(API_GAME_VALUES)) {
      expect({ kind, listed: listed.some((codes) => JSON.stringify(codes) === JSON.stringify(Object.keys(values))) }).toEqual({ kind, listed: true });
    }
    for (const [kind, values] of Object.entries(API_GAME_VALUES)) {
      for (const [value, meaning] of Object.entries(values)) {
        if (meaning !== value) expect(text(main)).toContain(meaning);
      }
    }

    // The 보유 아이템·장비 routes carry no fixed-value field.
    for (const anchor of ["get-me-items", "patch-me-items", "get-me-equipment", "patch-me-equipment"]) {
      expect(main.querySelectorAll(`#${anchor} details.group\\/values`)).toHaveLength(0);
    }

    const headingTexts = Array.from(main.querySelectorAll("h3, h4, h5"), ownHeadingText);
    for (const removed of ["게임 데이터 값", "값", "학생 상태 필드"]) expect(headingTexts).not.toContain(removed);
    for (const table of Array.from(main.querySelectorAll("table"))) {
      expect(Array.from(table.querySelectorAll("thead th"), (th) => th.textContent)).not.toEqual(["종류", "값"]);
    }
  });

  it("folds nested response fields and long response examples with native details", () => {
    const main = docsMain(renderDocsDom());
    const students = main.querySelector("#get-students") as Element;

    const nested = Array.from(students.querySelectorAll("details.group\\/children"));
    expect(nested.length).toBeGreaterThan(0);
    for (const details of nested) {
      expect(details.hasAttribute("open")).toBe(false);
      expect(details.querySelector("summary")?.textContent).toContain("하위 필드");
    }
    const folded = students.querySelector("details.group\\/code");
    expect(folded?.hasAttribute("open")).toBe(false);
    expect(folded?.querySelector("summary")?.textContent).toContain("펼치기");
    expect(folded?.querySelector("pre")?.textContent).toBe(
      JSON.stringify(API_ROUTES.find((route) => route.id === "findStudents")?.responseExample.body, null, 2),
    );
    // A short response is shown as is.
    expect(main.querySelector("#get-me details.group\\/code")).toBeNull();
    // No line count next to the fold.
    expect(folded?.querySelector("summary")?.textContent).not.toMatch(/\d+\s*줄/);
  });

  it("keeps horizontally scrollable tables and code reachable by keyboard with a sticky first column", () => {
    const main = docsMain(renderDocsDom());

    const tableRegions = Array.from(main.querySelectorAll("section[aria-label]")).filter((region) =>
      region.querySelector(":scope > table"),
    );
    expect(tableRegions.length).toBeGreaterThan(PUBLISHED_ROUTE_ANCHORS.length);
    for (const region of tableRegions) {
      expect(region.getAttribute("tabindex")).toBe("0");
      expect(region.className).toContain("overflow-x-auto");
    }
    for (const pre of Array.from(main.querySelectorAll("pre"))) expect(pre.getAttribute("tabindex")).toBe("0");
    const parameterHeader = main.querySelector('#post-me-students section[aria-label="파라미터"] thead th');
    expect(parameterHeader?.className).toContain("sticky left-0");
    const firstCell = main.querySelector('#post-me-students section[aria-label="파라미터"] tbody td');
    expect(firstCell?.className).toContain("sticky left-0");
  });

  it("renders every public error with an anchor, and every API error docs URL lands on its row", () => {
    const main = docsMain(renderDocsDom());

    for (const [code, error] of Object.entries(API_PUBLIC_ERRORS)) {
      const row = main.querySelector(`tr#error-${code}`);
      expect(row).not.toBeNull();
      expect(text(row as Element)).toContain(code);
      expect(text(row as Element)).toContain(error.title);
      expect(text(row as Element)).toContain(error.description);
      expect(row?.className).toContain("@min-[48rem]/page-available:scroll-mt-4");
      expect(row?.querySelector("td")?.className).toContain("group-target/error:bg-v2-highlight");
    }
    expect(main.querySelectorAll('[id^="error-"]')).toHaveLength(API_PUBLIC_ERROR_CODES.length);
    for (const code of API_PUBLIC_ERROR_CODES) {
      const docsUrl = new URL(createApiErrorDocsUrl(siteHost, code));
      expect(docsUrl.pathname).toBe("/developers/docs");
      expect(main.querySelector(`tr${docsUrl.hash}`)).not.toBeNull();
    }
    const status400 = main.querySelector("#error-invalid_request th[scope='rowgroup']");
    expect(status400?.textContent).toBe("400");

    // Route-specific errors name the routes and conditions where they happen.
    const notRecruited = main.querySelector("#error-student_not_recruited") as Element;
    expect(text(notRecruited)).toContain("등록하지 않은 학생 UID로 요청한 경우");
    expect(notRecruited.querySelector('a[href="#get-me-students-studentuid"]')).not.toBeNull();
    expect(notRecruited.querySelector('a[href="#patch-me-students-studentuid"]')).not.toBeNull();
    const alreadyRecruited = main.querySelector("#error-student_already_recruited") as Element;
    expect(alreadyRecruited.querySelector('a[href="#post-me-students"]')).not.toBeNull();

    const errors = main.querySelector("#errors") as Element;
    expect(errors.textContent).toContain(`"docs": "${siteHost}/developers/docs#error-invalid_request"`);
    expect(errors.textContent).toContain('"fields": [{ "field": "level", "message": "1부터 90 사이여야 해요." }],');
  });

  it("names pagination, lists the paged routes, and drops the rules removed from the page", () => {
    const main = docsMain(renderDocsDom());
    const content = text(main);

    const paging = main.querySelector("#paging") as Element;
    expect(paging.querySelector("h4")?.textContent).toBe("페이지네이션");
    expect(text(paging)).toContain("nextCursor");
    expect(paging.querySelector('a[href="#get-me-students"]')).not.toBeNull();
    const limits = text(main.querySelector("#limits") as Element);
    expect(limits).toContain("읽기 한도");
    expect(limits).toContain("쓰기 한도");
    expect(limits).toContain("키 유효 기간");

    for (const removed of [
      "If-None-Match",
      "조건부 요청",
      "304",
      API_MAX_REQUEST_SIZE_TEXT,
      "요청 크기",
      "재시도",
      "같은 요청을 다시 보내면",
      "페이지 나누기",
    ]) {
      expect({ removed, found: content.includes(removed) }).toEqual({ removed, found: false });
    }
  });

  it("shows no OAuth guide, no link to it, and no 준비중 in the docs content", () => {
    for (const canManageApplications of [false, true]) {
      const main = docsMain(renderDocsDom(canManageApplications));
      const content = text(main);
      const hrefs = Array.from(main.querySelectorAll("a"), (link) => link.getAttribute("href") ?? "");

      expect(content).not.toContain("준비중");
      expect(content).not.toContain("OAuth 연동");
      expect(content).not.toContain("몰루로그 계정으로 로그인");
      expect(content).not.toContain("OAuth 애플리케이션");
      expect(content).not.toContain("인증 방식");
      expect(content).not.toContain("토큰 URL");
      expect(hrefs.filter((href) => href.includes("oauth-guide") || href.includes("/developers/applications"))).toEqual(
        [],
      );
    }
  });

  it("renders the same docs content for a signed-out viewer and an application manager", () => {
    const signedOut = renderDocsDom(false);
    const manager = renderDocsDom(true);

    expect(docsMain(signedOut).innerHTML).toBe(docsMain(manager).innerHTML);
    // Only the screen tab differs: disabled with "준비중" for viewers who cannot manage applications.
    expect(text(signedOut.querySelector('nav[aria-label="화면 탐색"]') as Element)).toContain("준비중");
    expect(manager.querySelector('nav[aria-label="화면 탐색"] a[href="/developers/applications"]')).not.toBeNull();
  });

  it("requires Hangul in Korean API copy", () => {
    const main = docsMain(renderDocsDom());
    const content = text(main);
    const requiredStrings = [
      ...collectStringLeaves(API_GUIDE_COPY, "API_GUIDE_COPY"),
      ...Object.entries(API_PUBLIC_ERRORS).flatMap(([code, error]) => [
        { path: `API_PUBLIC_ERRORS.${code}.title`, value: error.title },
        { path: `API_PUBLIC_ERRORS.${code}.description`, value: error.description },
      ]),
      ...API_ROUTES.map((route) => ({ path: `API_ROUTES.${route.id}.summary`, value: route.summary })),
    ];
    const routeNotes = Object.entries(API_GUIDE_COPY.routeGuides).flatMap(([routeId, notes]) =>
      notes.map((value, index) => ({ path: `API_GUIDE_COPY.routeGuides.${routeId}[${index}]`, value })),
    );
    const koreanPageCopy = [
      { path: "API_GUIDE_COPY.pageTitle", value: API_GUIDE_COPY.pageTitle },
      ...Object.entries(API_GUIDE_COPY.groups).map(([key, value]) => ({ path: `API_GUIDE_COPY.groups.${key}`, value })),
      ...Object.entries(API_GUIDE_COPY.sections).map(([key, value]) => ({
        path: `API_GUIDE_COPY.sections.${key}`,
        value,
      })),
      { path: "API_GUIDE_COPY.toc", value: API_GUIDE_COPY.toc },
      { path: "API_GUIDE_COPY.agentPromptLabel", value: API_GUIDE_COPY.agentPromptLabel },
      { path: "API_GUIDE_COPY.agentPromptTemplate", value: API_GUIDE_COPY.agentPromptTemplate },
      ...API_GUIDE_COPY.documentLinks.flatMap(({ key, label, copyLabel }) => [
        ...(key === "openApi" ? [] : [{ path: `API_GUIDE_COPY.documentLinks.${key}.label`, value: label }]),
        { path: `API_GUIDE_COPY.documentLinks.${key}.copyLabel`, value: copyLabel },
      ]),
      { path: "API_GUIDE_COPY.connection.authorization", value: API_GUIDE_COPY.connection.authorization },
      { path: "API_GUIDE_COPY.connection.baseUrlCopyLabel", value: API_GUIDE_COPY.connection.baseUrlCopyLabel },
      {
        path: "API_GUIDE_COPY.connection.authorizationCopyLabel",
        value: API_GUIDE_COPY.connection.authorizationCopyLabel,
      },
      ...API_GUIDE_COPY.scopeTable.columns
        .filter((value) => value !== "권한 id")
        .map((value, index) => ({ path: `API_GUIDE_COPY.scopeTable.columns[${index}]`, value })),
      ...Object.entries(API_GUIDE_COPY.endpoint)
        .filter(([, value]) => typeof value === "string")
        .map(([key, value]) => ({ path: `API_GUIDE_COPY.endpoint.${key}`, value: value as string })),
      ...API_GUIDE_COPY.parameterTable.columns.map((value, index) => ({
        path: `API_GUIDE_COPY.parameterTable.columns[${index}]`,
        value,
      })),
      ...Object.entries(API_GUIDE_COPY.parameterTable.locations).map(([key, value]) => ({
        path: `API_GUIDE_COPY.parameterTable.locations.${key}`,
        value,
      })),
      { path: "API_GUIDE_COPY.parameterTable.required", value: API_GUIDE_COPY.parameterTable.required },
      { path: "API_GUIDE_COPY.parameterTable.optional", value: API_GUIDE_COPY.parameterTable.optional },
      ...API_GUIDE_COPY.fieldTable.columns.map((value, index) => ({
        path: `API_GUIDE_COPY.fieldTable.columns[${index}]`,
        value,
      })),
      { path: "API_GUIDE_COPY.fieldTable.range", value: API_GUIDE_COPY.fieldTable.range },
      { path: "API_GUIDE_COPY.llmsFieldTable.nullAllowed", value: API_GUIDE_COPY.llmsFieldTable.nullAllowed },
      { path: "API_GUIDE_COPY.llmsFieldTable.nullForbidden", value: API_GUIDE_COPY.llmsFieldTable.nullForbidden },
      ...API_GUIDE_COPY.fieldGroups.flatMap((group, index) => [
        { path: `API_GUIDE_COPY.fieldGroups[${index}].meaning`, value: group.meaning },
        ...("detail" in group ? [{ path: `API_GUIDE_COPY.fieldGroups[${index}].detail`, value: group.detail }] : []),
      ]),
      ...API_GUIDE_COPY.pageFieldRules.map((value, index) => ({
        path: `API_GUIDE_COPY.pageFieldRules[${index}]`,
        value,
      })),
      ...API_GUIDE_COPY.pageLimits.flatMap(({ label, value }, index) => [
        { path: `API_GUIDE_COPY.pageLimits[${index}].label`, value: label },
        { path: `API_GUIDE_COPY.pageLimits[${index}].value`, value },
      ]),
      ...API_GUIDE_COPY.errorTable.columns.map((value, index) => ({
        path: `API_GUIDE_COPY.errorTable.columns[${index}]`,
        value,
      })),
      { path: "API_GUIDE_COPY.errorExampleLabel", value: API_GUIDE_COPY.errorExampleLabel },
      { path: "API_GUIDE_COPY.errorExample.message", value: API_GUIDE_COPY.errorExample.message },
      ...API_GUIDE_COPY.errorExample.fields.map(({ message }, index) => ({
        path: `API_GUIDE_COPY.errorExample.fields[${index}].message`,
        value: message,
      })),
    ];
    const requiredKoreanCopy = [
      ...Object.entries(API_PUBLIC_ERRORS).flatMap(([code, error]) => [
        { path: `API_PUBLIC_ERRORS.${code}.title`, value: error.title },
        { path: `API_PUBLIC_ERRORS.${code}.description`, value: error.description },
      ]),
      ...API_ROUTES.flatMap((route) => [
        { path: `API_ROUTES.${route.id}.summary`, value: route.summary },
        ...route.parameters.map((parameter, index) => ({
          path: `API_ROUTES.${route.id}.parameters[${index}].description`,
          value: parameter.description,
        })),
      ]),
      ...routeNotes,
      ...koreanPageCopy,
    ];

    for (const { path, value } of requiredStrings) {
      expect(typeof value).toBe("string");
      expect(value.trim().length).toBeGreaterThan(0);
      expect(path.length).toBeGreaterThan(0);
    }
    const copyMissingHangul = requiredKoreanCopy.filter(({ value }) => !/[가-힣]/.test(value)).map(({ path }) => path);
    expect(copyMissingHangul).toEqual([]);
    for (const route of API_ROUTES) expect(content).toContain(route.summary);
    for (const { value } of routeNotes) expect(content).toContain(value.replace(/`/g, ""));
    for (const field of Object.values(API_STUDENT_STATE_FIELD_SPECS)) expect(content).toContain(field.meaning);
    expect(API_GUIDE_COPY.pageFieldRules).toEqual(["결과 상태가 규칙에 맞지 않으면 요청 전체를 거부합니다."]);
  });
});

function rowNamed(scope: Element | null | undefined, name: string) {
  return Array.from(scope?.querySelectorAll("tr") ?? []).find((row) => row.querySelector("td code")?.textContent === name);
}

/** The pinned offset of the stacked layout, with the tabs' row height until PageToolbar reports theirs. */
const STACKED_STICKY_OFFSET = "var(--v2-toolbar-sticky-height,var(--spacing-v2-row-min))";

describe("developers API documentation review fixes", () => {
  it("explains the per-student EX cap once in each current and goal field row", () => {
    const main = docsMain(renderDocsDom());
    for (const id of ["patch-me-students-studentuid", "patch-goals-students-studentuid"]) {
      const rows = Array.from(main.querySelectorAll(`#${id} tr`)).filter((row) =>
        row.querySelector("td code")?.textContent?.endsWith("skillEx"),
      );
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(row.textContent?.split(API_EX_SKILL_MAX_LEVEL_NOTE)).toHaveLength(2);
    }
  });

  it("sizes a scrolling field table so the whole description shows beside the sticky name column", () => {
    const card = docsMain(renderDocsDom()).querySelector("#post-me-students");
    for (const [label, breakpoint] of [
      ["파라미터", "24.5rem"],
      ["응답 필드", "26.25rem"],
    ] as const) {
      const region = card?.querySelector(`section[aria-label="${label}"]`);
      expect(region?.className).toContain("@container/table");
      const table = region?.querySelector(":scope > table");
      expect(table?.className).toContain(`@max-[${breakpoint}]/table:min-w-0`);
      const columns = Array.from(table?.querySelectorAll(":scope > colgroup > col") ?? [], (col) => col.className);
      expect(columns[0]).toContain(`@max-[${breakpoint}]/table:w-34`);
      expect(columns.at(-1)).toContain(`@max-[${breakpoint}]/table:w-[calc(100cqw-8.5rem)]`);
    }
  });

  it("pins the stacked table of contents and anchored blocks below the screen tabs without scripts", () => {
    const root = renderDocsDom();
    expect(root.querySelector("details.v2-stacked-only")?.className).toContain(`top-[${STACKED_STICKY_OFFSET}]`);
    for (const id of ["oauth", "post-me-students", "error-student_not_recruited"]) {
      expect(root.querySelector(`#${id}`)?.className).toContain(STACKED_STICKY_OFFSET);
    }
  });

  it("marks the block the reader jumped to when blocks side by side share a top", () => {
    const targets = [
      { id: "guide", top: -40, bottom: 600 },
      { id: "agent", top: 16, bottom: 500 },
      { id: "connection", top: 16, bottom: 600 },
      { id: "api", top: 700, bottom: 9000 },
    ];
    const line = tocPassLine(16, 900);
    expect(pickCurrentTocId({ targets, line, viewportHeight: 900, hash: { tocId: "agent", top: 16 } })).toBe("agent");
    expect(pickCurrentTocId({ targets, line, viewportHeight: 900, hash: { tocId: "connection", top: 16 } })).toBe(
      "connection",
    );
  });

  it("counts a block as reached once an anchor jump lands it below the pinned rows of a short viewport", () => {
    // 667×375: header, tabs and the table-of-contents row pin 138px; an anchor jump leaves the card at 138.
    const line = tocPassLine(138, 375);
    expect(line).toBeGreaterThan(138);
    const targets = [
      { id: "get-me-students-studentuid", top: -400, bottom: 120 },
      { id: "post-me-students", top: 138, bottom: 2000 },
      { id: "patch-me-students-studentuid", top: 2010, bottom: 4000 },
    ];
    expect(
      pickCurrentTocId({ targets, line, viewportHeight: 375, hash: { tocId: "post-me-students", top: 138 } }),
    ).toBe("post-me-students");
  });

  it("keeps the errors block current when an error row is opened directly near the end of the page", () => {
    const targets = [
      { id: "common", top: -700, bottom: 760 },
      { id: "errors", top: -660, bottom: 520 },
      { id: "limits", top: 552, bottom: 704 },
      { id: "paging", top: 552, bottom: 760 },
    ];
    const hash = { tocId: "errors", top: 16 };
    expect(pickCurrentTocId({ targets, line: tocPassLine(16, 900), viewportHeight: 900, hash })).toBe("errors");
    // Without a jumped-to block in view, the end of the page is the last block.
    expect(pickCurrentTocId({ targets, line: tocPassLine(16, 900), viewportHeight: 900, hash: null })).toBe("paging");
  });

  it("documents one success response with the current state for recruiting and changing a student", () => {
    const main = docsMain(renderDocsDom());
    for (const id of ["registerRecruitedStudent", "patchRecruitedStudent"] as const) {
      const route = API_ROUTES.find((candidate) => candidate.id === id);
      expect(route?.responseSchema).toBe("RecruitedStudentResponse");
      const body = route?.responseExample.body as Record<string, unknown>;
      expect(Object.keys(body)).toEqual(getApiSchemaFields("RecruitedStudentResponse").map((field) => field.name));
      const card = main.querySelector(`#${getApiRouteAnchor(route as (typeof API_ROUTES)[number])}`);
      expect(card?.querySelectorAll('section[aria-label="응답 필드"]')).toHaveLength(1);
      expect(rowNamed(card?.querySelector('section[aria-label="응답 필드"]'), "bondExp")).toBeDefined();
      expect(text(card as Element)).not.toContain("권한이 없으면");
    }
    // A new record keeps what the request sent and leaves the rest empty.
    const registration = API_ROUTES.find((route) => route.id === "registerRecruitedStudent");
    expect(registration?.responseExample.body).toMatchObject({ studentUid: "10000", tier: 5, weaponTier: 0, level: 90, bond: null });
  });

  it("gives every response example exactly the fields its schema lists", () => {
    for (const route of API_ROUTES) {
      const fields = getApiSchemaFields(route.responseSchema).filter((field) => field.parentPath === null);
      const keys = Object.keys(route.responseExample.body as Record<string, unknown>);
      for (const field of fields.filter((candidate) => candidate.required)) expect([route.id, keys]).toEqual([route.id, expect.arrayContaining([field.name])]);
      for (const key of keys) expect([route.id, fields.map((field) => field.name)]).toEqual([route.id, expect.arrayContaining([key])]);
    }
  });

  it("says a UID lookup cannot be combined with limit and cursor on each game data route that takes uids", () => {
    const main = docsMain(renderDocsDom());
    const uidRoutes = API_ROUTES.filter((route) => route.parameters.some((parameter) => parameter.name === "uids"));
    expect(uidRoutes.map((route) => route.path)).toEqual(["/items", "/equipment", "/furniture"]);
    for (const route of uidRoutes) {
      const row = rowNamed(main.querySelector(`#${getApiRouteAnchor(route)} section[aria-label="파라미터"]`), "uids");
      expect(row && text(row)).toContain("limit·cursor와 함께 보낼 수 없음");
    }
    // Student search has no uids; its query pages with limit and cursor.
    expect(API_ROUTES.find((route) => route.id === "findStudents")?.parameters.map((parameter) => parameter.name)).toEqual([
      "query",
      "limit",
      "cursor",
    ]);
  });

  it("says a goal's tier and weapon tier are both null or both set, in both goal responses", () => {
    const main = docsMain(renderDocsDom());
    for (const [anchor, prefix] of [
      ["get-goals-students", "goals[]."],
      ["patch-goals-students-studentuid", ""],
    ] as const) {
      const table = main.querySelector(`#${anchor} section[aria-label="응답 필드"]`);
      expect(text(rowNamed(table, `${prefix}tier`) as Element)).toContain("weaponTier와 둘 다 null이거나 둘 다 정수");
      expect(text(rowNamed(table, `${prefix}weaponTier`) as Element)).toContain("tier와 둘 다 null이거나 둘 다 정수");
    }
  });
});

describe("developers API documentation page in the browser", () => {
  let clipboardDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    installLayoutTestEnv();
    clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  });

  afterEach(() => {
    if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
    else Reflect.deleteProperty(navigator, "clipboard");
  });

  function renderDocsScreen() {
    const { RoutesStub, hydrationData } = docsRoutes(false);
    return render(<RoutesStub initialEntries={["/developers/docs"]} hydrationData={hydrationData} />);
  }

  function mockClipboard(writeText: (value: string) => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  }

  it("announces a copied route link to screen readers", async () => {
    const writeText = jest.fn((_: string) => Promise.resolve());
    mockClipboard(writeText);
    renderDocsScreen();
    const card = document.getElementById("post-me-students") as HTMLElement;

    await act(async () => {
      fireEvent.click(within(card).getByRole("button", { name: "POST /me/students 링크 복사" }));
    });

    expect(writeText).toHaveBeenCalledWith(`${siteHost}/developers/docs#post-me-students`);
    const live = Array.from(card.querySelectorAll('[aria-live="polite"]'));
    expect(live.map((region) => region.textContent)).toContain("복사됐어요");
    expect(within(card).getByRole("button", { name: "복사됐어요" })).toBeTruthy();
  });

  it("tells the reader to copy by hand when the clipboard refuses", async () => {
    mockClipboard(() => Promise.reject(new Error("denied")));
    renderDocsScreen();
    const card = document.getElementById("post-me-students") as HTMLElement;

    await act(async () => {
      fireEvent.click(within(card).getAllByRole("button", { name: /POST \/me\/students 요청 예시/ })[0]);
    });

    expect(within(card).getByText("복사하지 못했어요. 텍스트를 직접 선택해 복사해주세요.")).toBeTruthy();
  });

  it("opens a folded block that holds the hash target", async () => {
    window.history.replaceState(null, "", "/developers/docs#get-students");
    renderDocsScreen();
    const route = document.querySelector("#get-students > details") as HTMLDetailsElement;
    route.open = false;
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    await act(async () => {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(route.open).toBe(true);
    expect(scrollIntoView).toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });

  it("opens a collapsed route when its table of contents entry is clicked, even when the hash is already there", () => {
    window.history.replaceState(null, "", "/developers/docs#patch-me-items");
    renderDocsScreen();
    const route = document.querySelector("#patch-me-items > details") as HTMLDetailsElement;
    route.open = false;
    const [asideToc] = screen.getAllByRole("navigation", { name: "목차" });

    fireEvent.click(within(asideToc).getByRole("link", { name: /PATCH\s*\/me\/items$/ }));

    expect(route.open).toBe(true);
    window.history.replaceState(null, "", "/");
  });

  it("closes the stacked table of contents after an entry is chosen", () => {
    renderDocsScreen();
    const stacked = document.querySelector("details.v2-stacked-only") as HTMLDetailsElement;
    stacked.open = true;

    fireEvent.click(within(stacked).getByRole("link", { name: /GET\s*\/goals\/gifts$/ }));

    expect(stacked.open).toBe(false);
  });

  it("marks the errors entry current after landing directly on an error row at the end of the page", async () => {
    // Earlier screens of this file stay mounted; ids must be unique for the hash to resolve to this screen. A link
    // clicked in an earlier test still has its hash navigation queued, so let it run before setting this hash.
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 0));
    window.history.replaceState(null, "", "/developers/docs#error-student_not_recruited");
    const boxes: Record<string, [number, number]> = {
      common: [-700, 760],
      errors: [-660, 520],
      limits: [552, 704],
      paging: [552, 760],
      "error-student_not_recruited": [16, 120],
    };
    const original = Element.prototype.getBoundingClientRect;
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const [top, bottom] = boxes[this.id] ?? [-5000, -4000];
      return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON() {} } as DOMRect;
    };
    Element.prototype.scrollIntoView = jest.fn();
    try {
      renderDocsScreen();
      await act(async () => {
        document.dispatchEvent(new Event("scroll"));
        await new Promise((resolve) => setTimeout(resolve, 80));
      });
      const [asideToc] = screen.getAllByRole("navigation", { name: "목차" });
      const current = within(asideToc).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "location");
      expect(current.map((link) => link.getAttribute("href"))).toEqual(["#errors"]);
    } finally {
      Element.prototype.getBoundingClientRect = original;
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
      window.history.replaceState(null, "", "/");
    }
  });

  it("renders the Aside table of contents only on the docs screen", () => {
    renderDocsScreen();
    const navigations = screen.getAllByRole("navigation", { name: "목차" });
    expect(navigations.length).toBe(2);
    for (const navigation of navigations) {
      expect(within(navigation).getByRole("link", { name: /POST\s*\/me\/students$/ })).toBeTruthy();
    }
  });
});
