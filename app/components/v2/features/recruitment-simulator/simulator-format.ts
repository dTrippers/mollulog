import type { SiteLanguage } from "~/lib/site-language";

// Below this a probability is a rounding remainder of the sums, not a chance.
const IMPOSSIBLE_PROBABILITY = 1e-9;

/** A probability as the screen writes it: never a rounded 0% or 100% for a run that can still go either way. */
export function formatProbability(probability: number, language: SiteLanguage = "ko"): string {
  if (probability < IMPOSSIBLE_PROBABILITY) return "0%";
  if (probability >= 0.99995) return "100%";
  if (probability > 0.995) return `${(probability * 100).toFixed(1)}%`;
  if (probability >= 0.01) return `${Math.round(probability * 100)}%`;
  if (probability >= 0.001) return `${(probability * 100).toFixed(1)}%`;
  if (language === "ja") return "0.1%未満";
  return language === "ko" ? "0.1% 미만" : "<0.1%";
}

/** Every site language groups digits the same way. */
export function formatCount(value: number): string {
  return value.toLocaleString("ko-KR");
}

/** The ★3 share of the pulls made, to one decimal. */
export function formatTier3Rate(tier3: number, pulls: number): string {
  return pulls === 0 ? "0.0%" : `${((tier3 / pulls) * 100).toFixed(1)}%`;
}

/**
 * Tick positions of a pulls axis, on round steps. The labels have to fit a phone: at most seven of them, or five on an axis
 * past 1,000 pulls, where most have four digits.
 */
export function getAxisTicks(axisMax: number): number[] {
  let step = axisMax <= 200 ? 50 : axisMax <= 500 ? 100 : 200;
  const maxSteps = axisMax <= 1000 ? 6 : 4;
  while (axisMax / step > maxSteps) step = String(step).startsWith("2") ? step * 2.5 : step * 2;
  const ticks: number[] = [];
  for (let pulls = 0; pulls <= axisMax; pulls += step) ticks.push(pulls);
  return ticks;
}

/** Tick values of a probability axis whose highest bar is `tallest`: 0 and at most three round steps above it. */
export function getProbabilityTicks(tallest: number): number[] {
  let unit = 1e-6;
  while (unit * 10 * 3 < tallest) unit *= 10;
  const step = [1, 2, 5, 10].map((factor) => factor * unit).find((value) => value * 4 > tallest) ?? 10 * unit;
  const ticks: number[] = [];
  for (let index = 0; index * step <= tallest; index++) ticks.push(index * step);
  return ticks;
}
