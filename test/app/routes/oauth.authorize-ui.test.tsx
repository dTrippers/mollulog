/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";

jest.mock("~/contexts/SignInProvider", () => ({ useSignIn: () => ({ showSignIn: jest.fn() }) }));
jest.mock("~/auth/authenticator.server", () => ({ getAuthenticator: jest.fn(), sessionStorage: jest.fn() }));

import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import OAuthAuthorize, { meta } from "~/routes/oauth.authorize";

const consent = {
  kind: "consent" as const,
  application: {
    id: 17,
    uid: "app-uid",
    name: "Roster Tool",
    scopes: ["profile" as const],
    ownerUsername: "developer",
  },
  redirectHost: "tool.example",
  redirectUri: "https://tool.example/callback",
  parameters: {
    responseType: "code",
    clientId: "mllg_oc_0123456789abcdef0123456789abcdef",
    redirectUri: "https://tool.example/callback",
    scope: "profile",
    state: "opaque-state",
    codeChallenge: null,
    codeChallengeMethod: null,
    duplicateFields: [],
  },
  scopes: ["profile" as const],
  grantedScopes: [],
  username: "testuser",
  profileStudentId: "arona",
  csrfToken: "csrf-token",
};

describe("OAuth consent form buttons", () => {
  it("submits both consent decisions", () => {
    const RoutesStub = createRoutesStub([
      {
        id: "oauth-authorize",
        path: "/oauth/authorize",
        loader: () => consent,
        Component: OAuthAuthorize,
      },
    ]);

    render(
      <RoutesStub
        initialEntries={["/oauth/authorize"]}
        hydrationData={{ loaderData: { "oauth-authorize": consent } }}
      />,
    );

    expect((screen.getByRole("button", { name: "취소" }) as HTMLButtonElement).type).toBe("submit");
    expect((screen.getByRole("button", { name: "허용하고 연결" }) as HTMLButtonElement).type).toBe("submit");
  });

  it("reads in English at the English address", () => {
    const RoutesStub = createRoutesStub([
      { id: "oauth-authorize", path: "/oauth/authorize", loader: () => consent, Component: OAuthAuthorize },
    ]);
    const { container } = render(
      <SiteLanguageProvider value="en">
        <RoutesStub
          initialEntries={["/oauth/authorize"]}
          hydrationData={{ loaderData: { "oauth-authorize": consent } }}
        />
      </SiteLanguageProvider>,
    );

    expect(screen.getByRole("heading", { name: "Sign in with MolluLog" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Allow and connect" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[가-힣]/);
  });
});

describe("OAuth consent page title", () => {
  it.each([
    ["ko", "몰루로그 계정으로 로그인"],
    ["en", "Sign in with MolluLog"],
  ] as const)("follows the language of the page (%s)", (language, title) => {
    const args = { location: { pathname: "/oauth/authorize" }, matches: [{ id: "root", loaderData: { language } }] };
    expect(meta(args as never)).toContainEqual({ title });
  });
});
