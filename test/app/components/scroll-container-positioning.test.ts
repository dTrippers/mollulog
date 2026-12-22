import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "@jest/globals";

// A scroll container clips only the boxes whose containing block is inside it. An absolutely positioned descendant,
// such as `sr-only` text, whose nearest positioned ancestor is outside the scroller keeps its place in the scrolled
// content but is laid out against that outer box, so it widens the page instead of scrolling with the content. The
// /raids video carousel (980px) and then the clear chart (1048px) both made a 375px page scroll sideways this way.
// Every class string that makes a horizontal scroller must therefore also position it.

const appRoot = join(process.cwd(), "app");
const scrollerClass = /(?<![\w-])overflow-(?:x-)?(?:auto|scroll)(?![\w-])/;
const positionedClass = /(?<![\w-])(?:relative|absolute|fixed|sticky)(?![\w-])/;
const stringLiteral = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function unpositionedScrollers(source: string): string[] {
  return [...source.matchAll(stringLiteral)]
    .map(([literal]) => literal)
    .filter((literal) => scrollerClass.test(literal) && !positionedClass.test(literal));
}

describe("scroll container positioning", () => {
  it("finds a scroller class string without a position and accepts one with it", () => {
    expect(unpositionedScrollers(`<div className="flex overflow-x-auto pb-1">`)).toEqual([
      `"flex overflow-x-auto pb-1"`,
    ]);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the string is source text with a template literal.
    expect(unpositionedScrollers("className={`overflow-auto ${tone}`}")).toEqual(["`overflow-auto ${tone}`"]);
    expect(unpositionedScrollers(`<div className="relative flex overflow-x-auto pb-1">`)).toEqual([]);
    expect(unpositionedScrollers(`<div className="sticky overflow-x-scroll">`)).toEqual([]);
    expect(unpositionedScrollers(`<div className="overflow-y-auto overflow-x-hidden">`)).toEqual([]);
  });

  it("positions every horizontal scroller so absolutely positioned content scrolls inside it", () => {
    const violations = sourceFiles(appRoot).flatMap((path) =>
      unpositionedScrollers(readFileSync(path, "utf8")).map(
        (literal) => `${relative(process.cwd(), path)}: ${literal}`,
      ),
    );

    expect(violations).toEqual([]);
  });
});
