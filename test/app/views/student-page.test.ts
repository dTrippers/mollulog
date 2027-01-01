import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { DocumentNode } from "graphql";

jest.mock("~/lib/with-timeout", () =>
  jest
    .requireActual<typeof import("../../helpers/cut-inflight-waits")>("../../helpers/cut-inflight-waits")
    .withCuttableInflightWaits(jest.requireActual("~/lib/with-timeout")),
);

type Answer = { data?: unknown; error?: Error };
const mockRunQuery = jest.fn<(document: DocumentNode, variables: { uid: string }) => Promise<Answer>>();
jest.mock("~/lib/baql", () => ({ runQuery: mockRunQuery }));

const mockForecastReleaseDates = jest.fn<() => Promise<ReadonlyMap<string, string>>>();
jest.mock("~/models/forecast-release-dates.server", () => ({
  ...jest.requireActual<typeof import("~/models/forecast-release-dates.server")>(
    "~/models/forecast-release-dates.server",
  ),
  getForecastReleaseDates: () => mockForecastReleaseDates(),
}));
jest.mock("~/models/student-directory", () => ({ getStudentDirectoryStudents: async () => [] }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: jest.fn() }) }));
jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => ({ id: 1 }) }));
const mockSave = jest.fn<() => Promise<void>>();
jest.mock("~/models/student-basic-info", () => ({ saveStudentBasicInfo: mockSave }));

import { TimeoutError } from "~/lib/with-timeout";
import { loader as headerLoader } from "~/routes/students.$id";
import { action } from "~/routes/students.$id._index";
import {
  readStudentPageDeepCounsel,
  readStudentPageDetail,
  readStudentPageHeader,
  readStudentPageRelationshipStoryRows,
  readTranslatedStudentPageDetailTexts,
  readTranslatedStudentPageHeader,
  readTranslatedStudentPageRelationshipStoryRows,
} from "~/views/student-page.server";
import { cutInflightWaits, inflightWaitCount, resetInflightWaits } from "../../helpers/cut-inflight-waits";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const START = Date.parse("2026-12-29T00:00:00.000Z");
const LONG_RELEASED = "2025-01-01T02:00:00.000Z";

let now = START;
let store: Map<string, string>;
let background: Promise<unknown>[];
let env: Env;
let ctx: ExecutionContext;

const localized = (value: string, language = "en") => ({ language, value });
let releaseAt: string | null;

/** What BAQL answers to each query, by operation name. */
function answers(uid: string): Record<string, unknown> {
  const story = { uid: "jp-1", episode: 1, favorRank: 2, pyroxeneAmount: 40, memoryLobby: false };
  const student = {
    uid,
    name: "학생",
    releaseAt,
    released: false,
    initialTier: 3,
    equipments: ["hat", "bag", "shoes"],
    skills: [],
    studentVariant: { primaryStudent: { uid } },
    character: { studentVariants: [] },
  };
  return {
    StudentHeader: { student },
    StudentDetail: { studentCatalog: { equipment: [] }, student },
    StudentRelationshipStories: {
      student: { studentVariant: { relationshipStories: [{ ...story, title: "첫 화" }] } },
    },
    StudentDeepCounsel: { student: { catalog: { deepCounsel: null } } },
    StudentTranslatedHeader: {
      student: {
        localizedName: localized("Student"),
        club: null,
        interactionFurnitures: [],
        character: { studentVariants: [] },
        catalog: null,
      },
    },
    StudentTranslatedDetail: {
      studentCatalog: { equipment: [{ uid: "hat-1", localizedName: localized("Baseball Cap") }] },
      student: {
        localizedName: localized("Student"),
        catalog: { weapon: { localizedName: localized("Rifle") }, gear: null },
        skills: [
          {
            uid: "skill-1",
            localizedName: localized("Covering Fire"),
            localizedDescription: { language: "en", value: { template: "Deals damage", parameters: [] } },
          },
        ],
      },
    },
    StudentTranslatedRelationshipStories: {
      student: { studentVariant: { jp: [{ ...story, localizedTitle: localized("第1話", "ja") }], gl: [] } },
    },
  };
}

