/** A share as a percentage with one decimal under 10%, such as "4.2%" or "38%". */
export function formatShare(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0%";
  if (ratio < 0.0005) return "<0.1%";
  const percent = ratio * 100;
  if (percent < 10) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}
