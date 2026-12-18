/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRoutesStub, Outlet } from "react-router";
import { V2Page } from "~/components/v2/layout/V2Page";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";

jest.mock("~/routes/developers._components/requireOAuthAppManager", () => ({
  requireOAuthAppManager: jest.fn(),
}));

import DeveloperApplications from "~/routes/developers.applications._index";
import DeveloperApplicationDetail from "~/routes/developers.applications.$uid";
import NewDeveloperApplication from "~/routes/developers.applications.new";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

const application = {
  uid: "app-uid",
  name: "Roster Tool",
  clientId: "mllg_oc_0123456789abcdef0123456789abcdef",
  redirectUris: ["https://tool.example/callback"],
  scopes: ["profile" as const],
  updatedAt: "2026-10-21T00:00:00.000Z",
  clientSecretIssuedAt: "2026-10-20T00:00:00.000Z",
};

function DeveloperShell() {
  return (
    <V2Page width="wide">
      <Outlet />
    </V2Page>
  );
}

const oauth = {
  authorizeUrl: "https://mollulog.net/oauth/authorize",
  tokenUrl: "https://api.mollulog.net/oauth/token",
  expiresIn: 31536000,
};

function renderApplicationsList(
  applications = [
    { uid: "one", name: "Roster Tool", scopes: ["profile"] },
    { uid: "two", name: "Student Viewer", scopes: ["students:read"] },
  ],
  loadError = false,
) {
  const RoutesStub = createRoutesStub([
    {
      id: "developers",
      path: "/developers",
      Component: DeveloperShell,
      children: [
        {
          id: "applications",
          path: "applications",
          loader: () => ({ applications, loadError, oauth }),
          Component: DeveloperApplications,
        },
      ],
    },
  ]);
  return render(
    <RoutesStub
      initialEntries={["/developers/applications"]}
      hydrationData={{
        loaderData: {
          applications: {
            applications,
            loadError,
            oauth,
          },
        },
      }}
    />,
  );
}

function renderNewApplication(
  actionData?: unknown,
  existingApplications: { uid: string; name: string; scopes: string[] }[] = [],
) {
  const RoutesStub = createRoutesStub([
    {
      id: "developers",
      path: "/developers",
      Component: DeveloperShell,
      children: [
        {
          id: "new-application",
          path: "applications/new",
          loader: () => ({ applications: existingApplications, loadError: false }),
          Component: NewDeveloperApplication,
        },
      ],
    },
  ]);
  return render(
    <RoutesStub
      initialEntries={["/developers/applications/new"]}
      hydrationData={{
        loaderData: { "new-application": { applications: existingApplications, loadError: false } },
        ...(actionData ? { actionData: { "new-application": actionData } } : {}),
      }}
    />,
  );
}

function renderApplicationDetail(actionData?: unknown, timeZone = "UTC") {
  const RoutesStub = createRoutesStub([
    {
      id: "developers",
      path: "/developers",
      Component: DeveloperShell,
      children: [
        {
          id: "application-detail",
          path: "applications/:uid",
          loader: () => ({ application }),
          Component: DeveloperApplicationDetail,
        },
      ],
    },
  ]);
  const hydrationData = {
    loaderData: { "application-detail": { application } },
    ...(actionData ? { actionData: { "application-detail": actionData } } : {}),
  };
  return render(
    <TimeZoneProvider timeZone={timeZone}>
      <RoutesStub initialEntries={["/developers/applications/app-uid"]} hydrationData={hydrationData} />
    </TimeZoneProvider>,
  );
}

beforeEach(() => {
  installLayoutTestEnv();
});

