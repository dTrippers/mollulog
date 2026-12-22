import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { AronaGradientMark, AronaMark } from "~/components/v2/features/ai/AronaMark";

describe("Arona Intelligence mark", () => {
  it("fills the gradient mark sky into purple across the mark's own box", () => {
    const markup = renderToStaticMarkup(<AronaGradientMark />);
    expect(markup).toContain('gradientUnits="userSpaceOnUse" x1="6.5" y1="1.5" x2="19.5" y2="23.5"');
    expect(markup).toContain('<stop offset="0" stop-color="var(--v2-ai-sky)"></stop>');
    expect(markup).toContain('<stop offset="0.4" stop-color="var(--v2-ai-sky)"></stop>');
    expect(markup).toContain('<stop offset="1" stop-color="var(--v2-ai-to)"></stop>');
  });

  it.each([
    ["AronaMark", AronaMark],
    ["AronaGradientMark", AronaGradientMark],
  ] as const)("%s stays still unless animated", (_name, Mark) => {
    const still = renderToStaticMarkup(<Mark />);
    expect(still).not.toContain("v2-arona-");
    expect(still).not.toContain("overflow-visible");

    const markup = renderToStaticMarkup(<Mark animated size="lg" />);
    expect(markup).toMatch(/^<svg [^>]*class="shrink-0 overflow-visible"/);
    expect(markup).toMatch(/<g class="v2-arona-loop-left"><path [^>]*transform="translate\(10\.3 9\.5\) rotate\(-8\)"/);
    expect(markup).toMatch(/<g class="v2-arona-loop-right"><path [^>]*transform="translate\(13\.9 9\.9\) rotate\(42\)"/);
    expect(markup).toMatch(/<g class="v2-arona-halo"><ellipse cx="12" cy="2\.3"/);
  });
});
