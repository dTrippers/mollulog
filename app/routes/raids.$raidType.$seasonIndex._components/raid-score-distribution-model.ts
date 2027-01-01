import type { SiteLanguage } from "~/lib/site-language";
import type { ClearTimeDistribution } from "~/lib/ranks/clear-time-distribution";

// The season card's 점수 · 클리어 시간 분포: pure layout and selection math, kept apart from React so it can be tested.
//
// Time runs in tenths of a second. Tenth index k holds the clear times above k/10 s up to (k+1)/10 s, which is one
// score range per difficulty: score = floor + scorePerSecond × (time budget − clear time). A faster clear has a smaller
// k and a higher score, and a higher difficulty has higher scores than every record of a lower one.

// D1: at most 120 bars on screen, shared by the difficulties in view.
export const BAR_LIMIT = 120;
// P12: every difficulty in view keeps room for its unit label and one time tick.
export const MIN_SEGMENT_PX = 78;
export const SEGMENT_GAP_PX = 14;
// P8: a zoom is never narrower than a second.
export const MIN_ZOOM_TENTHS = 10;

// D1: bar widths, 0.1 s to 30 s, then 1, 2 and 5 minutes.
const BIN_TENTHS = [1, 2, 5, 10, 20, 50, 100, 150, 300, 600, 1200, 3000];
// D2: tick intervals, 0.1 s to 30 s, then 1, 2, 5 and 10 minutes.
const TICK_TENTHS = [1, 2, 5, 10, 20, 50, 100, 150, 300, 600, 1200, 3000, 6000];
// The x-axis label font is 11px; this is the width of one digit or colon, used to keep labels apart.
const TICK_CHAR_PX = 6.4;
const TICK_MIN_GAP_PX = 8;

export type DistributionBand = {
  difficulty: string;
  floorScore: number;
  scorePerTenth: number;
  minScore: number;
  maxScore: number;
  sampleCount: number;
  // The tenth index of the band's fastest (kMin) and slowest (kMax) record.
  kMin: number;
  kMax: number;
};

export type DistributionModel = {
  budgetTenths: number;
  // Lowest scores first, which is the order the segments run from left to right.
  bands: DistributionBand[];
  totalCount: number;
  seasonMaxScore: number;
};

// One difficulty's part of the view: tenth indexes a..b (inclusive). `scores` is set when the range came from the
// address (or was narrowed by one) and keeps its exact score bounds [gte, lt), clipped to the difficulty's records.
export type DistributionPiece = {
  difficulty: string;
  a: number;
  b: number;
  scores?: { gte: number; lt: number };
};

export type DistributionSource = "band" | "drag";

export type DistributionView = {
  // The 난이도 button the view came from: "all" or a difficulty.
  bandKey: string;
  // null is the whole season.
  pieces: DistributionPiece[] | null;
  source: DistributionSource | null;
};

export const WHOLE_SEASON_VIEW: DistributionView = { bandKey: "all", pieces: null, source: null };

export type PlannedSegment = {
  band: DistributionBand;
  a: number;
  b: number;
  binTenths: number;
};

export type PlannedBar = {
  key: string;
  segmentIndex: number;
  band: DistributionBand;
  // Tenth indexes lo..hi (inclusive).
  lo: number;
  hi: number;
  // The bar's score range [gte, lt), clipped to an address range.
  gte: number;
  lt: number;
};

// The bars of a view, independent of the screen width: one request asks for their counts.
export type DistributionPlan = {
  segments: PlannedSegment[];
  bars: PlannedBar[];
};

export type LaidOutSegment = PlannedSegment & { x0: number; width: number };
export type LaidOutBar = PlannedBar & { x0: number; x1: number };

export type DistributionLayout = {
  segments: LaidOutSegment[];
  bars: LaidOutBar[];
  width: number;
};

export type DistributionBin = { lo: number; hi: number; count: number };

export type BarCount = {
  count: number;
  // "n~m위": 1 + the records with a higher score, through those plus this bar's records. Null for an empty bar.
  rank: [number, number] | null;
};

