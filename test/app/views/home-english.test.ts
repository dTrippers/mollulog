import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getLogger } from "~/lib/observability.server";
import { createEnglishNameReader } from "~/models/english-content-namer";
import { getEnglishMainStories } from "~/models/main-story";
import { getEnglishRaidBossNames } from "~/models/raid";
import { getEnglishStudentNamesByUid } from "~/models/student-directory";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";
import { getEnglishTimelineContentNames } from "~/models/timeline-content-names";
import type { EnrichedCommunityFeedPost } from "~/views/community";
import type { HomeIndexContents } from "~/views/home";
import { toEnglishHomeBirthdays, toEnglishHomeContents, toEnglishHomeFeedPosts } from "~/views/home-english";

jest.mock("~/lib/observability.server", () => ({ captureServerError: jest.fn(), getLogger: jest.fn() }));
jest.mock("~/models/main-story", () => ({
  ...jest.requireActual<typeof import("~/models/main-story")>("~/models/main-story"),
  getEnglishMainStories: jest.fn(),
}));
jest.mock("~/models/raid", () => ({ getAllRaidSchedules: jest.fn(), getEnglishRaidBossNames: jest.fn() }));
jest.mock("~/models/student-directory", () => ({ getEnglishStudentNamesByUid: jest.fn() }));
jest.mock("~/models/timeline-content.server", () => ({ getTimelineContentsByUids: jest.fn() }));
jest.mock("~/models/timeline-content-names", () => ({ getEnglishTimelineContentNames: jest.fn() }));

const mockedStudents = getEnglishStudentNamesByUid as jest.MockedFunction<typeof getEnglishStudentNamesByUid>;
const mockedTimelineNames = getEnglishTimelineContentNames as jest.MockedFunction<
  typeof getEnglishTimelineContentNames
>;
const mockedBosses = getEnglishRaidBossNames as jest.MockedFunction<typeof getEnglishRaidBossNames>;
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const env = {} as Env;

const event = { contentType: "event", contentUid: "700", name: "여름의 약속", nameI18n: { ko: "여름의 약속" } };
const news = [{ uid: "n1", title: "새 소식" }];

function contents(): HomeIndexContents {
  return {
    events: { status: "success", data: { main: event, together: [], upcoming: null } },
    recruitmentGroups: {
      status: "success",
      data: [{ recruitments: [{ studentName: "아루", student: { uid: "10000", name: "아루" } }] }],
    },
    upcomingRecruitmentGroups: [],
    raids: {
      status: "success",
      data: {
        total: { ongoing: [{ raidSchedule: { raidBoss: { uid: "binah", name: "비나" } } }], upcoming: null },
        unlimit: { ongoing: [], upcoming: null },
      },
    },
    overview: {
      campaigns: { status: "success", data: [] },
      jointFiringDrills: { status: "success", data: null },
      mainStoryContent: { status: "success", data: null },
    },
    news: { status: "success", data: news },
  } as unknown as HomeIndexContents;
}

beforeEach(() => {
  jest.clearAllMocks();
  (getLogger as jest.MockedFunction<typeof getLogger>).mockReturnValue(logger);
  (getTimelineContentsByUids as jest.MockedFunction<typeof getTimelineContentsByUids>).mockResolvedValue([]);
  mockedStudents.mockResolvedValue(new Map([["10000", "Aru"]]));
  mockedBosses.mockResolvedValue([{ uid: "binah", name: "Binah", japaneseName: "ビナー" }]);
  mockedTimelineNames.mockResolvedValue({
    events: [{ uid: "700", name: "Summer Sky's Promise", japaneseName: null }],
    miniEvents: [],
    miniStories: [],
    campaigns: [],
    drills: [],
  });
});

describe("English home names", () => {
  it("fails only the recruitment when the student names cannot be read", async () => {
    mockedStudents.mockRejectedValue(new Error("students unavailable"));

    const english = await toEnglishHomeContents(env, contents(), createEnglishNameReader(env));

    expect(english.recruitmentGroups).toEqual({ status: "error" });
    expect(english.upcomingRecruitmentGroups).toEqual([]);
    expect(english.events).toMatchObject({ status: "success", data: { main: { name: "Summer Sky's Promise" } } });
    expect(english.raids.status).toBe("success");
    expect(english.news).toEqual({ status: "success", data: news });
    expect(logger.error).toHaveBeenCalledWith("Failed to load English names", expect.any(Error), {
      section: "recruitment",
    });
  });

  it("fails only the events when the event names cannot be read", async () => {
    mockedTimelineNames.mockRejectedValue(new Error("names unavailable"));

    const english = await toEnglishHomeContents(env, contents(), createEnglishNameReader(env));

    expect(english.events).toEqual({ status: "error" });
    expect(english.recruitmentGroups).toMatchObject({
      status: "success",
      data: [{ recruitments: [{ studentName: "Aru" }] }],
    });
    expect(english.raids.status).toBe("success");
    expect(english.overview.mainStoryContent).toEqual({ status: "success", data: null });
    expect(english.news).toEqual({ status: "success", data: news });
  });

  it("reads only the sources the shown rows need", async () => {
    await toEnglishHomeContents(env, contents(), createEnglishNameReader(env));

    expect(getEnglishMainStories).not.toHaveBeenCalled();
  });

  it("reads the student names once for the sections, the birthdays and the feed", async () => {
    const reader = createEnglishNameReader(env);

    await Promise.all([
      toEnglishHomeContents(env, contents(), reader),
      toEnglishHomeBirthdays({ status: "success", data: [{ uid: "10000", name: "아루" }] as never }, reader),
      toEnglishHomeFeedPosts(
        env,
        [{ pickupStudents: [{ uid: "10000", name: "아루" }] }] as unknown as EnrichedCommunityFeedPost[],
        reader,
      ),
    ]);

    expect(mockedStudents).toHaveBeenCalledTimes(1);
  });

  it("keeps the posts and the names of a feed that could be read when the student names fail", async () => {
    mockedStudents.mockRejectedValue(new Error("failed"));
    const posts = [
      { body: "글", subjectContentUid: null, pickupStudents: [{ uid: "10000", name: "아루" }] },
    ] as unknown as EnrichedCommunityFeedPost[];
    const onNameError = jest.fn();

    const [post] = await toEnglishHomeFeedPosts(env, posts, createEnglishNameReader(env), undefined, onNameError);

    expect(post).toMatchObject({ body: "글", pickupStudents: [{ uid: "10000", name: "Name unavailable" }] });
    expect(onNameError).toHaveBeenCalledTimes(1);
    await expect(toEnglishHomeFeedPosts(env, posts, createEnglishNameReader(env))).rejects.toThrow("failed");
  });
});
