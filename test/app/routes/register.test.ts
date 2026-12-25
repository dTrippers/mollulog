import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockRedirectTo = jest.fn<(request: Request) => string | null>();

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: async () => ({ id: 1, username: "sensei" }),
  getAuthenticator: jest.fn(),
  getPendingSenseiRegistrationUid: jest.fn(),
  pendingSenseiRegistrationSessionKey: "pending",
  redirectTo: (request: Request) => mockRedirectTo(request),
  sessionStorage: {},
}));
jest.mock("~/components/features/profile", () => ({ ProfileEditor: () => null }));
jest.mock("~/models/auth-identity", () => ({}));
jest.mock("~/models/pending-sensei-registration", () => ({}));
jest.mock("~/models/sensei", () => ({ getSenseiById: async () => ({ username: "sensei" }) }));
jest.mock("~/models/student", () => ({}));

import { loader } from "~/routes/register";

async function signedInRedirect() {
  return (await loader({
    request: new Request("https://mollulog.net/register"),
    params: {},
    context: { cloudflare: { env: {}, ctx: {} } },
  } as never)) as Response;
}

describe("return address after a sign-in", () => {
  beforeEach(() => {
    mockRedirectTo.mockReset();
  });

  it("loads the document again for an English page", async () => {
    mockRedirectTo.mockReturnValue("/en/students");
    const response = await signedInRedirect();

    expect(response.headers.get("Location")).toBe("/en/students");
    expect(response.headers.get("X-Remix-Reload-Document")).toBe("true");
  });

  it("keeps the client navigation for a Korean page and for the profile", async () => {
    mockRedirectTo.mockReturnValue("/students");
    expect((await signedInRedirect()).headers.get("X-Remix-Reload-Document")).toBeNull();

    mockRedirectTo.mockReturnValue(null);
    const response = await signedInRedirect();
    expect(response.headers.get("Location")).toBe("/@sensei");
    expect(response.headers.get("X-Remix-Reload-Document")).toBeNull();
  });
});