export function toDistributionModel(distribution: ClearTimeDistribution): DistributionModel {
  const budgetTenths = distribution.timeBudgetSec * 10;
  const bands = distribution.bands
    .filter((band) => band.sampleCount > 0 && band.scorePerSecond > 0)
    .map((band) => {
      const partial = {
        difficulty: band.difficulty,
        floorScore: band.floorScore,
        scorePerTenth: band.scorePerSecond / 10,
        minScore: band.minScore,
        maxScore: band.maxScore,
        sampleCount: band.sampleCount,
      };
      return {
        ...partial,
        kMin: tenthOfScore(budgetTenths, partial, band.maxScore),
        kMax: tenthOfScore(budgetTenths, partial, band.minScore),
      };
    })
    .sort((left, right) => left.floorScore - right.floorScore);
  return {
    budgetTenths,
    bands,
    totalCount: distribution.totalCount,
    seasonMaxScore: bands.reduce((max, band) => Math.max(max, band.maxScore), 0),
  };
}

type BandScoreAxis = Pick<DistributionBand, "floorScore" | "scorePerTenth">;

export function tenthOfScore(budgetTenths: number, band: BandScoreAxis, score: number): number {
  return budgetTenths - 1 - Math.floor((score - band.floorScore) / band.scorePerTenth);
}

// The lowest score of tenth index `hi` (scores are whole numbers, so a fractional bound rounds up).
export function scoreGteOfTenth(budgetTenths: number, band: BandScoreAxis, hi: number): number {
  return Math.ceil(band.floorScore + band.scorePerTenth * (budgetTenths - hi - 1));
}

// The score just above tenth index `lo`.
export function scoreLtOfTenth(budgetTenths: number, band: BandScoreAxis, lo: number): number {
  return Math.ceil(band.floorScore + band.scorePerTenth * (budgetTenths - lo));
}

export function bandOf(model: DistributionModel, difficulty: string): DistributionBand | undefined {
  return model.bands.find((band) => band.difficulty === difficulty);
}

export function wholeBandPiece(band: DistributionBand): DistributionPiece {
  return { difficulty: band.difficulty, a: band.kMin, b: band.kMax };
}

export function viewPieces(model: DistributionModel, view: DistributionView): DistributionPiece[] {
  return view.pieces ?? model.bands.map(wholeBandPiece);
}

export function bandView(model: DistributionModel, bandKey: string): DistributionView {
  const band = bandKey === "all" ? undefined : bandOf(model, bandKey);
  return band ? { bandKey, pieces: [wholeBandPiece(band)], source: "band" } : WHOLE_SEASON_VIEW;
}

// D1: the narrowest bar width that keeps tenth indexes a..b within `limit` bars.
export function pickBinTenths(a: number, b: number, limit: number): number {
  for (const width of BIN_TENTHS) {
    if (Math.floor(b / width) - Math.floor(a / width) + 1 <= limit) {
      return width;
    }
  }
  return BIN_TENTHS[BIN_TENTHS.length - 1];
}

export function planDistribution(model: DistributionModel, pieces: DistributionPiece[]): DistributionPlan {
  const ordered = pieces
    .map((piece) => ({ piece, band: bandOf(model, piece.difficulty) }))
    .filter((entry): entry is { piece: DistributionPiece; band: DistributionBand } => entry.band !== undefined)
    .sort((left, right) => left.band.floorScore - right.band.floorScore);
  const limit = Math.max(1, Math.floor(BAR_LIMIT / Math.max(1, ordered.length)));
  const segments: PlannedSegment[] = [];
  const bars: PlannedBar[] = [];
  for (const { piece, band } of ordered) {
    const binTenths = pickBinTenths(piece.a, piece.b, limit);
    const segmentIndex = segments.length;
    segments.push({ band, a: piece.a, b: piece.b, binTenths });
    // Slower clears (larger k, lower scores) on the left.
    for (let j = Math.floor(piece.b / binTenths); j >= Math.floor(piece.a / binTenths); j -= 1) {
      const lo = Math.max(j * binTenths, piece.a);
      const hi = Math.min(j * binTenths + binTenths - 1, piece.b);
      let gte = scoreGteOfTenth(model.budgetTenths, band, hi);
      let lt = scoreLtOfTenth(model.budgetTenths, band, lo);
      if (piece.scores) {
        gte = Math.max(gte, piece.scores.gte);
        lt = Math.min(lt, piece.scores.lt);
      }
      bars.push({ key: `${band.difficulty}:${lo}-${hi}`, segmentIndex, band, lo, hi, gte, lt });
    }
  }
  return { segments, bars };
}

