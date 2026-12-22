import { describe, expect, it } from "@jest/globals";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";
import { SCORE_DISTRIBUTION_MAX_BINS, scoreDistributionBoundsError } from "~/lib/ranks/score-distribution";
import {
  assignBarCounts,
  BAR_LIMIT,
  bandView,
  barTimeLabel,
  formatBinStep,
  formatClock,
  layoutDistribution,
  layoutSegmentTicks,
  MIN_SEGMENT_PX,
  niceYAxis,
  normalizeDragPieces,
  parseRangeParam,
  pickBinTenths,
  piecesFromBars,
  planDistribution,
  planDistributionBounds,
  SEGMENT_GAP_PX,
  scoreMarker,
  searchWithView,
  segmentWidths,
  serializeRangeParam,
  toDistributionModel,
  viewFromSearch,
  viewPieces,
  WHOLE_SEASON_VIEW,
  widenAddressPiece,
  widenToSecond,
} from "~/routes/raids.$raidType.$seasonIndex._components/raid-score-distribution-model";

// The two bands of JP 총력전 season 92 (special armor), as /v1/clear-time-distribution returned them on 2026-12-15.
const ta92: ClearTimeDistribution = {
  axis: { minSec: 104, maxSec: 2268, binWidthSec: 1, binCount: 0 },
  series: [],
  totalCount: 20000,
  timeBudgetSec: 3600,
  bands: [
    {
      difficulty: "lunatic",
      scorePerSecond: 2880,
      floorScore: 44025000,
      minSec: 510,
      maxSec: 2268,
      minScore: 47861643,
      maxScore: 52926025,
      sampleCount: 3030,
    },
    {
      difficulty: "torment",
      scorePerSecond: 2400,
      floorScore: 31708000,
      minSec: 104,
      maxSec: 127,
      minScore: 40044320,
      maxScore: 40099842,
      sampleCount: 16970,
    },
  ],
} as unknown as ClearTimeDistribution;

const model = toDistributionModel(ta92);
const torment = model.bands[0];
const lunatic = model.bands[1];

describe("toDistributionModel", () => {
  it("orders difficulties by score and finds each one's tenth range", () => {
    expect(model.bands.map((band) => band.difficulty)).toEqual(["torment", "lunatic"]);
    expect(torment).toMatchObject({ scorePerTenth: 240, kMin: 1033, kMax: 1265 });
    expect(lunatic).toMatchObject({ scorePerTenth: 288, kMin: 5093, kMax: 22678 });
    expect(model.seasonMaxScore).toBe(52926025);
  });

  it("leaves out a difficulty without records", () => {
    const empty = toDistributionModel({
      ...ta92,
      bands: [...ta92.bands, { ...ta92.bands[0], difficulty: "insane", sampleCount: 0 }],
    } as ClearTimeDistribution);
    expect(empty.bands.map((band) => band.difficulty)).toEqual(["torment", "lunatic"]);
  });
});

describe("bar width (D1)", () => {
  it("picks the narrowest width within the bar limit", () => {
    expect(pickBinTenths(1033, 1265, 120)).toBe(2);
    expect(pickBinTenths(1033, 1265, 60)).toBe(5);
    expect(pickBinTenths(5093, 22678, 60)).toBe(300);
    expect(pickBinTenths(1200, 1209, 120)).toBe(1);
  });

  it("splits the bar limit between the difficulties in view", () => {
    const whole = planDistribution(model, viewPieces(model, WHOLE_SEASON_VIEW));
    expect(whole.segments.map((segment) => segment.binTenths)).toEqual([5, 300]);
    expect(whole.bars.length).toBeLessThanOrEqual(120);

    const tormentOnly = planDistribution(model, viewPieces(model, bandView(model, "torment")));
    expect(tormentOnly.segments.map((segment) => segment.binTenths)).toEqual([2]);
    expect(tormentOnly.bars.length).toBeLessThanOrEqual(120);
  });

  it("covers each difficulty with adjacent bars, slower clears first", () => {
    const plan = planDistribution(model, viewPieces(model, bandView(model, "torment")));
    expect(plan.bars[0]).toMatchObject({ lo: 1264, hi: 1265 });
    expect(plan.bars.at(-1)).toMatchObject({ lo: 1033, hi: 1033 });
    for (let index = 1; index < plan.bars.length; index += 1) {
      expect(plan.bars[index].hi).toBe(plan.bars[index - 1].lo - 1);
      expect(plan.bars[index].gte).toBe(plan.bars[index - 1].lt);
    }
  });
});

