import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import type { GameText } from "~/lib/game-text";
import { getSenseiChatAccess, getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { getStudentDirectoryStudents } from "~/models/student-directory";
import { getAllTimelineContentsMeta } from "~/models/timeline-content.server";
import { loader } from "../../../app/routes/api.search";

jest.mock("~/auth/authenticator.server", () => ({
  getActiveSensei: jest.fn(() => Promise.resolve(null)),
}));

jest.mock("~/components/v2/layout/navigation/navigation-menu", () => ({
  getSearchableMenuItems: ({
    currentUsername,
    isSignedIn,
    canUseChat,
    canUseTimelineExtractor,
    language,
  }: {
    currentUsername?: string | null;
    isSignedIn?: boolean;
    canUseChat?: boolean;
    canUseTimelineExtractor?: boolean;
    language?: string;
  } = {}) => {
    const publicItems = [
      { id: "events", name: language === "en" ? "Events" : "이벤트", to: "/events" },
      { id: "ap-planner", name: "AP 플래너", to: "/planner/ap" },
    ];
    const chatItems = canUseChat ? [{ id: "ai-question", name: "AI 챗봇", to: "/chat" }] : [];
    const personalItems =
      currentUsername && isSignedIn
        ? [
            { id: "profile", name: "내 프로필 보기", to: `/@${currentUsername}`, requiresSignIn: true },
            { id: "my-students", name: "내 학생", to: `/@${currentUsername}/students`, requiresSignIn: true },
          ]
        : [];
    const extractorItems = canUseTimelineExtractor
      ? [{ id: "timeline-extractor", name: "택틱 타임라인 추출기", to: "/timeline-extractor" }]
      : [];
    return [...publicItems, ...personalItems, ...chatItems, ...extractorItems];
  },
}));

jest.mock("~/models/sensei", () => ({
  getSenseiChatAccess: jest.fn(),
  getSenseiTimelineExtractorAccess: jest.fn(),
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

const mockTranslatedStudents = [
  { uid: "10004", name: "Hina", familyName: "Sorasaki", altNames: ["ヒナ", "空崎"], order: 4 },
  { uid: "20099", name: "Hina (Swimsuit)", familyName: "空崎", altNames: ["ヒナ（水着）"], order: 3 },
  { uid: "10041", name: { value: "ミサキ", language: "ja" }, familyName: "戒野", altNames: [], order: 40 },
  { uid: "10002", name: null, familyName: null, altNames: [], order: 2 },
];
jest.mock("~/models/student-directory", () => ({
  getStudentDirectoryStudents: jest.fn(() => Promise.resolve(mockTranslatedStudents)),
}));

jest.mock("~/models/timeline-content.server", () => ({
  getAllTimelineContentsMeta: jest.fn(() => Promise.resolve([])),
}));

jest.mock("~/models/timeline-dates.server", () => ({
  applyTimelineDateRule: jest.fn((_env: unknown, contents: unknown) => Promise.resolve(contents)),
}));

const mockContentNames: Record<string, GameText> = {};
jest.mock("~/models/content-namer", () => ({
  createNameReader: jest.fn(() => ({
    everyNamer: async () => (row: { contentUid: string }) => [mockContentNames[row.contentUid] ?? "Name unavailable"],
  })),
}));

const env = { KV_CACHE: {} } as Env;
const mockedGetAllTimelineContentsMeta = getAllTimelineContentsMeta as jest.MockedFunction<
  typeof getAllTimelineContentsMeta
>;
const mockedGetActiveSensei = getActiveSensei as jest.MockedFunction<typeof getActiveSensei>;
const mockedGetSenseiChatAccess = getSenseiChatAccess as jest.MockedFunction<typeof getSenseiChatAccess>;

const mockedGetExtractorAccess = getSenseiTimelineExtractorAccess as jest.MockedFunction<
  typeof getSenseiTimelineExtractorAccess
>;

beforeEach(() => {
  mockedGetSenseiChatAccess.mockReset();
  mockedGetExtractorAccess.mockReset();
  mockedGetActiveSensei.mockReset();
  mockedGetActiveSensei.mockResolvedValue(null);
});

async function callLoader(q: string, language?: string) {
  return loader({
    request: new Request(
      `https://mollulog.net/api/search?q=${encodeURIComponent(q)}${language ? `&language=${language}` : ""}`,
    ),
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

  it("names the menus in the language of the page that searches", async () => {
    const translation = { type: "menu", name: "Events", to: "/events" };
    expect((await callLoader("Events", "en")).results).toContainEqual(translation);
    expect((await callLoader("Events")).results).not.toContainEqual(translation);
    expect((await callLoader("이벤트", "fr")).results).toContainEqual({ type: "menu", name: "이벤트", to: "/events" });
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

  it("includes the chatbot only for a signed-in account with access and reads the access only when it is found", async () => {
    expect((await callLoader("AI 챗봇")).results).toEqual([]);
    expect(mockedGetSenseiChatAccess).not.toHaveBeenCalled();

    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    await callLoader("이벤트");
    expect(mockedGetSenseiChatAccess).not.toHaveBeenCalled();

    mockedGetSenseiChatAccess.mockResolvedValueOnce({ weeklyQuestionLimit: 30 });
    expect((await callLoader("AI 챗봇")).results).toEqual([{ type: "menu", name: "AI 챗봇", to: "/chat" }]);
    expect(mockedGetSenseiChatAccess).toHaveBeenCalledWith(expect.anything(), 18, { ctx: undefined });

    mockedGetSenseiChatAccess.mockResolvedValueOnce(null);
    expect((await callLoader("AI 챗봇")).results).toEqual([]);
  });

  it("keeps the other results when the chatbot access cannot be read", async () => {
    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei", role: "guest" } as never);
    mockedGetSenseiChatAccess.mockRejectedValueOnce(new Error("connection refused"));

    expect((await callLoader("A")).results).toEqual([{ type: "menu", name: "AP 플래너", to: "/planner/ap" }]);
    expect(mockedGetSenseiChatAccess).toHaveBeenCalledTimes(1);
  });

  it("includes the timeline extractor only for an account with access", async () => {
    expect((await callLoader("타임라인 추출기")).results).toEqual([]);
    expect(mockedGetExtractorAccess).not.toHaveBeenCalled();

    mockedGetActiveSensei.mockResolvedValue({ id: 18, username: "sensei" } as never);
    mockedGetExtractorAccess.mockResolvedValueOnce(true);
    expect((await callLoader("타임라인 추출기")).results).toEqual([
      { type: "menu", name: "택틱 타임라인 추출기", to: "/timeline-extractor" },
    ]);

    mockedGetExtractorAccess.mockResolvedValueOnce(false);
    expect((await callLoader("타임라인 추출기")).results).toEqual([]);
  });

  describe("on an English page", () => {
    const names = async (q: string) => (await callLoader(q, "en")).results.map((result) => result.name);

    it.each(["Hina", "hina", "ヒナ", "空崎ヒナ"])("finds a student by %s", async (q) => {
      expect(await names(q)).toEqual(["Hina", "Hina (Swimsuit)"]);
    });

    it("finds a student by the English full name", async () => {
      expect(await names("sorasaki hina")).toEqual(["Hina"]);
    });

    it.each(["히나", "소라사키 히나", "히ㄴ"])("still finds a student by the Korean name %s", async (q) => {
      expect(await names(q)).toContain("Hina");
    });

    it("shows a name without English in Japanese, and none when both are missing", async () => {
      expect(await names("미사키")).toEqual([{ value: "ミサキ", language: "ja" }]);
      expect(await names("戒野ミサキ")).toEqual([{ value: "ミサキ", language: "ja" }]);
      expect(await names("미출시학생")).toEqual([null]);
      expect(await names("zzz")).toEqual([]);
    });

    it("finds a menu in any letter case", async () => {
      expect(await names("events")).toEqual(["Events"]);
    });

    describe("for a content", () => {
      const search = async (q: string, language: string) => {
        const row = { uid: "event-a", contentUid: "a", contentType: "event", startAt: "2026-01-01T00:00:00.000Z" };
        mockedGetAllTimelineContentsMeta.mockResolvedValue([{ ...row, name: "여름 하늘의 약속" }] as never);
        const request = new Request(`https://mollulog.net/api/search?q=${encodeURIComponent(q)}&language=${language}`);
        const context = { cloudflare: { env: { KV_CACHE: {} } } };
        return (await loader({ request, context, params: {} } as never)).results.map((result) => result.name);
      };

      afterEach(() => {
        delete mockContentNames.a;
        mockedGetAllTimelineContentsMeta.mockResolvedValue([]);
      });

      it("finds it by the name of the page's language and by the Korean one", async () => {
        mockContentNames.a = "夏空のやくそく";
        expect(await search("夏空", "ja")).toEqual(["夏空のやくそく"]);
        expect(await search("여름", "ja")).toEqual(["夏空のやくそく"]);
        expect(await search("夏空", "ko")).toEqual([]);
      });

      it("shows a Japanese name where the game data has no English one", async () => {
        mockContentNames.a = { value: "夏空のやくそく", language: "ja" };
        expect(await search("여름", "en")).toEqual(["夏空のやくそく"]);
      });

      it("keeps the Korean name where the game data has none", async () => {
        expect(await search("여름", "en")).toEqual(["여름 하늘의 약속"]);
        expect(await search("여름", "ko")).toEqual(["여름 하늘의 약속"]);
      });
    });

    it("does not read the English directory for a Korean search", async () => {
      jest.mocked(getStudentDirectoryStudents).mockClear();
      const context = { cloudflare: { env: { KV_CACHE: {} } } };
      await loader({ request: new Request("https://mollulog.net/api/search?q=a"), context, params: {} } as never);
      expect(getStudentDirectoryStudents).not.toHaveBeenCalled();
    });
  });
});