// P12: segments share the width by bar count, but a narrow one keeps MIN_SEGMENT_PX (or an equal share when the plot is
// too narrow for that).
export function segmentWidths(units: number[], plotWidth: number): number[] {
  if (units.length === 0) {
    return [];
  }
  const gap = units.length > 1 ? SEGMENT_GAP_PX : 0;
  const usable = Math.max(0, plotWidth - gap * (units.length - 1));
  if (units.length === 1) {
    return [usable];
  }
  const minWidth = Math.min(MIN_SEGMENT_PX, usable / units.length);
  const fixed = new Set<number>();
  for (let pass = 0; pass <= units.length; pass += 1) {
    const freeUnits = units.reduce((sum, unit, index) => (fixed.has(index) ? sum : sum + unit), 0);
    const freeWidth = usable - fixed.size * minWidth;
    let changed = false;
    units.forEach((unit, index) => {
      if (!fixed.has(index) && freeUnits > 0 && freeWidth * (unit / freeUnits) < minWidth) {
        fixed.add(index);
        changed = true;
      }
    });
    if (!changed) {
      return units.map((unit, index) =>
        fixed.has(index) || freeUnits <= 0 ? minWidth : freeWidth * (unit / freeUnits),
      );
    }
  }
  return units.map(() => usable / units.length);
}

export function xOfTenth(segment: LaidOutSegment, tenth: number): number {
  return segment.x0 + ((segment.b + 1 - tenth) / (segment.b + 1 - segment.a)) * segment.width;
}

export function layoutDistribution(plan: DistributionPlan, plotWidth: number): DistributionLayout {
  const gap = plan.segments.length > 1 ? SEGMENT_GAP_PX : 0;
  const widths = segmentWidths(
    plan.segments.map((segment) => (segment.b + 1 - segment.a) / segment.binTenths),
    plotWidth,
  );
  let x = 0;
  const segments = plan.segments.map((segment, index) => {
    const laidOut = { ...segment, x0: x, width: widths[index] };
    x += widths[index] + gap;
    return laidOut;
  });
  const bars = plan.bars.map((bar) => {
    const segment = segments[bar.segmentIndex];
    return { ...bar, x0: xOfTenth(segment, bar.hi + 1), x1: xOfTenth(segment, bar.lo) };
  });
  return { segments, bars, width: plotWidth };
}

// The ascending score bounds of one /v1/score-distribution request: each bar's range, the gap between two
// difficulties, and everything above the view up to the season's top score, so a bar's rank comes from the same
// response. `barBins[i]` is the bin index of bar i (null for a bar with no scores).
export function planDistributionBounds(
  model: DistributionModel,
  plan: DistributionPlan,
): { bounds: number[]; barBins: (number | null)[] } {
  const bounds: number[] = [];
  const barBins: (number | null)[] = [];
  for (const bar of plan.bars) {
    const last = bounds.at(-1);
    if (bar.lt <= bar.gte || (last !== undefined && bar.lt <= last)) {
      barBins.push(null);
      continue;
    }
    if (last === undefined || last < bar.gte) {
      bounds.push(bar.gte);
    }
    barBins.push(bounds.length - 1);
    bounds.push(bar.lt);
  }
  const top = model.seasonMaxScore + 1;
  const last = bounds.at(-1);
  if (last !== undefined && last < top) {
    bounds.push(top);
  }
  return { bounds, barBins };
}