describe("segment widths (P12)", () => {
  it("shares the width by bar count", () => {
    const widths = segmentWidths([60, 20], 800 + SEGMENT_GAP_PX);
    expect(widths[0]).toBeCloseTo(600);
    expect(widths[1]).toBeCloseTo(200);
  });

  it("keeps a narrow difficulty at the minimum width", () => {
    const widths = segmentWidths([118, 2], 375);
    expect(widths[1]).toBeCloseTo(MIN_SEGMENT_PX);
    expect(widths[0] + widths[1] + SEGMENT_GAP_PX).toBeCloseTo(375);
  });

  it("falls back to equal shares when the plot is too narrow for the minimum", () => {
    const widths = segmentWidths([10, 1, 1], 150);
    const share = (150 - 2 * SEGMENT_GAP_PX) / 3;
    expect(widths[1]).toBeCloseTo(share);
    expect(widths[2]).toBeCloseTo(share);
  });
});

describe("x ticks (D2)", () => {
  const cases = [
    { name: "whole season at 1440", view: WHOLE_SEASON_VIEW, width: 1200 },
    { name: "whole season at 375", view: WHOLE_SEASON_VIEW, width: 280 },
    { name: "torment at 375", view: bandView(model, "torment"), width: 280 },
    {
      name: "a one-second zoom at 375",
      view: { bandKey: "torment", pieces: [{ difficulty: "torment", a: 1200, b: 1209 }], source: "drag" as const },
      width: 280,
    },
  ];

  it.each(cases)("places non-overlapping labels inside each segment: $name", ({ view, width }) => {
    const layout = layoutDistribution(planDistribution(model, viewPieces(model, view)), width);
    for (const segment of layout.segments) {
      const ticks = layoutSegmentTicks(segment);
      expect(ticks.length).toBeGreaterThanOrEqual(1);
      let lastRight = Number.NEGATIVE_INFINITY;
      for (const tick of [...ticks].sort((left, right) => left.left - right.left)) {
        expect(tick.left).toBeGreaterThanOrEqual(segment.x0 - 0.5);
        expect(tick.left + tick.label.length * 6.4).toBeLessThanOrEqual(segment.x0 + segment.width + 0.5);
        expect(tick.left).toBeGreaterThan(lastRight);
        lastRight = tick.left + tick.label.length * 6.4;
      }
    }
  });

  it("labels ticks on a nice interval that is a multiple of the bar width", () => {
    const layout = layoutDistribution(planDistribution(model, viewPieces(model, bandView(model, "torment"))), 1200);
    const labels = layoutSegmentTicks(layout.segments[0]).map((tick) => tick.label);
    // Two-second ticks would be twelve, so five seconds is the finest interval that fits seven.
    expect(labels).toEqual(["02:05", "02:00", "01:55", "01:50", "01:45"]);
  });

  it("shows tenths for a sub-second interval", () => {
    const layout = layoutDistribution(planDistribution(model, [{ difficulty: "torment", a: 1200, b: 1209 }]), 1200);
    expect(layoutSegmentTicks(layout.segments[0]).every((tick) => /^\d\d:\d\d\.\d$/.test(tick.label))).toBe(true);
  });
});

describe("labels", () => {
  it("formats clock times, steps and bar ranges", () => {
    expect(formatClock(1245, false)).toBe("02:04");
    expect(formatClock(1245, true)).toBe("02:04.5");
    expect(formatBinStep(5)).toBe("0.5초");
    expect(formatBinStep(300)).toBe("30초");
    expect(formatBinStep(1200)).toBe("2분");
    const bar = planDistribution(model, [{ difficulty: "torment", a: 1240, b: 1249 }]).bars[0];
    expect(barTimeLabel(bar, 1)).toBe("02:04.9~02:05.0");
  });
});

describe("niceYAxis (D5)", () => {
  it("uses whole-number steps", () => {
    expect(niceYAxis(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] });
    expect(niceYAxis(1873)).toEqual({ top: 2000, ticks: [0, 500, 1000, 1500, 2000] });
    expect(niceYAxis(9)).toEqual({ top: 10, ticks: [0, 5, 10] });
    expect(niceYAxis(0)).toEqual({ top: 1, ticks: [0] });
  });
});

