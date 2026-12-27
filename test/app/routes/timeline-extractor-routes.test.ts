import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getActiveSensei } from "~/auth/authenticator.server";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";
import {
  listExtractions,
  readExtraction,
  readRaidTypeOfVideo,
  requestExtraction,
} from "~/models/timeline-extraction.server";
import { loader as refreshLoader } from "~/routes/api.timeline-extractions.$uid";
import { loadExtractionEditorDraft } from "~/routes/timeline-extractor._components/editor-draft.server";
import { action as startAction, loader as startLoader } from "~/routes/timeline-extractor._index";
import { action as extractionAction, loader as extractionLoader } from "~/routes/timeline-extractor.$uid";
import { extraction, extractionSummary } from "../../helpers/timeline-extraction-fixtures";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));
jest.mock("~/models/sensei", () => ({ getSenseiTimelineExtractorAccess: jest.fn() }));
jest.mock("~/models/timeline-extraction.server", () => ({
  TIMELINE_EXTRACTION_KEPT_DAYS: 30,
  listExtractions: jest.fn(async () => []),
  readExtraction: jest.fn(),
  readRaidTypeOfVideo: jest.fn(),
  requestExtraction: jest.fn(),
}));
jest.mock("~/routes/timelines._components/timeline-route-data.server", () => ({
  loadTimelineBosses: jest.fn(async () => []),
  toWalkthroughRouteStudent: jest.fn(),
}));
jest.mock("~/models/student", () => ({ getAllStudentsMap: jest.fn(async () => ({})) }));
jest.mock("~/lib/observability.server", () => ({
  getLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

const env = {} as Env;
const ctx = {} as ExecutionContext;
const fetchMock = jest.fn<typeof fetch>();

function args(path: string, params: Record<string, string> = {}, body?: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(body ?? {})) form.set(key, value);
  return {
    context: { cloudflare: { env, ctx } },
    request: new Request(`https://mollulog.test${path}`, body ? { method: "POST", body: form } : undefined),
    params,
  } as never;
}

const status = async (promise: Promise<unknown>) => {
  const thrown = await promise.then(
    () => null,
    (error: unknown) => error as { status?: number; init?: ResponseInit },
  );
  return thrown?.init?.status ?? thrown?.status;
};

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = fetchMock;
  fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
  jest.mocked(getActiveSensei).mockResolvedValue({ id: 7, username: "sensei" } as never);
  jest.mocked(getSenseiTimelineExtractorAccess).mockResolvedValue(true);
  jest.mocked(readExtraction).mockResolvedValue(null);
  jest.mocked(listExtractions).mockResolvedValue([]);
  jest.mocked(readRaidTypeOfVideo).mockResolvedValue(null);
  jest.mocked(requestExtraction).mockResolvedValue({ uid: "ex9" } as never);
});

