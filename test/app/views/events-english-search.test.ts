import { describe, expect, it, jest } from "@jest/globals";
import { runQuery } from "~/lib/baql";
import { fetchRouteCached } from "~/lib/cache";
import { filterEventList } from "~/views/event-list-filter";
import { getEventList } from "~/views/events";

jest.mock("~/lib/baql", () => ({ runQuery: jest.fn() }));
jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchRouteCached: jest.fn(),
  fetchSourceCached: (_env: Env, _key: string, fetch: () => Promise<unknown>) => fetch(),
}));

const env = {} as Env;
const now = "2026-12-25T00:00:00.000Z";

function cachedEvent(uid: string, name: string) {
  return {
    uid,
    name,
    timelineImageUrl: null,
    timelineImageBlurhash: null,
    latestTimelineUid: `event-${uid}`,
    schedules: { first: { runType: "first", since: "2026-12-01T00:00:00.000Z", until: null } },
  };
}

(fetchRouteCached as jest.MockedFunction<typeof fetchRouteCached>).mockResolvedValue([
  cachedEvent("700", "여름의 약속"),
  cachedEvent("701", "이름 없는 이벤트"),
]);
(runQuery as jest.MockedFunction<typeof runQuery>).mockResolvedValue({
  data: {
    eventContents: [
      {
        uid: "700",
        localizedName: { language: "en", value: "Summer Sky's Promise" },
        japaneseName: { language: "ja", value: "夏空のウィッシュリスト" },
      },
      { uid: "701", localizedName: null, japaneseName: null },
    ],
    miniStories: [],
    miniEventContents: [],
    campaigns: [],
    jointFiringDrills: [],
  },
  error: undefined,
} as never);

const search = async (text: string, language: "ko" | "en" = "en") =>
  filterEventList(
    await getEventList(env, now, false, undefined, language),
    { onlyUpcoming: false, search: text },
    now,
  ).map(({ uid }) => uid);

describe("event list search on the English site", () => {
  it("finds an event shown by its English title by the Japanese one too", async () => {
    const [event] = await getEventList(env, now, false, undefined, "en");

    expect(event.name).toBe("Summer Sky's Promise");
    expect(await search("summer sky")).toEqual(["700"]);
    expect(await search("夏空")).toEqual(["700"]);
  });

  it("does not search the placeholder of an event without a title, nor the Korean one", async () => {
    expect(await search("unavailable")).toEqual([]);
    expect(await search("약속")).toEqual([]);
  });

  it("searches the Korean site by the Korean title only", async () => {
    expect(await search("약속", "ko")).toEqual(["700"]);
    expect(await search("夏空", "ko")).toEqual([]);
  });
});
