import { describe, expect, it } from "@jest/globals";
import { gameTerms } from "~/locales";

describe("English game terms", () => {
  const tables = Object.keys(gameTerms.ko) as (keyof typeof gameTerms.ko)[];

  it.each(tables)("has the same %s keys as the Korean table and no Korean text", (table) => {
    const korean = gameTerms.ko[table] as Record<string, string>;
    const english = gameTerms.en[table] as Record<string, string>;

    expect(Object.keys(english).sort()).toEqual(Object.keys(korean).sort());
    for (const text of Object.values(english)) {
      expect(text).toMatch(/\S/);
      expect(text).not.toMatch(/[가-힣]/);
    }
  });
});