describe("timeline extractor pages", () => {
  const requests = () => [
    startLoader(args("/timeline-extractor")),
    startAction(args("/timeline-extractor", {}, { url: "https://youtu.be/abcdefghijk" })),
    extractionLoader(args("/timeline-extractor/ex1", { uid: "ex1" })),
    extractionAction(args("/timeline-extractor/ex1", { uid: "ex1" }, { intent: "retry" })),
    refreshLoader(args("/api/timeline-extractions/ex1", { uid: "ex1" })),
  ];

  it.each([
    ["signed out", () => jest.mocked(getActiveSensei).mockResolvedValue(null)],
    ["without access", () => jest.mocked(getSenseiTimelineExtractorAccess).mockResolvedValue(false)],
  ])("is not there for a request %s", async (_case, arrange) => {
    arrange();
    await expect(Promise.all(requests().map(status))).resolves.toEqual([404, 404, 404, 404, 404]);
    expect(requestExtraction).not.toHaveBeenCalled();
    expect(readExtraction).not.toHaveBeenCalled();
  });

  it("is not there for another account's extraction", async () => {
    await expect(Promise.all(requests().slice(2).map(status))).resolves.toEqual([404, 404, 404]);
    expect(readExtraction).toHaveBeenCalledWith(env, { senseiId: 7, uid: "ex1" }, { ctx });
    expect(requestExtraction).not.toHaveBeenCalled();
  });

  it("asks for the same video again on a retry", async () => {
    jest.mocked(readExtraction).mockResolvedValue(extraction({ status: "failed", errorCode: "failed" }));
    const response = await extractionAction(args("/timeline-extractor/ex1", { uid: "ex1" }, { intent: "retry" }));

    expect((response as Response).headers.get("Location")).toBe("/timeline-extractor/ex9");
    expect(requestExtraction).toHaveBeenCalledWith(env, { senseiId: 7, video: extraction().video }, { ctx });
  });

  it("does not retry while another video is being read", async () => {
    jest.mocked(readExtraction).mockResolvedValue(extraction({ status: "failed", errorCode: "failed" }));
    jest.mocked(listExtractions).mockResolvedValue([extractionSummary("running", "otherVideo1")]);
    const response = await extractionAction(args("/timeline-extractor/ex1", { uid: "ex1" }, { intent: "retry" }));

    expect((response as Response).headers.get("Location")).toBe("/timeline-extractor?video=abcdefghijk");
    expect(requestExtraction).not.toHaveBeenCalled();
  });

  it("only fills the field from an address, without asking for anything", async () => {
    const loaded = await startLoader(args("/timeline-extractor?video=abcdefghijk"));

    expect(loaded.defaultUrl).toBe("https://youtu.be/abcdefghijk");
    expect(requestExtraction).not.toHaveBeenCalled();
  });
});

