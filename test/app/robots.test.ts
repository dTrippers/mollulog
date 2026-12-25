import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "@jest/globals";
import { localizedPath } from "~/lib/site-language";

describe("robots.txt", () => {
  it("disallows the English form of every disallowed path", () => {
    const disallowed = readFileSync(join(__dirname, "../../public/robots.txt"), "utf8")
      .split("\n")
      .filter((line) => line.startsWith("Disallow: "))
      .map((line) => line.slice("Disallow: ".length).trim());
    const korean = disallowed.filter((path) => !path.startsWith("/en/"));

    expect(korean.length).toBeGreaterThan(0);
    expect(disallowed.filter((path) => path.startsWith("/en/"))).toEqual(
      korean.map((path) => localizedPath(path, "en")),
    );
  });
});
