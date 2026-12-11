import { isPossibleEliminationTotalScore, isPossibleRaidClearScore } from "~/domain/raid-score";
import type { RaidVideoClassification } from "~/domain/raid-video";
import {
  acceptedClassificationScore,
  type ClassificationInput,
  classificationDescriptionInput,
  statedDifficulty,
} from "./title-classifier.server";

type RaidContext = {
  raidType: "total_assault" | "elimination";
  boss: string;
  difficulty: ReturnType<typeof statedDifficulty>;
};

// Dates and times, whose numbers are never scores: 2026/12/10, 2026.12 (a year and month), 12/10, 12月10日, 1:58.067,
// 3分, 2026年. A time unit follows a number of up to three digits at once ("3994.6 시가지" is a score before a word).
// A half before its time ("前半0:55") labels the time, so it goes too and does not make a number before it damage.
const DATE_OR_TIME = new RegExp(
  [
    String.raw`(?:前半|後半|전반|후반)\s?(?=\d{1,2}:\d{2})`,
    String.raw`(?<![\d.,])\d{2,4}[./\-]\d{1,2}[./\-]\d{1,2}(?!\d)`,
    String.raw`(?<![\d.,])(?:202\d|2030)[./\-]\s?(?:0?[1-9]|1[0-2])(?![\d.,]|\s?[万만億억MmWw])`,
    String.raw`(?<![\d.,])\d{1,2}[/月]\s?\d{1,2}日?(?!\d)`,
    String.raw`(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?`,
    String.raw`(?<![\d.,])\d{4}\s?[年년]`,
    String.raw`(?<![\d.,])\d{1,3}(?:\.\d+)?(?:月|日|時間?|分|秒|월|일|시간?|분|초)`,
  ].join("|"),
  "g",
);

// In priority order at one position: 億/억 with an optional 万/만 part; 万/만/w or M/m (the number may group its
// thousands, "4,000万", or write its decimals after a comma before M, "52,6m"); one comma group ("40,016"); a bare number
// of four or five digits with optional decimals.
const ABBREVIATED_SCORE =
  /(?<![\d.,])(?:(\d+(?:\.\d+)?)\s?[億억](?:\s?(\d+(?:\.\d+)?)\s?[万만])?|(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:,\d{1,2}(?=\s?[Mm])|\.\d+)?)\s?(?:([万만]|[wW](?![a-zA-Z]))|M|m(?![a-z]))|(\d{1,3}),(\d{3})(?![.,]?\d)|(\d{4,5})((?:\.\d+)?)(?![.,]?\d))/g;

// Words that make a number next to them damage dealt, not a score. A word between the number and the damage word
// ("4000万以上削り", "3953想定前半", a half's expected score) keeps it damage.
const DAMAGE_WORDS = "削り|削|ダメージ|damage|데미지|딜량|前半|後半|전반|후반";
const DAMAGE_AFTER = new RegExp(
  String.raw`^[^\p{L}\p{N}]{0,3}(?:以上|이상|想定|예상)?[^\p{L}\p{N}]{0,3}(?:${DAMAGE_WORDS})`,
  "iu",
);
const DAMAGE_BEFORE = new RegExp(String.raw`(?:${DAMAGE_WORDS})[^\p{L}\p{N}]{0,3}$`, "iu");

const YEAR_MIN = 2020;
const YEAR_MAX = 2030;

function scaled(written: string, unit: number): number {
  return Math.round(Number(written.replace(/,(?=\d{3})/g, "").replace(",", ".")) * unit);
}

/**
 * The abbreviated scores written in `text`, scaled: 万/만/w ×10,000, 億/억 ×100,000,000 (with a following 万 part),
 * M/m ×1,000,000, one comma group ("40,016") ×1,000, a bare four-digit number (decimals allowed) ×10,000 and a bare
 * five-digit number ×1,000. A bare five-digit number that is possible in 万 is an elimination three-armor total
 * ("10761" for 107,610,000; any five digits in 万 exceed one clear): it is left out, not read in 千.
 * Dates, times, years 2020–2030 and numbers next to damage words (削り, ダメージ, 前半/後半, 데미지, 딜량...) are left out.
 */