describe("submitting a video", () => {
  const submit = (body: Record<string, string>, path = "/timeline-extractor") => startAction(args(path, {}, body));
  const video = { youtubeId: "abcdefghijk", title: "비나", channelTitle: "채널" };

  it("queues the video with its title and channel", async () => {
    fetchMock.mockResolvedValue(Response.json({ title: "비나", author_name: "채널" }));
    const response = await submit({ url: "https://www.youtube.com/watch?v=abcdefghijk" });

    expect((response as Response).headers.get("Location")).toBe("/timeline-extractor/ex9");
    expect(requestExtraction).toHaveBeenCalledWith(env, { senseiId: 7, video }, { ctx });
  });

  it("takes the video of an entry button from the address it posted to", async () => {
    fetchMock.mockResolvedValue(Response.json({ title: "비나", author_name: "채널" }));
    await submit({}, "/timeline-extractor?video=abcdefghijk");

    expect(requestExtraction).toHaveBeenCalledWith(env, { senseiId: 7, video }, { ctx });
  });

  it.each([400, 403, 404])("queues nothing when YouTube answers %d", async (code) => {
    fetchMock.mockResolvedValue(new Response(null, { status: code }));
    const response = await submit({ url: "https://youtu.be/abcdefghijk" });

    expect(response).toMatchObject({ data: { failure: "video_unavailable" } });
    expect(requestExtraction).not.toHaveBeenCalled();
  });

  it.each([
    ["does not let the video be embedded", () => fetchMock.mockResolvedValue(new Response(null, { status: 401 }))],
    ["answers with an error", () => fetchMock.mockResolvedValue(new Response(null, { status: 500 }))],
    ["cannot be reached", () => fetchMock.mockRejectedValue(new Error("network"))],
  ])("queues without a title when YouTube %s", async (_case, arrange) => {
    arrange();
    await submit({ url: "https://youtu.be/abcdefghijk" });

    expect(requestExtraction).toHaveBeenCalledWith(
      env,
      { senseiId: 7, video: { youtubeId: "abcdefghijk", title: null, channelTitle: null } },
      { ctx },
    );
  });

  it.each(["queued", "running"] as const)("takes no other video while one is %s", async (state) => {
    jest.mocked(listExtractions).mockResolvedValue([extractionSummary(state, "otherVideo1")]);
    const response = await submit({ url: "https://youtu.be/abcdefghijk" });

    expect(response).toMatchObject({
      init: { status: 409 },
      data: { url: "https://youtu.be/abcdefghijk", inProgressUid: "ex-otherVideo1" },
    });
    expect(requestExtraction).not.toHaveBeenCalled();
  });

  it.each([
    ["the same video is being read", extractionSummary("running", "abcdefghijk")],
    ["the others have ended", extractionSummary("done", "otherVideo1")],
  ])("opens the video's extraction when %s", async (_case, summary) => {
    jest.mocked(listExtractions).mockResolvedValue([summary]);
    const response = await submit({ url: "https://youtu.be/abcdefghijk" });

    expect((response as Response).headers.get("Location")).toBe("/timeline-extractor/ex9");
  });

  it("queues no video the collection has as an unlimit raid", async () => {
    jest.mocked(readRaidTypeOfVideo).mockResolvedValue("unlimit");
    const response = await submit({ url: "https://youtu.be/abcdefghijk" });

    expect(response).toMatchObject({ data: { failure: "unsupported" } });
    expect(requestExtraction).not.toHaveBeenCalled();
  });

  it("answers an address that is not a YouTube video with a message", async () => {
    const response = await submit({ url: "https://example.com/abcdefghijk" });

    expect(response).toMatchObject({ init: { status: 400 }, data: { submitError: "유튜브 영상 주소를 넣어 주세요." } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(requestExtraction).not.toHaveBeenCalled();
  });
});

describe("the editor draft of an extraction", () => {
  const bosses = [
    { uid: "binah", name: "비나", terrains: ["outdoor"], defenseTypes: ["heavy"], partySize: 6 },
  ] as const;
  const load = (query = "") =>
    loadExtractionEditorDraft(env, ctx, {
      senseiId: 7,
      extractionUid: "ex1",
      searchParams: new URLSearchParams(query),
      bosses: bosses as never,
      students: [{ uid: "s1" }],
    });
  const redirectTo = async (promise: Promise<unknown>) =>
    (
      (await promise.then(
        () => null,
        (error: unknown) => error,
      )) as Response | null
    )?.headers?.get("Location");

  it("is made from the account's own finished extraction, with a draft key of its own", async () => {
    jest.mocked(readExtraction).mockResolvedValue(extraction());
    const draft = await load();

    expect(draft.draftStorageKey).toBe("walkthrough-timeline:draft:extraction:7:ex1");
    expect(draft.initialValue.title).toBe("비나 토먼트");
    expect(draft.sourceVideo).toEqual(extraction().video);
    expect(readExtraction).toHaveBeenCalledWith(env, { senseiId: 7, uid: "ex1" }, { ctx });
  });

  it("takes the raid answers of the address for what the video does not tell", async () => {
    const unknown = { raidType: null, bossUid: "not-offered", terrain: null, defenseType: null, difficulty: null };
    jest.mocked(readExtraction).mockResolvedValue(extraction({ raid: unknown }));

    await expect(redirectTo(load())).resolves.toBe("/timeline-extractor/ex1");
    const draft = await load("bossUid=binah&terrain=outdoor&defenseType=heavy&difficulty=insane");
    expect(draft.initialValue.document.context).toEqual({
      bossUid: "binah",
      terrain: "outdoor",
      defenseType: "heavy",
      maxDifficulty: "insane",
    });
  });

  it("is not there for another account's extraction or without access", async () => {
    await expect(status(load())).resolves.toBe(404);
    jest.mocked(getSenseiTimelineExtractorAccess).mockResolvedValue(false);
    jest.mocked(readExtraction).mockResolvedValue(extraction());
    await expect(status(load())).resolves.toBe(404);
  });

  it("sends an unfinished extraction back to its page", async () => {
    jest.mocked(readExtraction).mockResolvedValue(extraction({ status: "running", result: null }));
    await expect(redirectTo(load())).resolves.toBe("/timeline-extractor/ex1");
  });
});
