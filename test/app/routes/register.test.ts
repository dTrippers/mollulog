import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGetActiveSensei = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetAuthenticator = jest.fn<(...args: unknown[]) => unknown>();
const mockGetPendingUid = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetSession = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockCommitSession = jest.fn<(...args: unknown[]) => Promise<string>>();
const mockSessionSet = jest.fn();
const mockSessionUnset = jest.fn();
const mockGetSenseiById = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetSenseiByUsername = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetSenseiByAuthIdentity = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockCreateSenseiWithAuthIdentity = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetPendingRegistration = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockDeletePendingRegistration = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetAllStudents = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: (...args: unknown[]) => mockGetActiveSensei(...args),
  getAuthenticator: (...args: unknown[]) => mockGetAuthenticator(...args),
  getPendingSenseiRegistrationUid: (...args: unknown[]) => mockGetPendingUid(...args),
  pendingSenseiRegistrationSessionKey: "pendingRegistration",
  redirectTo: (request: Request) => new URL(request.url).searchParams.get("redirectTo"),
  sessionStorage: (..._args: unknown[]) => ({
    getSession: (...args: unknown[]) => mockGetSession(...args),
    commitSession: (...args: unknown[]) => mockCommitSession(...args),
  }),
}));
jest.mock("~/models/sensei", () => ({
  getSenseiById: (...args: unknown[]) => mockGetSenseiById(...args),
  getSenseiByUsername: (...args: unknown[]) => mockGetSenseiByUsername(...args),
}));
jest.mock("~/models/auth-identity", () => ({
  createSenseiWithAuthIdentity: (...args: unknown[]) => mockCreateSenseiWithAuthIdentity(...args),
  getSenseiByAuthIdentity: (...args: unknown[]) => mockGetSenseiByAuthIdentity(...args),
}));
jest.mock("~/models/pending-sensei-registration", () => ({
  getPendingSenseiRegistration: (...args: unknown[]) => mockGetPendingRegistration(...args),
  deletePendingSenseiRegistration: (...args: unknown[]) => mockDeletePendingRegistration(...args),
}));
jest.mock("~/models/student", () => ({
  getAllStudents: (...args: unknown[]) => mockGetAllStudents(...args),
}));

import { action, loader } from "~/routes/register";

const env = { HYPERDRIVE: { connectionString: "postgres://unused" } } as unknown as Env;
const ctx = {} as ExecutionContext;
const pending = { uid: "pending-1", provider: "google", providerUserId: "google-1" };
const createdSensei = { id: 21, uid: "sensei-21", username: "teacher" };

function args(request: Request) {
  return { request, context: { cloudflare: { env, ctx } }, params: {} } as never;
}

function registerRequest(fields: Record<string, string>, search = "") {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return new Request(`https://mollulog.test/register${search}`, { method: "POST", body: formData });
}

const validFields = { username: "teacher", profileStudentId: "", friendCode: "", bio: "" };

function expectRedirect(result: unknown, location: string) {
  expect(result).toBeInstanceOf(Response);
  expect((result as Response).status).toBe(302);
  expect((result as Response).headers.get("Location")).toBe(location);
  return result as Response;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetActiveSensei.mockResolvedValue(null);
  mockGetAuthenticator.mockReturnValue({ sessionKey: "sensei" });
  mockGetPendingUid.mockResolvedValue("pending-1");
  mockGetPendingRegistration.mockResolvedValue({ ...pending });
  mockGetSession.mockResolvedValue({ set: mockSessionSet, unset: mockSessionUnset });
  mockCommitSession.mockResolvedValue("session=committed");
  mockGetSenseiById.mockResolvedValue(null);
  mockGetSenseiByUsername.mockResolvedValue(null);
  mockGetSenseiByAuthIdentity.mockResolvedValue(null);
  mockCreateSenseiWithAuthIdentity.mockResolvedValue({ sensei: { ...createdSensei } });
  mockDeletePendingRegistration.mockResolvedValue(undefined);
  mockGetAllStudents.mockResolvedValue([]);
});