describe("request bounds and ranks (D6)", () => {
  it("adds the gap between difficulties and the scores above the view", () => {
    const plan = planDistribution(model, viewPieces(model, WHOLE_SEASON_VIEW));
    const { bounds, barBins } = planDistributionBounds(model, plan);
    for (let index = 1; index < bounds.length; index += 1) {
      expect(bounds[index]).toBeGreaterThan(bounds[index - 1]);
    }
    expect(bounds.length - 1).toBeLessThanOrEqual(200);
    expect(bounds.at(-1)).toBeGreaterThan(model.seasonMaxScore);
    const tormentBars = plan.bars.filter((bar) => bar.band === torment).length;
    // The gap between 토먼트 and 루나틱 is its own bin, so 루나틱's first bar skips one.
    expect(barBins[tormentBars]).toBe((barBins[tormentBars - 1] ?? 0) + 2);
  });

  it("ranks a bar after every record with a higher score", () => {
    const bounds = [10, 20, 30, 40, 50];
    const counts = assignBarCounts(
      bounds,
      [0, 1, 3],
      [
        { lo: 10, hi: 20, count: 4 },
        { lo: 20, hi: 30, count: 0 },
        { lo: 30, hi: 40, count: 2 },
        { lo: 40, hi: 50, count: 3 },
      ],
    );
    expect(counts).toEqual([
      { count: 4, rank: [6, 9] },
      { count: 0, rank: null },
      { count: 3, rank: [1, 3] },
    ]);
  });
});

describe("one-second minimum zoom (P8)", () => {
  it("widens a short drag around its center", () => {
    expect(widenToSecond({ difficulty: "torment", a: 1240, b: 1241 }, 1033, 1265)).toMatchObject({ a: 1236, b: 1245 });
  });

  it("stays inside the range on screen", () => {
    expect(widenToSecond({ difficulty: "torment", a: 1264, b: 1265 }, 1033, 1265)).toMatchObject({ a: 1256, b: 1265 });
    expect(widenToSecond({ difficulty: "torment", a: 1033, b: 1033 }, 1033, 1265)).toMatchObject({ a: 1033, b: 1042 });
  });

  it("takes the whole range when it is a second or shorter", () => {
    expect(widenToSecond({ difficulty: "torment", a: 1100, b: 1101 }, 1100, 1105)).toMatchObject({ a: 1100, b: 1105 });
  });

  it("keeps a drag of a second or longer", () => {
    expect(widenToSecond({ difficulty: "torment", a: 1100, b: 1109 }, 1033, 1265)).toMatchObject({ a: 1100, b: 1109 });
  });

  it("widens a short address range to a second of scores", () => {
    const piece = widenAddressPiece(model, {
      difficulty: "torment",
      a: 1240,
      b: 1240,
      scores: { gte: 40066000, lt: 40066100 },
    });
    expect(piece.scores).toEqual({ gte: 40064850, lt: 40067250 });
    expect(piece.b - piece.a + 1).toBeGreaterThanOrEqual(10);
  });
});