const operationName = (document: DocumentNode) =>
  document.definitions.flatMap((definition) =>
    definition.kind === "OperationDefinition" ? [definition.name?.value ?? ""] : [],
  )[0];
const queriesSent = () => mockRunQuery.mock.calls.map(([document]) => operationName(document));

const options = () => ({ env, ctx });
const reads: [query: string, read: (uid: string) => Promise<unknown>][] = [
  ["StudentHeader", (uid) => readStudentPageHeader(options(), uid)],
  ["StudentDetail", (uid) => readStudentPageDetail(options(), uid)],
  ["StudentRelationshipStories", (uid) => readStudentPageRelationshipStoryRows(options(), uid)],
  ["StudentDeepCounsel", (uid) => readStudentPageDeepCounsel(options(), "ko", uid)],
  ["StudentTranslatedHeader", (uid) => readTranslatedStudentPageHeader(options(), "en", uid)],
  ["StudentTranslatedDetail", (uid) => readTranslatedStudentPageDetailTexts(options(), "en", uid)],
  [
    "StudentTranslatedRelationshipStories",
    (uid) => readTranslatedStudentPageRelationshipStoryRows(options(), "en", uid),
  ],
];

function openHeader(uid = "10010") {
  return headerLoader({
    params: { id: uid },
    context: { cloudflare: { env, ctx } },
    request: new Request(`https://mollulog.test/students/${uid}`),
  } as never);
}

beforeEach(() => {
  now = START;
  releaseAt = LONG_RELEASED;
  store = new Map();
  background = [];
  jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.spyOn(console, "error").mockImplementation(() => {});
  env = {
    KV_CACHE: {
      get: jest.fn(async (key: string) => store.get(key) ?? null),
      put: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
    },
  } as unknown as Env;
  ctx = { waitUntil: (promise: Promise<unknown>) => background.push(promise) } as unknown as ExecutionContext;
  mockRunQuery.mockReset();
  mockRunQuery.mockImplementation(async (document, { uid }) => ({ data: answers(uid)[operationName(document)] }));
  mockForecastReleaseDates.mockReset();
  mockForecastReleaseDates.mockResolvedValue(new Map());
  mockSave.mockReset();
  mockSave.mockResolvedValue(undefined);
});

afterEach(() => {
  resetInflightWaits();
  jest.restoreAllMocks();
});