// Each bar's count and rank from the response bins. A bin the response leaves out counts no records.
export function assignBarCounts(bounds: number[], barBins: (number | null)[], bins: DistributionBin[]): BarCount[] {
  const countByLo = new Map(bins.map((bin) => [bin.lo, bin.count]));
  const binCounts = bounds.slice(0, -1).map((lo) => countByLo.get(lo) ?? 0);
  const above: number[] = new Array(binCounts.length).fill(0);
  for (let index = binCounts.length - 2; index >= 0; index -= 1) {
    above[index] = above[index + 1] + binCounts[index + 1];
  }
  return barBins.map((bin) => {
    if (bin === null) {
      return { count: 0, rank: null };
    }
    const count = binCounts[bin] ?? 0;
    return { count, rank: count > 0 ? [above[bin] + 1, above[bin] + count] : null };
  });
}

// A whole-number Y axis in about four steps (no fractional people).
export function niceYAxis(max: number): { top: number; ticks: number[] } {
  if (max <= 0) {
    return { top: 1, ticks: [0] };
  }
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(
    1,
    [1, 2, 2.5, 5, 10]
      .map((multiplier) => multiplier * magnitude)
      .filter((value) => Number.isInteger(value))
      .find((value) => value >= raw) ?? 1,
  );
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) {
    ticks.push(value);
  }
  return { top, ticks };
}

export function formatClock(tenths: number, withTenth: boolean): string {
  const total = Math.round(tenths);
  const minute = Math.floor(total / 600);
  const second = Math.floor((total % 600) / 10);
  const tenth = total % 10;
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}${withTenth ? `.${tenth}` : ""}`;
}

export function formatClockMilliseconds(seconds: number): string {
  const total = Math.round(seconds * 1_000);
  const minute = Math.floor(total / 60_000);
  const second = Math.floor((total % 60_000) / 1_000);
  const millisecond = total % 1_000;
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(millisecond).padStart(3, "0")}`;
}

// P1: "0.5초", "1분".
export function formatBinStep(binTenths: number, language: SiteLanguage = "ko"): string {
  const units = {
    ko: { second: "초", minute: "분" },
    en: { second: "s", minute: "m" },
    ja: { second: "秒", minute: "分" },
  }[language];
  return binTenths < 600 ? `${binTenths / 10}${units.second}` : `${binTenths / 600}${units.minute}`;
}

// A bar's clear times, with tenths when the bar or its edges are finer than a second.
export function barTimeLabel(bar: PlannedBar, binTenths: number): string {
  const sub = binTenths < 10 || bar.lo % 10 !== 0 || (bar.hi + 1) % 10 !== 0;
  return `${formatClock(bar.lo, sub)}~${formatClock(bar.hi + 1, sub)}`;
}

export type XTick = {
  key: string;
  label: string;
  x: number;
  // The label's left edge in plot pixels.
  left: number;
};

type TickCandidate = { tenth: number; x: number; label: string };

function tickCandidates(segment: LaidOutSegment): TickCandidate[][] {
  return TICK_TENTHS.filter((interval) => interval >= segment.binTenths && interval % segment.binTenths === 0)
    .map((interval) => {
      const ticks: TickCandidate[] = [];
      for (let tenth = Math.ceil(segment.a / interval) * interval; tenth <= segment.b + 1; tenth += interval) {
        ticks.push({ tenth, x: xOfTenth(segment, tenth), label: formatClock(tenth, interval < 10) });
      }
      return ticks;
    })
    .filter((ticks) => ticks.length > 0);
}

function placeTicks(segment: LaidOutSegment, ticks: TickCandidate[]): XTick[] | null {
  const segmentEnd = segment.x0 + segment.width;
  const placed: XTick[] = [];
  let lastRight = Number.NEGATIVE_INFINITY;
  for (const tick of [...ticks].sort((left, right) => left.x - right.x)) {
    const width = tick.label.length * TICK_CHAR_PX;
    let left = tick.x - width / 2;
    // An edge label is anchored to the edge instead of crossing it.
    if (left < segment.x0) {
      left = Math.max(segment.x0, tick.x - 2);
    }
    if (left + width > segmentEnd) {
      left = Math.min(segmentEnd, tick.x + 2) - width;
    }
    if (left < segment.x0 - 0.5 || left < lastRight + TICK_MIN_GAP_PX) {
      return null;
    }
    placed.push({ key: `${segment.band.difficulty}:${tick.tenth}`, label: tick.label, x: tick.x, left });
    lastRight = left + width;
  }
  return placed;
}

