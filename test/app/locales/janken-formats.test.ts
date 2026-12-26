import { describe, expect, it } from "@jest/globals";
import { formatJankenPresetScore, formatJankenScore, formatJankenTier } from "~/locales/event-shop-messages";

describe("janken score and tier formats", () => {
  it("shortens a score in 만 units in Korean and compact units in English", () => {
    expect(formatJankenScore(0, "ko")).toBe("0만");
    expect(formatJankenScore(10_000_000, "ko")).toBe("1,000만");
    expect(formatJankenScore(1_750_000, "en")).toBe("1.75M");
  });

  it("writes the Korean reward tier option without a thousands separator", () => {
    expect(formatJankenPresetScore(10_000_000, "ko")).toBe("1000만");
    expect(formatJankenPresetScore(1_750_000, "en")).toBe("1.75M");
  });

  it("names a tier by stars up to 5 and by the exclusive weapon's level above it", () => {
    expect(formatJankenTier(5, "ko")).toBe("5성");
    expect(formatJankenTier(6, "ko")).toBe("고유무기 1");
    expect(formatJankenTier(5, "en")).toBe("5★");
    expect(formatJankenTier(6, "en")).toBe("Exclusive Weapon 1");
  });
});
