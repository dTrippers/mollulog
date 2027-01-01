/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import type { TimelineExtraction } from "~/domain/timeline-extraction";
import type { ExtractionView } from "~/routes/timeline-extractor._components/extraction-view";
import { EXTRACTION_REFRESH_MS, useExtractionView } from "~/routes/timeline-extractor._components/use-extraction-view";
import { extraction } from "../../helpers/timeline-extraction-fixtures";

const view = (overrides: Partial<TimelineExtraction>): ExtractionView => ({
  extraction: extraction({ result: null, ...overrides }),
  students: [],
  bosses: [],
  recent: [],
  now: "2026-12-20T00:00:00.000Z",
});
const answer = (next: ExtractionView) => ({ ok: true, json: async () => next }) as Response;
const fetchMock = jest.fn<typeof fetch>();
const onGone = jest.fn();
let hidden = false;

const wait = (ms = EXTRACTION_REFRESH_MS) => act(() => jest.advanceTimersByTimeAsync(ms));
const setHidden = (value: boolean) =>
  act(async () => {
    hidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  });
const render = (loaded: ExtractionView) =>
  renderHook((props: ExtractionView) => useExtractionView(props, onGone), { initialProps: loaded });

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  onGone.mockReset();
  globalThis.fetch = fetchMock;
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});
afterEach(() => {
  jest.useRealTimers();
});

describe("useExtractionView", () => {
  it("reads again while the extraction waits or runs, and stops when it is done", async () => {
    fetchMock.mockResolvedValueOnce(answer(view({ status: "running" })));
    fetchMock.mockResolvedValueOnce(answer(view({ status: "done" })));
    const { result } = render(view({ status: "queued" }));

    await wait();
    expect(result.current.extraction.status).toBe("running");
    await wait();
    expect(result.current.extraction.status).toBe("done");
    await wait(EXTRACTION_REFRESH_MS * 5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["done", "failed"] as const)("does not read a %s extraction", async (status) => {
    render(view({ status }));
    await wait(EXTRACTION_REFRESH_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops and tells the page when the extraction can no longer be opened", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 } as Response);
    render(view({ status: "queued" }));

    await wait(EXTRACTION_REFRESH_MS * 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it("keeps the last state after a failed read and tries again", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fetchMock.mockResolvedValueOnce({ ok: false } as Response);
    fetchMock.mockResolvedValueOnce(answer(view({ status: "running" })));
    const { result } = render(view({ status: "queued" }));

    await wait();
    await wait();
    expect(result.current.extraction.status).toBe("queued");
    await wait();
    expect(result.current.extraction.status).toBe("running");
  });

  it("has one request at a time", async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));
    render(view({ status: "running" }));

    await wait(EXTRACTION_REFRESH_MS * 3);
    await setHidden(true);
    await setHidden(false);
    await wait(EXTRACTION_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rests while the tab is hidden and reads at once when it comes back", async () => {
    fetchMock.mockResolvedValue(answer(view({ status: "running" })));
    render(view({ status: "running" }));

    await setHidden(true);
    await wait(EXTRACTION_REFRESH_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
    await setHidden(false);
    await wait(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores an answer that comes after the page moved on", async () => {
    let respond: (response: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
    );
    const hook = render(view({ uid: "ex1", status: "running" }));
    await wait();

    hook.rerender(view({ uid: "ex2", status: "done" }));
    await act(async () => respond(answer(view({ uid: "ex1", status: "failed" }))));

    expect(hook.result.current.extraction).toMatchObject({ uid: "ex2", status: "done" });
  });
});