describe("developer application screens", () => {
  it("renders compact application rows without dividers or bold names", () => {
    renderApplicationsList();
    const list = screen.getByRole("navigation", { name: "내 애플리케이션" }).querySelector("ul");
    const row = screen.getByRole("link", { name: /Roster Tool/ });

    expect(list?.className).not.toContain("divide-y");
    expect(within(row).getByText("Roster Tool").className).not.toContain("font-semibold");
  });

  it("sizes the empty application state by its content and padding", () => {
    renderApplicationsList([]);

    const emptyState = screen.getByRole("heading", { name: "애플리케이션이 없어요" }).parentElement;
    expect(emptyState?.className).not.toContain("min-h-48");
    expect(emptyState?.className).toContain("py-8");
  });

  it.each([
    ["a list", [{ uid: "one", name: "Roster Tool", scopes: ["profile"] }], false],
    ["no applications", [], false],
    ["a load failure", [], true],
  ] as const)("shows the OAuth guide below the application list with %s", (_, applications, loadError) => {
    renderApplicationsList(
      applications.map((application) => ({ ...application, scopes: [...application.scopes] })),
      loadError,
    );

    const guide = screen.getByRole("region", { name: "OAuth 연동" });
    expect(guide.id).toBe("oauth-guide");
    expect(guide.className).toContain("@min-[48rem]/page-available:scroll-mt-4");
    expect(within(guide).getByRole("heading", { name: "몰루로그 계정으로 로그인", level: 3 })).toBeTruthy();
    expect(within(guide).getByText(oauth.authorizeUrl)).toBeTruthy();
    expect(within(guide).getByText(oauth.tokenUrl)).toBeTruthy();
    expect(within(guide).getByRole("button", { name: "인증 URL 복사하기" })).toBeTruthy();
    expect(within(guide).getByRole("button", { name: "토큰 URL 복사하기" })).toBeTruthy();
    const authorization = within(guide).getByRole("region", { name: "인증 요청 예시 코드" }).textContent ?? "";
    expect(authorization).toContain(`${oauth.authorizeUrl}?response_type=code`);
    expect(authorization).toContain("&scope=profile%20account%3Awrite");
    expect(authorization).not.toContain("students");
    expect(within(guide).getByRole("region", { name: "토큰 요청 예시 코드" }).textContent).toContain(
      `curl -X POST ${oauth.tokenUrl}`,
    );
    const tokenResponse = JSON.parse(within(guide).getByRole("region", { name: "토큰 응답 코드" }).textContent ?? "");
    expect(tokenResponse).toEqual({
      access_token: "<ACCESS_TOKEN>",
      token_type: "Bearer",
      expires_in: oauth.expiresIn,
      scope: "profile account:read account:write",
    });
    for (const rule of [
      "Redirect URI는 등록한 주소와 정확히 일치해야 합니다.",
      "PKCE는 선택 사항이며 S256만 지원합니다.",
    ]) {
      expect(guide.textContent?.replace(/\s+/g, " ")).toContain(rule);
    }

    const list = screen.queryByRole("navigation", { name: "내 애플리케이션" });
    const empty = screen.queryByRole("heading", { name: "애플리케이션이 없어요" });
    const failure = screen.queryByRole("alert");
    expect([Boolean(list), Boolean(empty), Boolean(failure)]).toEqual([
      applications.length > 0 && !loadError,
      applications.length === 0 && !loadError,
      loadError,
    ]);
    if (failure) expect(failure.textContent).toBe("애플리케이션 목록을 불러오지 못했어요.");
    const state = list ?? empty ?? failure;
    expect(state && state.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("links the created application card to the OAuth guide on the applications screen", () => {
    renderNewApplication({
      ok: true,
      uid: "created-app",
      name: "New Tool",
      clientId: "mllg_oc_created",
      clientSecret: "mllg_os_created",
      scopes: ["profile"],
    });

    const createdCard = screen.getByRole("region", { name: "애플리케이션을 만들었어요" });
    expect(within(createdCard).getByRole("link", { name: "OAuth 문서" }).getAttribute("href")).toBe(
      "/developers/applications#oauth-guide",
    );
  });

  it("links the application credentials to the OAuth guide on the applications screen", () => {
    renderApplicationDetail();

    const credentials = screen.getByRole("region", { name: "인증 정보" });
    expect(within(credentials).getByRole("link", { name: "OAuth 문서" }).getAttribute("href")).toBe(
      "/developers/applications#oauth-guide",
    );
  });

  it("allows typing into the new application Redirect URI input", () => {
    renderNewApplication();
    const input = screen.getByLabelText("Redirect URI 1") as HTMLInputElement;
    const addButton = screen.getByRole("button", { name: "주소 추가" });

    fireEvent.change(input, { target: { value: "https://tool.example/updated" } });

    expect(input.value).toBe("https://tool.example/updated");
    expect(addButton.className).toContain("px-0");
    expect(addButton.className).not.toContain("px-3");
  });

  it("paints each application permission cell background instead of the row", () => {
    renderNewApplication();

    const rows = screen.getByRole("table").querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3);

    rows.forEach((row) => {
      expect(row.classList.contains("bg-v2-inset")).toBe(false);
      const cells = row.querySelectorAll("th, td");
      expect(cells).toHaveLength(3);
      cells.forEach((cell) => expect(cell.classList.contains("bg-v2-inset")).toBe(true));
    });
  });

  it("keeps the applications header and list around the created credentials card", () => {
    renderNewApplication(
      {
        ok: true,
        uid: "created-app",
        name: "New Tool",
        clientId: "mllg_oc_created",
        clientSecret: "mllg_os_created",
        scopes: ["profile"],
      },
      [{ uid: "existing-app", name: "Existing Tool", scopes: ["students:read"] }],
    );

    expect(screen.getByRole("heading", { name: "애플리케이션", level: 2 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "새 애플리케이션" }).hasAttribute("disabled")).toBe(true);
    const createdCard = screen.getByRole("region", { name: "애플리케이션을 만들었어요" });
    expect(within(createdCard).getByRole("heading", { name: "애플리케이션을 만들었어요", level: 3 })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "내 애플리케이션" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Existing Tool/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /New Tool/ })).toBeTruthy();

    for (const label of ["Client ID", "Client Secret"]) {
      const field = within(createdCard).getByLabelText(label) as HTMLInputElement;
      expect(field.className).toContain("bg-v2-surface");
      expect(field.className).toContain("font-mono");
      expect(within(createdCard).getByRole("button", { name: `${label} 복사하기` }).className).toContain("bg-v2-inset");
    }
  });

  it("allows typing into the application detail Redirect URI input", () => {
    renderApplicationDetail();
    const input = screen.getByLabelText("Redirect URI 1") as HTMLInputElement;
    const addButton = screen.getByRole("button", { name: "주소 추가" });

    fireEvent.change(input, { target: { value: "https://tool.example/updated" } });

    expect(input.value).toBe("https://tool.example/updated");
    expect(addButton.className).toContain("px-0");
    expect(addButton.className).not.toContain("px-3");
  });

  it("shows a regenerated secret in place of the issued date and regenerate button", () => {
    renderApplicationDetail({
      ok: true,
      intent: "rotate",
      clientSecret: "mllg_os_revealed-once",
      issuedAt: "2026-10-22T00:00:00.000Z",
    });

    expect((screen.getByLabelText("Client Secret") as HTMLInputElement).value).toBe("mllg_os_revealed-once");
    expect(screen.getByText("지금만 확인할 수 있어요.")).toBeTruthy();
    expect(screen.queryByText("2026/10/22 발급")).toBeNull();
    expect(screen.queryByRole("button", { name: "재발급" })).toBeNull();
    expect((screen.getByLabelText("Client Secret") as HTMLInputElement).className).toContain("bg-v2-surface");
    expect(screen.getByRole("button", { name: "Client Secret 복사하기" }).className).toContain("bg-v2-inset");
  });

  it("formats the client secret issue date in the display time zone", () => {
    renderApplicationDetail(undefined, "America/Los_Angeles");

    expect(screen.getByText("2026/10/19 발급")).toBeTruthy();
  });
});
