import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { loader } from "../../../app/routes/api.search";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(() => Promise.resolve(null)),
}));

jest.mock("~/components/v2/layout/navigation/navigation-menu", () => ({
  getSearchableMenuItems: ({
    currentUsername,
    isSignedIn,
    isAdmin,
  }: {
    currentUsername?: string | null;
    isSignedIn?: boolean;
    isAdmin?: boolean;
  } = {}) => {
    const publicItems = [{ id: "events", name: "이벤트", to: "/events" }];
    const adminItems = isAdmin ? [{ id: "ai-question", name: "AI 챗봇", to: "/chat", requiresAdmin: true }] : [];
    const personalItems =
      currentUsername && isSignedIn
        ? [
            { id: "profile", name: "내 프로필 보기", to: `/@${currentUsername}`, requiresSignIn: true },
            { id: "my-students", name: "내 학생", to: `/@${currentUsername}/students`, requiresSignIn: true },
          ]
        : [];
    return [...publicItems, ...personalItems, ...adminItems];
  },
}));

jest.mock("~/models/student", () => ({
  getAllStudents: jest.fn(() =>
    Promise.resolve([
      { uid: "10001", name: "출시학생", familyName: null, altNames: [], order: 1, released: true },
      { uid: "10002", name: "미출시학생", familyName: null, altNames: [], order: 2, released: false },
      { uid: "10004", name: "히나", familyName: "소라사키", altNames: [], order: 4, released: true },
      { uid: "10041", name: "미사키", familyName: "이마시노", altNames: [], order: 40, released: true },
      { uid: "10072", name: "사키(수영복)", familyName: "소라이", altNames: ["수사키"], order: 72, released: true },
      { uid: "20014", name: "사키", familyName: "소라이", altNames: [], order: 50, released: true },
    ]),
  ),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentsMeta: jest.fn(() => Promise.resolve([])),
}));

const env = { KV_CACHE: {} } as Env;
const mockedGetAllTimelineContentsMeta = getAllTimelineContentsMeta as jest.MockedFunction<
  typeof getAllTimelineContentsMeta
>;
const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;

beforeEach(() => {
  mockedGetActiveSensei.mockReset();
  mockedGetActiveSensei.mockResolvedValue(null);
});

async function callLoader(q: string) {
  return loader({
    request: new Request(`https://mollulog.net/api/search?q=${encodeURIComponent(q)}`),
    context: { cloudflare: { env } },
    params: {},
  } as never);
}

describe("api.search", () => {
  it("includes unreleased students in global search results", async () => {
    const response = await callLoader("미출시학생");

    expect(response.results).toContainEqual({
      type: "student",
      name: "미출시학생",
      uid: "10002",
      to: "/students/10002",
    });
    expect(mockedGetAllTimelineContentsMeta).toHaveBeenCalledWith(env, { ctx: undefined });
  });

  it("ranks a student whose given name is the query first, the original before its variants", async () => {
    const response = await callLoader("사키");

    expect(response.results.map((result) => result.name)).toEqual([
      "소라이 사키",
      "소라이 사키(수영복)",
      "이마시노 미사키",
      "소라사키 히나",
    ]);
  });

  it("finds a student by an alternative name", async () => {
    const response = await callLoader("수사키");

    expect(response.results).toEqual([
      { type: "student", name: "소라이 사키(수영복)", uid: "10072", to: "/students/10072" },
    ]);
  });

  it("adds signed-in personal destinations to the request without caching them", async () => {
    mockedGetActiveSensei.mockResolvedValue({ username: "sensei" } as never);

    const response = await callLoader("내 학생");

    expect(response.results).toContainEqual({ type: "menu", name: "내 학생", to: "/@sensei/students" });
  });

  it("does not expose personal destinations in the signed-out search response", async () => {
    const response = await callLoader("내 학생");

    expect(response.results).toEqual([]);
  });

  it("includes the AI question destination only for an admin search session", async () => {
    mockedGetActiveSensei.mockResolvedValue({ username: "guest", role: "guest" } as never);
    const guestResponse = await callLoader("AI 챗봇");
    expect(guestResponse.results).toEqual([]);

    mockedGetActiveSensei.mockResolvedValue({ username: "admin", role: "admin" } as never);
    const adminResponse = await callLoader("AI 챗봇");
    expect(adminResponse.results).toEqual([{ type: "menu", name: "AI 챗봇", to: "/chat" }]);
  });
});