describe("register loader", () => {
  it("sends a signed-in account to its profile or to the redirect target", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: 3, username: "old" });
    mockGetSenseiById.mockResolvedValue({ id: 3, username: "latest" });

    expectRedirect(await loader(args(new Request("https://mollulog.test/register"))), "/@latest");
    expectRedirect(await loader(args(new Request("https://mollulog.test/register?redirectTo=/futures"))), "/futures");
  });

  it("loads the document again only for a redirect target on the English site", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: 3, username: "old" });
    mockGetSenseiById.mockResolvedValue({ id: 3, username: "latest" });
    const reload = async (search: string) =>
      ((await loader(args(new Request(`https://mollulog.test/register${search}`)))) as Response).headers.get(
        "X-Remix-Reload-Document",
      );

    expect(await reload("?redirectTo=/en/students")).toBe("true");
    expect(await reload("?redirectTo=/students")).toBeNull();
    expect(await reload("")).toBeNull();
  });

  it("sends a visitor without a pending registration to /unauthorized", async () => {
    mockGetPendingRegistration.mockResolvedValue(null);

    expectRedirect(await loader(args(new Request("https://mollulog.test/register"))), "/unauthorized");
  });

  it("returns the sign-up event, the provider and the students in order", async () => {
    mockGetAllStudents.mockResolvedValue([
      { uid: "2", name: "나중", altNames: ["별명"], order: 2, extra: "x" },
      { uid: "1", name: "먼저", altNames: [], order: 1, extra: "x" },
    ]);

    await expect(loader(args(new Request("https://mollulog.test/register")))).resolves.toEqual({
      authEvent: "sign_up",
      authMethod: "google",
      allStudents: [
        { uid: "1", name: "먼저", altNames: [], order: 1 },
        { uid: "2", name: "나중", altNames: ["별명"], order: 2 },
      ],
    });
  });

  it("reports a login when the sign-in is already linked to an account", async () => {
    mockGetSenseiByAuthIdentity.mockResolvedValue({ id: 9, username: "linked" });

    await expect(loader(args(new Request("https://mollulog.test/register")))).resolves.toMatchObject({
      authEvent: "login",
    });
  });
});