function abbreviatedScores(rawText: string, raid: RaidContext): number[] {
  const text = rawText.normalize("NFKC").replace(DATE_OR_TIME, (date) => " ".repeat(date.length));
  const scores: number[] = [];
  for (const match of text.matchAll(ABBREVIATED_SCORE)) {
    const [whole, oku, okuMan, unitNumber, man, commaHigh, commaLow, bare = "", bareDecimals = ""] = match;
    const start = match.index;
    const end = start + whole.length;
    let value: number;
    if (oku !== undefined) {
      value = scaled(oku, 100_000_000) + (okuMan !== undefined ? scaled(okuMan, 10_000) : 0);
    } else if (unitNumber !== undefined) {
      value = scaled(unitNumber, man !== undefined ? 10_000 : 1_000_000);
    } else if (commaHigh !== undefined) {
      value = Number(`${commaHigh}${commaLow}`) * 1_000;
    } else {
      const integer = Number(bare);
      if (bare.length === 4 && !bareDecimals && integer >= YEAR_MIN && integer <= YEAR_MAX) continue;
      const written = `${bare}${bareDecimals}`;
      if (bare.length === 4) {
        value = scaled(written, 10_000);
      } else if (
        raid.raidType === "elimination" &&
        isPossibleEliminationTotalScore(raid.boss, scaled(written, 10_000))
      ) {
        continue;
      } else {
        value = scaled(written, 1_000);
      }
    }
    if (DAMAGE_AFTER.test(text.slice(end, end + 8)) || DAMAGE_BEFORE.test(text.slice(Math.max(0, start - 8), start))) {
      continue;
    }
    if (value > 0 && Number.isSafeInteger(value)) scores.push(value);
  }
  return scores;
}

/** A number's significant digits: its digits without the trailing zeros. */
function significantDigits(value: number): string {
  return String(value).replace(/0+$/, "");
}

/** Whether `a` and `b` differ by one zero digit written or left out ("40001" and "4001"). */
function differByOneZero(a: string, b: string): boolean {
  const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
  if (longer.length !== shorter.length + 1) return false;
  for (let i = 0; i < longer.length; i++) {
    if (longer[i] === "0" && longer.slice(0, i) + longer.slice(i + 1) === shorter) return true;
  }
  return false;
}

/**
 * The approximate score of a classified video: the abbreviated score in its title or the description the classifier
 * read ("2609.7", "4000万", "5292+", "52912", "40.001M") that the classifier chose as the score, scaled by the code,
 * or null. The classifier's score picks the written number by its significant digits (the classifier may scale it
 * wrongly: "40.001M" as 40,010,000, "5165+" as 5,165,000, or drop its decimals: "4013.8" as 4013), so a number the
 * classifier did not choose is never taken.
 * The scaled score must be one clear's score of the boss at the one difficulty the classifier read (in elimination one
 * armor's, never the three armors' total). A video whose score acceptedClassificationScore takes as written in full
 * has no approximate score.
 */
export function approximateClassificationScore(
  classification: RaidVideoClassification,
  input: ClassificationInput | null,
): number | null {
  const { score, raidType, boss } = classification;
  if (score === null || !input || (raidType !== "total_assault" && raidType !== "elimination")) return null;
  if (acceptedClassificationScore(classification, input) !== null) return null;
  const raid: RaidContext = { raidType, boss, difficulty: statedDifficulty(classification.difficulty) };
  // The title and the description are read apart, so that a number ending the title never takes the description's first
  // word ("前半", "시가지") as its own.
  const candidates = [
    ...abbreviatedScores(input.title, raid),
    ...abbreviatedScores(classificationDescriptionInput(input.description), raid),
  ];
  const chosen = significantDigits(score);
  let matched = candidates.filter((value) => significantDigits(value) === chosen);
  if (matched.length === 0) matched = candidates.filter((value) => differByOneZero(significantDigits(value), chosen));
  // The classifier may drop the decimals of a score written in 万/만 ("4013.8" as 4013): the written number keeps them.
  if (matched.length === 0) {
    matched = candidates.filter((value) => significantDigits(Math.floor(value / 10_000)) === chosen);
  }
  const possible = [...new Set(matched.filter((value) => isPossibleRaidClearScore(boss, raid.difficulty, value)))];
  return possible.length === 1 ? (possible[0] ?? null) : null;
}