describe("address range (D7/P3/P4)", () => {
  it("round-trips a difficulty's whole range", () => {
    const view = viewFromSearch(model, new URLSearchParams("range=40044160-40100080"));
    expect(view).toEqual({
      bandKey: "all",
      source: "drag",
      pieces: [{ difficulty: "torment", a: 1033, b: 1265, scores: { gte: 40044320, lt: 40099843 } }],
    });
  });

  it("splits a range that spans two difficulties", () => {
    const pieces = parseRangeParam(model, "40080000-48000000");
    expect(pieces?.map((piece) => piece.difficulty)).toEqual(["torment", "lunatic"]);
    expect(pieces?.[0].scores).toEqual({ gte: 40080000, lt: 40099843 });
    expect(pieces?.[1].scores).toEqual({ gte: 47861643, lt: 48000000 });
  });

  it("merges overlapping pairs in one difficulty", () => {
    const pieces = parseRangeParam(model, "40060000-40070000,40065000-40080000");
    expect(pieces).toHaveLength(1);
    expect(pieces?.[0].scores).toEqual({ gte: 40060000, lt: 40080000 });
  });

  it.each([
    ["malformed", "abc"],
    ["reversed", "40080000-40060000"],
    ["empty pair", "40060000-40060000"],
    ["between difficulties", "41000000-42000000"],
    ["above the season", "60000000-61000000"],
    ["two separate pairs in one difficulty", "40050000-40055000,40080000-40085000"],
    ["one bad pair among good ones", "40060000-40070000,x-1"],
  ])("rejects a %s range", (_name, value) => {
    expect(parseRangeParam(model, value)).toBeNull();
  });

  it("opens the whole season for any invalid part", () => {
    expect(viewFromSearch(model, new URLSearchParams("difficulty=insane"))).toBe(WHOLE_SEASON_VIEW);
    expect(viewFromSearch(model, new URLSearchParams("range=1-2"))).toBe(WHOLE_SEASON_VIEW);
    expect(viewFromSearch(model, new URLSearchParams("difficulty=lunatic&range=40060000-40070000"))).toBe(
      WHOLE_SEASON_VIEW,
    );
  });

  it("ignores the difficulty on a single-difficulty season", () => {
    const single = toDistributionModel({ ...ta92, bands: [ta92.bands[1]] } as ClearTimeDistribution);
    expect(viewFromSearch(single, new URLSearchParams("difficulty=torment"))).toBe(WHOLE_SEASON_VIEW);
  });

  it("opens a difficulty and a range inside it", () => {
    expect(viewFromSearch(model, new URLSearchParams("difficulty=torment"))).toEqual(bandView(model, "torment"));
    const view = viewFromSearch(model, new URLSearchParams("difficulty=torment&range=40060000-40070000"));
    expect(view.bandKey).toBe("torment");
    expect(view.source).toBe("drag");
  });

  it("reopens an edge drag with the same bounds and bars", () => {
    // A drag over the slowest bars of 토먼트, widened to a second at the edge of the range on screen.
    const dragged = widenToSecond({ difficulty: "torment", a: 1262, b: 1265 }, 1033, 1265);
    const pieces = normalizeDragPieces(model, [dragged]);
    const address = serializeRangeParam(model, pieces);
    expect(address).toBe("40044320-40046560");
    const reopened = viewFromSearch(model, new URLSearchParams(`difficulty=torment&range=${address}`));
    expect(reopened.pieces).toEqual(pieces);
    expect(pieces).toEqual([{ difficulty: "torment", a: 1256, b: 1265, scores: { gte: 40044320, lt: 40046560 } }]);
    expect(serializeRangeParam(model, reopened.pieces ?? [])).toBe(address);
    const bars = (view: typeof pieces) =>
      planDistribution(model, view).bars.map((bar) => [bar.lo, bar.hi, bar.gte, bar.lt]);
    expect(bars(reopened.pieces ?? [])).toEqual(bars(pieces));
  });

  it("writes only the chart's parameters", () => {
    const base = new URLSearchParams("defenseType=special&difficulty=lunatic&range=1-2");
    expect(searchWithView(model, base, WHOLE_SEASON_VIEW).toString()).toBe("defenseType=special");
    expect(searchWithView(model, base, bandView(model, "torment")).toString()).toBe(
      "defenseType=special&difficulty=torment",
    );
    const drag = viewFromSearch(model, new URLSearchParams("range=40060000-40070000"));
    expect(searchWithView(model, base, drag).get("range")).toBe("40060000-40070000");
  });
});

describe("my score marker (P5)", () => {
  const layout = layoutDistribution(planDistribution(model, viewPieces(model, bandView(model, "torment"))), 600);

  it("places a score inside the view", () => {
    const marker = scoreMarker(model, layout, viewPieces(model, bandView(model, "torment")), 40070000);
    expect(marker.band).toBe(torment);
    expect(marker.timeSec).toBeCloseTo(3600 - (40070000 - 31708000) / 2400);
    expect(marker.x).not.toBeNull();
  });

  it("has no position for another difficulty or outside every difficulty", () => {
    expect(scoreMarker(model, layout, null, 50000000)).toMatchObject({ band: lunatic, x: null });
    expect(scoreMarker(model, layout, null, 42000000)).toMatchObject({ band: null, x: null });
  });

  it("has no position outside an address range", () => {
    const pieces = parseRangeParam(model, "40060000-40070000");
    const zoomed = layoutDistribution(planDistribution(model, pieces ?? []), 600);
    expect(scoreMarker(model, zoomed, pieces, 40070000).x).toBeNull();
    expect(scoreMarker(model, zoomed, pieces, 40065000).x).not.toBeNull();
  });
});

// JP 총력전 season 74 (light armor), the three-difficulty case, as /v1/clear-time-distribution returned it on
// 2026-12-15.
const ta74 = {
  axis: { minSec: 143, maxSec: 2063, binWidthSec: 16, binCount: 120 },
  series: [],
  totalCount: 20000,
  timeBudgetSec: 3600,
  bands: [
    {
      difficulty: "insane",
      scorePerSecond: 1920,
      floorScore: 21016000,
      minSec: 143,
      maxSec: 205,
      minScore: 27534592,
      maxScore: 27654081,
      sampleCount: 11112,
    },
    {
      difficulty: "torment",
      scorePerSecond: 2400,
      floorScore: 31708000,
      minSec: 243,
      maxSec: 1760,
      minScore: 36124002,
      maxScore: 39766002,
      sampleCount: 8248,
    },
    {
      difficulty: "lunatic",
      scorePerSecond: 2880,
      floorScore: 44025000,
      minSec: 330,
      maxSec: 1982,
      minScore: 48687146,
      maxScore: 53442792,
      sampleCount: 640,
    },
  ],
} as unknown as ClearTimeDistribution;