// D2: per segment, the finest nice interval whose 2-7 ticks all fit without overlapping; a candidate may drop its first
// and/or last tick when that one collides with the segment edge. A segment too narrow for two labels keeps one.
export function layoutSegmentTicks(segment: LaidOutSegment): XTick[] {
  const candidates = tickCandidates(segment);
  for (const ticks of candidates) {
    const n = ticks.length;
    for (const [start, end] of [
      [0, n],
      [1, n],
      [0, n - 1],
      [1, n - 1],
    ]) {
      if (end - start < 2 || end - start > 7) {
        continue;
      }
      const placed = placeTicks(segment, ticks.slice(start, end));
      if (placed) {
        return placed;
      }
    }
  }
  const coarsest = candidates.at(-1);
  if (!coarsest) {
    return [];
  }
  const middle = coarsest[Math.floor((coarsest.length - 1) / 2)];
  return (
    placeTicks(segment, [middle]) ?? [
      {
        key: `${segment.band.difficulty}:${middle.tenth}`,
        label: middle.label,
        x: middle.x,
        left: segment.x0 + (segment.width - middle.label.length * TICK_CHAR_PX) / 2,
      },
    ]
  );
}

// The dragged bars as one piece per difficulty.
export function piecesFromBars(bars: PlannedBar[]): DistributionPiece[] {
  const byDifficulty = new Map<string, DistributionPiece>();
  for (const bar of bars) {
    const piece = byDifficulty.get(bar.band.difficulty) ?? { difficulty: bar.band.difficulty, a: bar.lo, b: bar.hi };
    piece.a = Math.min(piece.a, bar.lo);
    piece.b = Math.max(piece.b, bar.hi);
    byDifficulty.set(bar.band.difficulty, piece);
  }
  return [...byDifficulty.values()];
}

// P8: a piece shorter than a second widens to a second around its center, inside lo..hi (the range on screen for that
// difficulty); when lo..hi itself is a second or shorter, the piece takes all of it.
export function widenToSecond(piece: DistributionPiece, lo: number, hi: number): DistributionPiece {
  if (piece.b - piece.a + 1 >= MIN_ZOOM_TENTHS) {
    return piece;
  }
  if (hi - lo + 1 <= MIN_ZOOM_TENTHS) {
    return { ...piece, a: lo, b: hi };
  }
  let a = Math.round((piece.a + piece.b + 1) / 2 - MIN_ZOOM_TENTHS / 2);
  a = Math.min(Math.max(a, lo), hi - MIN_ZOOM_TENTHS + 1);
  return { ...piece, a, b: a + MIN_ZOOM_TENTHS - 1 };
}

// P8 for an address range: shorter than a second of scores, it widens to a second around its center, clipped to the
// difficulty's records.
export function widenAddressPiece(model: DistributionModel, piece: DistributionPiece): DistributionPiece {
  const band = bandOf(model, piece.difficulty);
  if (!band || !piece.scores) {
    return piece;
  }
  const span = MIN_ZOOM_TENTHS * band.scorePerTenth;
  const lo = band.minScore;
  const hi = band.maxScore + 1;
  // A range that already covers a second of tenths stays as it is, even when clipping to the records left its score
  // span short (a drag at the edge of a difficulty), so a drag and a reopen of its address agree.
  if (piece.scores.lt - piece.scores.gte >= span || piece.b - piece.a + 1 >= MIN_ZOOM_TENTHS) {
    return piece;
  }
  let gte: number;
  let lt: number;
  if (hi - lo <= span) {
    gte = lo;
    lt = hi;
  } else {
    gte = Math.round((piece.scores.gte + piece.scores.lt) / 2 - span / 2);
    gte = Math.min(Math.max(gte, lo), hi - span);
    lt = gte + span;
  }
  return {
    difficulty: piece.difficulty,
    a: Math.max(tenthOfScore(model.budgetTenths, band, lt - 1), band.kMin),
    b: Math.min(tenthOfScore(model.budgetTenths, band, gte), band.kMax),
    scores: { gte, lt },
  };
}

