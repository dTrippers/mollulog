import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { offersTimelineExtraction } from "~/routes/timeline-extractor._components/entry-access.server";

jest.mock("~/domain/timeline-extractor-entries", () => ({ TIMELINE_EXTRACTOR_ENTRIES_OPEN: true }));
jest.mock("~/models/sensei", () => ({ getSenseiTimelineExtractorAccess: jest.fn() }));
jest.mock("~/lib/observability.server", () => ({ getLogger: () => ({ error: jest.fn() }) }));

const offers = (path: string, sensei: { id: number } | null) =>
  offersTimelineExtraction({} as Env, {} as ExecutionContext, new Request(`https://mollulog.test${path}`), sensei);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSenseiTimelineExtractorAccess).mockResolvedValue(true);
});

describe("the entry button of the timeline extractor", () => {
  it("is offered only on the Korean site to an account with access", async () => {
    await expect(offers("/timelines", { id: 7 })).resolves.toBe(true);
    await expect(offers("/en/timelines", { id: 7 })).resolves.toBe(false);
    await expect(offers("/timelines", null)).resolves.toBe(false);
    jest.mocked(getSenseiTimelineExtractorAccess).mockResolvedValue(false);
    await expect(offers("/timelines", { id: 7 })).resolves.toBe(false);
  });

  it("is left out when the access cannot be read", async () => {
    jest.mocked(getSenseiTimelineExtractorAccess).mockRejectedValue(new Error("unavailable"));
    await expect(offers("/timelines", { id: 7 })).resolves.toBe(false);
  });
});