describe("score-distribution request size", () => {
  const MAX_BINS = SCORE_DISTRIBUTION_MAX_BINS;

  function binsOf(seasonModel: ReturnType<typeof toDistributionModel>, pieces: ReturnType<typeof viewPieces>) {
    const plan = planDistribution(seasonModel, pieces);
    const { bounds } = planDistributionBounds(seasonModel, plan);
    return { bins: bounds.length - 1, bars: plan.bars.length, segments: plan.segments.length, bounds };
  }

  // The drag the card commits: the dragged bars per difficulty, widened to a second inside the segment on screen.
  function draggedPieces(layout: ReturnType<typeof layoutDistribution>, from: number, to: number) {
    return piecesFromBars(layout.bars.slice(from, to + 1)).map((piece) => {
      const segment = layout.segments.find((item) => item.band.difficulty === piece.difficulty);
      return widenToSecond(piece, segment?.a ?? piece.a, segment?.b ?? piece.b);
    });
  }

  it("stays within one request for every whole and difficulty view of real seasons", () => {
    for (const distribution of [ta92, ta74]) {
      const seasonModel = toDistributionModel(distribution);
      const views = [WHOLE_SEASON_VIEW, ...seasonModel.bands.map((band) => bandView(seasonModel, band.difficulty))];
      for (const view of views) {
        const { bins, bars, segments, bounds } = binsOf(seasonModel, viewPieces(seasonModel, view));
        expect(bars).toBeLessThanOrEqual(BAR_LIMIT);
        // Bars of one difficulty share their edges, so a request holds the bars, one gap before each difficulty, and
        // the scores above the view.
        expect(bins).toBeLessThanOrEqual(bars + segments);
        expect(bins).toBeLessThanOrEqual(MAX_BINS);
        expect(scoreDistributionBoundsError(bounds)).toBeNull();
      }
    }
  });

  it("stays within one request for every drag across the three-difficulty season, and for a drag inside a drag", () => {
    const seasonModel = toDistributionModel(ta74);
    for (const width of [300, 1000]) {
      const layout = layoutDistribution(
        planDistribution(seasonModel, viewPieces(seasonModel, WHOLE_SEASON_VIEW)),
        width,
      );
      let worst = 0;
      for (let from = 0; from < layout.bars.length; from += 1) {
        for (let to = from; to < layout.bars.length; to += 1) {
          const pieces = draggedPieces(layout, from, to);
          const { bins, bars, segments } = binsOf(seasonModel, pieces);
          expect(bins).toBeLessThanOrEqual(bars + segments);
          worst = Math.max(worst, bins);
        }
      }
      expect(worst).toBeLessThanOrEqual(MAX_BINS);

      // Dragging again across every bar of a three-difficulty zoom.
      const first = draggedPieces(layout, 1, layout.bars.length - 2);
      expect(new Set(first.map((piece) => piece.difficulty)).size).toBe(3);
      const zoomed = layoutDistribution(planDistribution(seasonModel, first), width);
      const second = draggedPieces(zoomed, 0, zoomed.bars.length - 1);
      expect(binsOf(seasonModel, second).bins).toBeLessThanOrEqual(MAX_BINS);
    }
  });

  it("stays within one request for an address range across all three difficulties", () => {
    const seasonModel = toDistributionModel(ta74);
    const pieces = parseRangeParam(
      seasonModel,
      seasonModel.bands.map((band) => `${band.minScore}-${band.maxScore + 1}`).join(","),
    );
    expect(pieces).toHaveLength(3);
    expect(binsOf(seasonModel, pieces ?? []).bins).toBeLessThanOrEqual(MAX_BINS);
  });

  it("leaves room for every difficulty a raid has within the API limit", () => {
    // 노멀 to 루나틱: one gap bin per difficulty on top of BAR_LIMIT bars.
    const difficulties = ["normal", "hard", "very_hard", "hardcore", "extreme", "insane", "torment", "lunatic"];
    expect(BAR_LIMIT + difficulties.length).toBeLessThanOrEqual(MAX_BINS);
  });
});