// A new drag inside an address range stays inside that range.
export function narrowToPrevious(
  model: DistributionModel,
  piece: DistributionPiece,
  previous: DistributionPiece[] | null,
): DistributionPiece {
  const old = previous?.find((item) => item.difficulty === piece.difficulty && item.scores);
  const band = bandOf(model, piece.difficulty);
  if (!old?.scores || !band) {
    return piece;
  }
  return {
    ...piece,
    scores: {
      gte: Math.max(old.scores.gte, scoreGteOfTenth(model.budgetTenths, band, piece.b)),
      lt: Math.min(old.scores.lt, scoreLtOfTenth(model.budgetTenths, band, piece.a)),
    },
  };
}

// A piece's score range [gte, lt), clipped to its address bounds.
export function pieceScoreRange(model: DistributionModel, piece: DistributionPiece): { gte: number; lt: number } {
  if (piece.scores) {
    return piece.scores;
  }
  const band = bandOf(model, piece.difficulty);
  if (!band) {
    return { gte: 0, lt: 0 };
  }
  return {
    gte: scoreGteOfTenth(model.budgetTenths, band, piece.b),
    lt: scoreLtOfTenth(model.budgetTenths, band, piece.a),
  };
}

// D7/P3: "gte-lt,gte-lt", each pair a score range [gte, lt). The difficulty follows from the score; a pair is clipped
// to each difficulty's actual records, never widened to bar edges. A malformed pair, a pair that touches no difficulty,
// or two separate pairs in one difficulty (one zoom cannot leave out the gap between them) make the whole value invalid.
export function parseRangeParam(model: DistributionModel, value: string): DistributionPiece[] | null {
  const pieces: DistributionPiece[] = [];
  for (const part of value.split(",")) {
    const match = /^(\d+)-(\d+)$/.exec(part.trim());
    if (!match) {
      return null;
    }
    const gte = Number(match[1]);
    const lt = Number(match[2]);
    if (!(gte < lt)) {
      return null;
    }
    let touched = false;
    for (const band of model.bands) {
      if (!(lt > band.minScore && gte <= band.maxScore)) {
        continue;
      }
      const clippedGte = Math.max(gte, band.minScore);
      const clippedLt = Math.min(lt, band.maxScore + 1);
      const a = Math.max(tenthOfScore(model.budgetTenths, band, clippedLt - 1), band.kMin);
      const b = Math.min(tenthOfScore(model.budgetTenths, band, clippedGte), band.kMax);
      if (b >= a) {
        pieces.push({ difficulty: band.difficulty, a, b, scores: { gte: clippedGte, lt: clippedLt } });
        touched = true;
      }
    }
    if (!touched) {
      return null;
    }
  }
  const order = new Map(model.bands.map((band, index) => [band.difficulty, index]));
  pieces.sort(
    (left, right) =>
      (order.get(left.difficulty) ?? 0) - (order.get(right.difficulty) ?? 0) ||
      (left.scores?.gte ?? 0) - (right.scores?.gte ?? 0),
  );
  const merged: DistributionPiece[] = [];
  for (const piece of pieces) {
    const last = merged.at(-1);
    if (last?.scores && piece.scores && last.difficulty === piece.difficulty) {
      if (piece.scores.gte > last.scores.lt) {
        return null;
      }
      last.a = Math.min(last.a, piece.a);
      last.b = Math.max(last.b, piece.b);
      last.scores.lt = Math.max(last.scores.lt, piece.scores.lt);
    } else {
      merged.push({ ...piece, scores: piece.scores ? { ...piece.scores } : undefined });
    }
  }
  return merged.map((piece) => widenAddressPiece(model, piece));
}

export function serializeRangeParam(model: DistributionModel, pieces: DistributionPiece[]): string {
  return pieces
    .map((piece) => {
      const range = pieceScoreRange(model, piece);
      return `${range.gte}-${range.lt}`;
    })
    .join(",");
}

