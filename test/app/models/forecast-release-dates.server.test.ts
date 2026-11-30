import { describe, expect, it, jest } from "@jest/globals";
import { getKoreanRecruitmentPoolStudents, koreanReleaseAt } from "~/models/forecast-release-dates.server";
import { getRecruitmentPoolStudents } from "~/models/recruitment";
import { readForecastReleaseDates } from "~/models/recruitment-pages.server";

jest.mock("~/lib/cache", () => ({
  ...jest.requireActual<typeof import("~/lib/cache")>("~/lib/cache"),
  fetchLazySourceCached: jest.fn(async (_env: unknown, _key: string, fn: () => Promise<unknown>) =>
    JSON.parse(JSON.stringify(await fn())),
  ),
}));
jest.mock("~/models/recruitment", () => ({ getRecruitmentPoolStudents: jest.fn() }));
jest.mock("~/models/recruitment-pages.server", () => ({ readForecastReleaseDates: jest.fn() }));

const env = {} as Env;

describe("Korean release dates", () => {
  it("keeps BAQL's GL release time and falls back to the forecast release date", () => {
    const dates = new Map([
      ["forecast", "2027-03-09T02:00:00.000Z"],
      ["baql", "2027-01-01T00:00:00.000Z"],
    ]);

    expect(koreanReleaseAt("2026-01-01T00:00:00.000Z", dates, "baql")).toBe("2026-01-01T00:00:00.000Z");
    expect(koreanReleaseAt(null, dates, "forecast")).toBe("2027-03-09T02:00:00.000Z");
    expect(koreanReleaseAt(null, dates, "unknown")).toBeNull();
  });

  it("gives the recruitment pool's unreleased students their forecast release date, through the cache", async () => {
    jest.mocked(readForecastReleaseDates).mockResolvedValue(new Map([["10146", "2027-03-09T02:00:00.000Z"]]) as never);
    jest.mocked(getRecruitmentPoolStudents).mockResolvedValue([
      { uid: "10146", releaseAt: null },
      { uid: "10001", releaseAt: "2021-02-04T02:00:00.000Z" },
      { uid: "20000", releaseAt: null },
    ] as never);

    await expect(getKoreanRecruitmentPoolStudents(env)).resolves.toEqual([
      { uid: "10146", releaseAt: "2027-03-09T02:00:00.000Z" },
      { uid: "10001", releaseAt: "2021-02-04T02:00:00.000Z" },
      { uid: "20000", releaseAt: null },
    ]);
  });
});