describe("register action", () => {
  it("sends a signed-in account away without registering", async () => {
    mockGetActiveSensei.mockResolvedValue({ id: 3, username: "old" });
    mockGetSenseiById.mockResolvedValue({ id: 3, username: "latest" });

    expectRedirect(await action(args(registerRequest(validFields))), "/@latest");
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it("sends a visitor without a pending registration to /unauthorized", async () => {
    mockGetPendingUid.mockResolvedValue(null);

    expectRedirect(await action(args(registerRequest(validFields))), "/unauthorized");
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it.each([
    ["too short", "abc"],
    ["too long", "a".repeat(21)],
    ["with a forbidden character", "teacher!"],
    ["empty", ""],
    ["blank", "   "],
  ])("rejects a nickname that is %s and keeps the entered values", async (_name, username) => {
    const result = await action(args(registerRequest({ ...validFields, username, bio: "안녕하세요" })));

    expect(result).toEqual({
      error: { username: "4~20글자의 영숫자 및 _ 기호만 사용할 수 있어요." },
      values: { username: username.trim(), profileStudentId: "", friendCode: "", bio: "안녕하세요" },
    });
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it("rejects a request without a nickname field instead of reading it as the text null", async () => {
    const formData = new FormData();
    formData.set("bio", "");
    const request = new Request("https://mollulog.test/register", { method: "POST", body: formData });

    await expect(action(args(request))).resolves.toMatchObject({
      error: { username: "4~20글자의 영숫자 및 _ 기호만 사용할 수 있어요." },
    });
  });

  it("rejects a taken nickname with one message", async () => {
    mockGetSenseiByUsername.mockResolvedValue({ id: 5, username: "teacher" });

    await expect(action(args(registerRequest(validFields)))).resolves.toMatchObject({
      error: { username: "이미 사용 중인 닉네임이에요." },
      values: { username: "teacher" },
    });
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it("rejects a self-introduction over 100 characters but accepts exactly 100", async () => {
    await expect(action(args(registerRequest({ ...validFields, bio: "가".repeat(101) })))).resolves.toMatchObject({
      error: { bio: "100글자 이하로 작성해주세요." },
    });
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();

    expectRedirect(await action(args(registerRequest({ ...validFields, bio: "가".repeat(100) }))), "/@teacher");
  });

  it.each([
    "ABCDEFG",
    "ABCDEFGHI",
    "ABCD1234",
    "가나다라마바사아",
  ])("rejects the friend code %s", async (friendCode) => {
    await expect(action(args(registerRequest({ ...validFields, friendCode })))).resolves.toMatchObject({
      error: { friendCode: "친구 코드는 알파벳 8글자예요." },
    });
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it("trims spaces around the nickname, the friend code and the self-introduction before saving", async () => {
    const result = await action(
      args(
        registerRequest({
          username: "  teacher ",
          profileStudentId: "10000",
          friendCode: "ABCDEFGH ",
          bio: "  안녕하세요 \n",
        }),
      ),
    );

    expectRedirect(result, "/@teacher");
    expect(mockGetSenseiByUsername).toHaveBeenCalledWith(env, "teacher", expect.any(Object));
    expect(mockCreateSenseiWithAuthIdentity).toHaveBeenCalledWith(
      env,
      { username: "teacher", profileStudentId: "10000", friendCode: "ABCDEFGH", bio: "안녕하세요" },
      "google",
      "google-1",
      expect.any(Object),
    );
  });

  it("saves the friend code in capitals", async () => {
    await action(args(registerRequest({ ...validFields, friendCode: "abcdefgh" })));

    expect(mockCreateSenseiWithAuthIdentity).toHaveBeenCalledWith(
      env,
      expect.objectContaining({ friendCode: "ABCDEFGH" }),
      "google",
      "google-1",
      expect.any(Object),
    );
  });

  it("saves empty optional values as empty strings, as before", async () => {
    await action(args(registerRequest({ ...validFields, friendCode: "   ", bio: "  " })));

    expect(mockCreateSenseiWithAuthIdentity).toHaveBeenCalledWith(
      env,
      { username: "teacher", profileStudentId: "", friendCode: "", bio: "" },
      "google",
      "google-1",
      expect.any(Object),
    );
  });

  it("passes absent optional fields on as null", async () => {
    await action(args(registerRequest({ username: "teacher" })));

    expect(mockCreateSenseiWithAuthIdentity).toHaveBeenCalledWith(
      env,
      { username: "teacher", profileStudentId: null, friendCode: null, bio: null },
      "google",
      "google-1",
      expect.any(Object),
    );
  });

  it("shows the failure message once when the account could not be created", async () => {
    mockCreateSenseiWithAuthIdentity.mockResolvedValue({});

    await expect(action(args(registerRequest(validFields)))).resolves.toEqual({
      error: { form: "선생님 등록에 실패했어요." },
      values: { username: "teacher", profileStudentId: "", friendCode: "", bio: "" },
    });
    expect(mockDeletePendingRegistration).not.toHaveBeenCalled();
  });

  it("passes on the message of a failed creation, such as a login already linked elsewhere", async () => {
    mockCreateSenseiWithAuthIdentity.mockResolvedValue({
      error: { form: "이미 다른 계정에 연결된 로그인 계정이에요." },
    });

    await expect(action(args(registerRequest(validFields)))).resolves.toMatchObject({
      error: { form: "이미 다른 계정에 연결된 로그인 계정이에요." },
    });
  });

  it("passes on a taken nickname found by the database when two registrations race", async () => {
    mockCreateSenseiWithAuthIdentity.mockResolvedValue({ error: { username: "이미 사용 중인 닉네임이에요." } });

    await expect(action(args(registerRequest(validFields)))).resolves.toMatchObject({
      error: { username: "이미 사용 중인 닉네임이에요." },
      values: { username: "teacher" },
    });
  });

  it("registers, signs in with the session cookie and goes to the new profile", async () => {
    const response = expectRedirect(await action(args(registerRequest(validFields))), "/@teacher");

    expect(response.headers.get("Set-Cookie")).toBe("session=committed");
    expect(mockSessionSet).toHaveBeenCalledWith("sensei", createdSensei);
    expect(mockSessionUnset).toHaveBeenCalledWith("pendingRegistration");
    expect(mockDeletePendingRegistration).toHaveBeenCalledWith(env, "pending-1", expect.any(Object));
  });

  it("goes to the redirect target after registering", async () => {
    expectRedirect(await action(args(registerRequest(validFields, "?redirectTo=/futures"))), "/futures");
  });

  it("signs in to the account the login is already linked to instead of creating another", async () => {
    mockGetSenseiByAuthIdentity.mockResolvedValue({ id: 9, username: "linked" });

    const response = expectRedirect(await action(args(registerRequest(validFields))), "/@linked");

    expect(response.headers.get("Set-Cookie")).toBe("session=committed");
    expect(mockSessionSet).toHaveBeenCalledWith("sensei", { id: 9, username: "linked" });
    expect(mockSessionUnset).toHaveBeenCalledWith("pendingRegistration");
    expect(mockDeletePendingRegistration).toHaveBeenCalledWith(env, "pending-1", expect.any(Object));
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it("does not look for a linked account on a Discord registration", async () => {
    mockGetPendingRegistration.mockResolvedValue({ uid: "pending-1", provider: "discord", providerUserId: "d-1" });

    expectRedirect(await action(args(registerRequest(validFields))), "/@teacher");
    expect(mockGetSenseiByAuthIdentity).not.toHaveBeenCalled();
    expect(mockCreateSenseiWithAuthIdentity).toHaveBeenCalledWith(
      env,
      expect.any(Object),
      "discord",
      "d-1",
      expect.any(Object),
    );
  });
});

describe("registration on the English site", () => {
  function translatedRequest(fields: Record<string, string>, search = "") {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, value);
    return new Request(`https://mollulog.test/en/register${search}`, { method: "POST", body: formData });
  }

  it("refuses a value in English and saves nothing", async () => {
    await expect(action(args(translatedRequest({ ...validFields, friendCode: "ABC" })))).resolves.toMatchObject({
      error: { friendCode: "A friend code is 8 letters." },
    });
    expect(mockCreateSenseiWithAuthIdentity).not.toHaveBeenCalled();
  });

  it.each([
    [{ username: "이미 사용 중인 닉네임이에요." }, { username: "That username is already taken." }],
    [
      { form: "이미 다른 계정에 연결된 로그인 계정이에요." },
      { form: "This sign-in account is already connected to another account." },
    ],
    [{ form: "처음 보는 오류" }, { form: "Couldn't complete your registration." }],
  ])("says the failure %j of the creation in English", async (failure, error) => {
    mockCreateSenseiWithAuthIdentity.mockResolvedValue({ error: failure });

    await expect(action(args(translatedRequest(validFields)))).resolves.toMatchObject({ error });
  });

  it("goes to the new profile, which the router keeps under /en", async () => {
    const response = expectRedirect(await action(args(translatedRequest(validFields))), "/@teacher");

    expect(response.headers.get("X-Remix-Reload-Document")).toBeNull();
  });

  it("loads the document again for a redirect target that is not on the English site", async () => {
    const response = expectRedirect(
      await action(args(translatedRequest(validFields, "?redirectTo=/futures"))),
      // An absolute address, because the router would put its basename before a path.
      "https://mollulog.test/futures",
    );

    expect(response.headers.get("X-Remix-Reload-Document")).toBe("true");
  });
});