// Dragged pieces as their address reads them back, so a drag shows the same bars, bounds, and address as a reopen of
// that address.
export function normalizeDragPieces(model: DistributionModel, pieces: DistributionPiece[]): DistributionPiece[] {
  return parseRangeParam(model, serializeRangeParam(model, pieces)) ?? pieces;
}

// The view an address carries. Any invalid part opens the whole season, never a half-applied state (P4). `difficulty`
// counts only on a season with more than one difficulty, and a range that leaves it is invalid.
export function viewFromSearch(model: DistributionModel, search: URLSearchParams): DistributionView {
  const difficulty = search.get("difficulty");
  const band =
    difficulty !== null && model.bands.length > 1
      ? model.bands.find((item) => item.difficulty === difficulty)
      : undefined;
  if (difficulty !== null && !band) {
    return WHOLE_SEASON_VIEW;
  }
  const range = search.get("range");
  if (range !== null) {
    const pieces = parseRangeParam(model, range);
    if (!pieces || (band && pieces.some((piece) => piece.difficulty !== band.difficulty))) {
      return WHOLE_SEASON_VIEW;
    }
    return { bandKey: band?.difficulty ?? "all", pieces, source: "drag" };
  }
  return band ? bandView(model, band.difficulty) : WHOLE_SEASON_VIEW;
}

// Writes the view into a copy of the page's query, keeping its other parameters (such as the defense type).
export function searchWithView(
  model: DistributionModel,
  search: URLSearchParams,
  view: DistributionView,
): URLSearchParams {
  const next = new URLSearchParams(search);
  next.delete("difficulty");
  next.delete("range");
  if (view.bandKey !== "all") {
    next.set("difficulty", view.bandKey);
  }
  if (view.pieces && view.source === "drag") {
    next.set("range", serializeRangeParam(model, view.pieces));
  }
  return next;
}

export type ScoreMarker = {
  band: DistributionBand | null;
  timeSec: number;
  // Null when the score is outside the bars on screen (another difficulty, a zoom, or an address range).
  x: number | null;
};

export function scoreMarker(
  model: DistributionModel,
  layout: DistributionLayout | null,
  pieces: DistributionPiece[] | null,
  score: number,
): ScoreMarker {
  const band = model.bands.find((item) => score >= item.minScore && score <= item.maxScore) ?? null;
  if (!band) {
    return { band: null, timeSec: 0, x: null };
  }
  const tenthsLeft = (score - band.floorScore) / band.scorePerTenth;
  const timeSec = (model.budgetTenths - tenthsLeft) / 10;
  const tenth = tenthOfScore(model.budgetTenths, band, score);
  const segment = layout?.segments.find((item) => item.band === band && tenth >= item.a && tenth <= item.b);
  const piece = pieces?.find((item) => item.difficulty === band.difficulty && item.scores);
  const outside = piece?.scores ? score < piece.scores.gte || score >= piece.scores.lt : false;
  return { band, timeSec, x: segment && !outside ? xOfTenth(segment, timeSec * 10) : null };
}

// The previous view's range measured in the new view, for the zoom-out motion.
export function previousRangeInLayout(
  previous: DistributionPiece[] | null,
  layout: DistributionLayout,
): [number, number] | null {
  if (!previous) {
    return null;
  }
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  for (const piece of previous) {
    for (const segment of layout.segments) {
      if (segment.band.difficulty !== piece.difficulty) {
        continue;
      }
      x0 = Math.min(x0, xOfTenth(segment, Math.min(piece.b + 1, segment.b + 1)));
      x1 = Math.max(x1, xOfTenth(segment, Math.max(piece.a, segment.a)));
    }
  }
  return Number.isFinite(x0) ? [x0, x1] : null;
}

export function viewContains(model: DistributionModel, outer: DistributionView, inner: DistributionPiece[]): boolean {
  const pieces = viewPieces(model, outer);
  return inner.every((piece) =>
    pieces.some((item) => item.difficulty === piece.difficulty && item.a <= piece.a && item.b >= piece.b),
  );
}