describe.each(reads)("the cached read of %s", (query, read) => {
  it("asks BAQL once for a student read twice, and gives the same result from the cache", async () => {
    const first = await read("10010");
    const second = await read("10010");

    expect(second).toEqual(first);
    expect(queriesSent()).toEqual([query]);
  });

  it("asks BAQL for each student", async () => {
    await read("10010");
    await read("10011");

    expect(mockRunQuery.mock.calls.map(([, { uid }]) => uid)).toEqual(["10010", "10011"]);
  });

  it("answers from the cache after 24 hours and reads BAQL again behind it", async () => {
    const first = await read("10010");
    now += DAY - MINUTE;
    await read("10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(1);

    now += 2 * MINUTE;
    let answer: (value: Answer) => void = () => {};
    mockRunQuery.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    // Resolves while BAQL has not answered yet.
    await expect(read("10010")).resolves.toEqual(first);
    expect(mockRunQuery).toHaveBeenCalledTimes(2);

    answer({ data: answers("10010")[query] });
    await Promise.all(background);
    await read("10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(2);
  });

  it("answers from the cache while BAQL times out, up to 7 days", async () => {
    const first = await read("10010");
    mockRunQuery.mockRejectedValue(new TimeoutError("baql.query", 5000));

    now += 7 * DAY - MINUTE;
    await expect(read("10010")).resolves.toEqual(first);
    await Promise.all(background);
  });

  it.each([
    ["a GraphQL error", async () => ({ data: undefined, error: new Error("GraphQL failure") }), "GraphQL failure"],
    ["a timeout", () => Promise.reject(new TimeoutError("baql.query", 5000)), "baql.query"],
  ])("throws %s and does not keep it", async (_name, answer, message) => {
    mockRunQuery.mockImplementationOnce(answer);

    await expect(read("10010")).rejects.toThrow(message);
    expect(store.size).toBe(0);
    await expect(read("10010")).resolves.toEqual(await read("10010"));
    expect(mockRunQuery).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a student BAQL does not have", { studentCatalog: {}, student: null }],
    ["an answer without data", undefined],
  ])("does not keep %s", async (_name, data) => {
    mockRunQuery.mockResolvedValue({ data });

    // What a read makes of a missing student is its own: null, no student, or a failure of its section.
    await Promise.allSettled([read("10010")]);
    await Promise.allSettled([read("10010")]);

    expect(store.size).toBe(0);
    expect(mockRunQuery).toHaveBeenCalledTimes(2);
  });
});

describe("the freshness of the header and the detail", () => {
  const byRelease = reads.slice(0, 2);

  it.each(
    byRelease.flatMap(([query, read]) => [
      { query, read, name: "no release time", release: null },
      { query, read, name: "a release in the future", release: new Date(START + 30 * DAY).toISOString() },
      { query, read, name: "a release 13 days ago", release: new Date(START - 13 * DAY).toISOString() },
    ]),
  )("$query of a student with $name is read again after an hour", async ({ read, release }) => {
    releaseAt = release;
    await read("10010");
    now += HOUR - MINUTE;
    await read("10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(1);

    now += 2 * MINUTE;
    await read("10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(2);
    await Promise.all(background);
  });

  it.each(byRelease)("%s of a student released 15 days ago is kept for a day", async (_query, read) => {
    releaseAt = new Date(START - 15 * DAY).toISOString();
    await read("10010");
    now += DAY - MINUTE;
    await read("10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(1);
  });
});

describe("the release state of a cached student", () => {
  it.each([
    ["BAQL's release time", true],
    ["the forecast release date", false],
  ])("turns to released when %s passes", async (_name, fromBaql) => {
    const release = new Date(START + 10 * MINUTE).toISOString();
    releaseAt = fromBaql ? release : null;
    if (!fromBaql) mockForecastReleaseDates.mockResolvedValue(new Map([["10010", release]]));
    await expect(readStudentPageHeader(options(), "10010")).resolves.toMatchObject({ released: false });
    await expect(readStudentPageDetail(options(), "10010")).resolves.toMatchObject({ student: { released: false } });

    now += 11 * MINUTE;
    const released = { releaseAt: release, released: true };
    await expect(readStudentPageHeader(options(), "10010")).resolves.toMatchObject(released);
    await expect(readStudentPageDetail(options(), "10010")).resolves.toMatchObject({ student: released });
    expect(queriesSent()).toEqual(["StudentHeader", "StudentDetail"]);
  });

  it("stores BAQL's answer without the forecast release date", async () => {
    releaseAt = null;
    mockForecastReleaseDates.mockResolvedValue(new Map([["10010", LONG_RELEASED]]));

    await readStudentPageHeader(options(), "10010");

    const [stored] = [...store.values()].map((value) => JSON.parse(value).data);
    expect(stored).toEqual(answers("10010").StudentHeader);
  });
});

describe("the texts of a translated page", () => {
  it("gives the equipment and skill names from the cache", async () => {
    await readTranslatedStudentPageDetailTexts(options(), "en", "10010");
    const texts = await readTranslatedStudentPageDetailTexts(options(), "en", "10010");

    expect(mockRunQuery).toHaveBeenCalledTimes(1);
    expect(texts.equipmentNames.get("hat-1")).toEqual(localized("Baseball Cap"));
    expect(texts.skills.get("skill-1")?.name).toEqual(localized("Covering Fire"));
  });

  it("keeps an answer for each language, and one deep counsel answer for the Korean and the English page", async () => {
    await readTranslatedStudentPageHeader(options(), "en", "10010");
    await readTranslatedStudentPageHeader(options(), "ja", "10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(2);

    // The Korean page reads the deep counsel in the languages of the English page.
    await readStudentPageDeepCounsel(options(), "ko", "10010");
    await readStudentPageDeepCounsel(options(), "en", "10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(3);
    await readStudentPageDeepCounsel(options(), "ja", "10010");
    expect(mockRunQuery).toHaveBeenCalledTimes(4);
  });
});

describe("two requests for the same student that is not stored yet", () => {
  // The reads of ended requests never settle, so their real timers would outlive the test.
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["Date", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const waitForSharedRead = async () => {
    await new Promise(setImmediate);
    expect(inflightWaitCount()).toBe(1);
  };

  it.each(reads)("gives %s to the second request when the first one ends", async (query, read) => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockRunQuery.mockImplementationOnce(() => new Promise(() => {}));
    void read("10010");
    const second = read("10010");
    await waitForSharedRead();

    cutInflightWaits();

    const result = await second;
    expect(result).toEqual(await read("10010"));
    expect(queriesSent()).toEqual([query, query]);
  });

  it("is 404 for both when BAQL does not have the student, asks once and keeps nothing", async () => {
    let answer: (value: Answer) => void = () => {};
    mockRunQuery.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const both = Promise.allSettled([openHeader(), openHeader()]);
    await waitForSharedRead();

    answer({ data: { student: null } });

    const notFound = { status: "rejected", reason: expect.objectContaining({ init: { status: 404 } }) };
    await expect(both).resolves.toMatchObject([notFound, notFound]);
    expect(mockRunQuery).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(0);
  });

  it("is 404 for the second request when the first one ends and BAQL does not have the student", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockRunQuery.mockImplementationOnce(() => new Promise(() => {}));
    mockRunQuery.mockResolvedValueOnce({ data: { student: null } });
    void openHeader();
    const second = expect(openHeader()).rejects.toMatchObject({ init: { status: 404 } });
    await waitForSharedRead();

    cutInflightWaits();

    await second;
    expect(store.size).toBe(0);
  });
});

describe("the student page's loader and action", () => {
  it("opens from the cache while BAQL times out", async () => {
    await openHeader();
    now += 2 * DAY;
    mockRunQuery.mockRejectedValue(new TimeoutError("baql.query", 5000));

    await expect(openHeader()).resolves.toMatchObject({ student: { uid: "10010", released: true } });
    await Promise.all(background);
  });

  it("is 404 for a student BAQL does not have and 500 for a failed or empty answer, and keeps neither", async () => {
    mockRunQuery.mockResolvedValueOnce({ data: { student: null } });
    await expect(openHeader()).rejects.toMatchObject({ init: { status: 404 } });
    mockRunQuery.mockRejectedValueOnce(new TimeoutError("baql.query", 5000));
    await expect(openHeader()).rejects.toMatchObject({ init: { status: 500 } });
    mockRunQuery.mockResolvedValueOnce({});
    await expect(openHeader()).rejects.toMatchObject({ init: { status: 500 } });
    expect(store.size).toBe(0);
  });

  it("checks a save against BAQL, not the cached detail", async () => {
    releaseAt = null;
    await readStudentPageDetail(options(), "10010");
    jest.mocked(env.KV_CACHE.get).mockClear();
    // Released in BAQL since the page's answer was kept.
    releaseAt = LONG_RELEASED;

    const response = await action({
      params: { id: "10010" },
      context: { cloudflare: { env, ctx } },
      request: new Request("https://mollulog.test/students/10010", {
        method: "POST",
        body: JSON.stringify({ stateFormat: "nullable", level: 90 }),
      }),
    } as never);

    expect(response).toMatchObject({ data: { ok: true } });
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(queriesSent()).toEqual(["StudentDetail", "StudentDetail"]);
    expect(env.KV_CACHE.get).not.toHaveBeenCalled();
  });
});
