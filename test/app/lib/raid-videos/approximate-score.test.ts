import { describe, expect, it } from "@jest/globals";
import type { RaidVideoClassification } from "~/domain/raid-video";
import { approximateClassificationScore } from "~/lib/raid-videos/approximate-score.server";

const base: RaidVideoClassification = {
  model: "m",
  promptVersion: "v",
  kind: "run",
  raidType: "total_assault",
  mock: false,
  boss: "hod",
  armors: [],
  difficulty: null,
  score: null,
  terrain: null,
  region: null,
  auto: null,
};

function approximate(
  title: string,
  score: number | null,
  extra: Partial<RaidVideoClassification> = {},
  description: string | null = null,
) {
  return approximateClassificationScore({ ...base, ...extra, score }, { title, description });
}

describe("approximate classifier scores", () => {
  it("scales a bare number of four digits in 万", () => {
    expect(approximate("ホド INSANE 2609.7", 26097000, { difficulty: "INSANE" })).toBe(26097000);
    expect(approximate("ホド Lunatic 5292+", 52920000)).toBe(52920000);
    // The classifier's scale is not used: 5,165,000 picks "5165+" by its digits.
    expect(approximate("ホド Lunatic 5165+", 5165000)).toBe(51650000);
  });

  it("scales a written unit", () => {
    expect(approximate("ホド TORMENT 4000万", 40000000)).toBe(40000000);
    expect(approximate("호드 토먼트 3985만", 39850000)).toBe(39850000);
    expect(approximate("호드 토먼트 4000w", 40000000)).toBe(40000000);
    expect(approximate("ホド TORMENT ４０００万", 40000000)).toBe(40000000);
    // The classifier left out a zero: 40,010,000 for 40.001M.
    expect(approximate("Hod Torment 40.001M", 40010000)).toBe(40001000);
    expect(
      approximate("대결전 호버크래프트 특수장갑 토먼트 3986만", 39860000, {
        raidType: "elimination",
        boss: "hovercraft",
      }),
    ).toBe(39860000);
  });

  it("scales a five-digit number in 千", () => {
    expect(approximate("ホド LUNATIC 52912", 52912000, { difficulty: "LUNATIC" })).toBe(52912000);
    // In total assault a five-digit number in 万 is never a score, so it is read in 千.
    expect(approximate("ホド 10761", 10761000)).toBe(10761000);
    expect(
      approximate("대결전 호버크래프트 특수장갑 토먼트 39865", 39865000, {
        raidType: "elimination",
        boss: "hovercraft",
      }),
    ).toBe(39865000);
  });

  it("takes no elimination three-armor total", () => {
    const elimination = (boss: string) => ({ raidType: "elimination" as const, boss });
    expect(approximate("ビナー 大決戦 1億0772万", 107720000, elimination("binah"))).toBeNull();
    expect(
      approximate("[블루아카] 호버크래프트 대결전 2차 토토인 플래 택틱 (1.07억)", 107000000, elimination("hovercraft")),
    ).toBeNull();
    expect(
      approximate("【ブルアカ】大決戦ヒエロニムス 上振れ9550万【簡易解説】", 95500000, elimination("hieronymus")),
    ).toBeNull();
    // A five-digit number in 万 (1억 761만) is the total; it is not read in 千 as 10,761,000 either.
    expect(approximate("실내 호드 대결전 10761", 107610000, elimination("hod"))).toBeNull();
    expect(approximate("실내 호드 대결전 10761", 10761000, elimination("hod"))).toBeNull();
    expect(
      approximate("[블루 아카이브] 대결전 야외 비나 3속성 10772 (대결전 Season 36)", 107720000, elimination("binah")),
    ).toBeNull();
  });

  it("reads grouped thousands before a unit and a decimal comma before M", () => {
    expect(approximate("그레고리오 토먼트 4,000만점", 40000000, { boss: "gregorius" })).toBe(40000000);
    expect(approximate("Hod lunatic indoor 3 team clear 52,6m", 52600000, { difficulty: "Lunatic" })).toBe(52600000);
    expect(approximate("Kaiten LUNATIC Urban 49,5m", 49500000, { boss: "kaiten" })).toBe(49500000);
  });

  it("reads the title and the description apart", () => {
    // The description's first word is not the title's last number's damage word or time unit.
    expect(approximate("総力戦ドラム缶ガニ INSANE 2802.6万 ", 28026000, { boss: "drumbarka" }, "前半戦、")).toBe(
      28026000,
    );
    expect(approximate("총력전 드럼통 게 토먼트 2팟 3994.6", 39946000, { boss: "drumbarka" }, "시가지 경장특장")).toBe(
      39946000,
    );
  });

  it("scales one comma group in 千", () => {
    expect(approximate("ホド TORMENT 40,016⬆", 40016000)).toBe(40016000);
  });

  it("takes the number the classifier chose, from the title or the description", () => {
    expect(approximate("ホド 4000万 / 5292+", 52920000)).toBe(52920000);
    expect(approximate("ホド Lunatic", 52920000, {}, "スコア 5292+")).toBe(52920000);
    expect(approximate("ホド Lunatic", null, {}, "スコア 5292+")).toBeNull();
    expect(approximate("ホド Lunatic 5292+", 51650000)).toBeNull();
    // The classifier dropped the decimals; the written number keeps them.
    expect(approximate("ホド TORMENT 4013.8", 4013, { difficulty: "TORMENT" })).toBe(40138000);
    expect(approximate("시가지 드럼통 게 인세인 2팟 2813.4", 2813, { boss: "drumbarka", difficulty: "INSANE" })).toBe(
      28134000,
    );
  });

  it("leaves out damage, years, dates and times", () => {
    expect(approximate("ホド TORMENT 4750万↑削り", 47500000)).toBeNull();
    expect(approximate("ホド 1.26億削り", 126000000)).toBeNull();
    expect(approximate("ホド 後半 4500万", 45000000)).toBeNull();
    expect(approximate("호드 딜량 4500만", 45000000)).toBeNull();
    expect(approximate("ビナー貫通tor 3953想定前半", 3953, { raidType: "elimination", boss: "binah" })).toBeNull();
    // A half before its time labels the time, not damage.
    expect(approximate("ホド TMT 39916想定 前半0:55 後半2:05", 39916000, { difficulty: "TORMENT" })).toBe(39916000);
    expect(approximate("ホド 2026 INSANE", 20260000)).toBeNull();
    expect(approximate("ホド 2026.12 INSANE", 20261200)).toBeNull();
    expect(approximate("ホド 2026/12/10", 20261210)).toBeNull();
    expect(approximate("ホド 20:26", 20260000)).toBeNull();
  });

  it("takes only a score possible for the raid", () => {
    // Second-half damage on the train boss: not one clear's score.
    expect(approximate("ナイトメアトレイン 9240万", 92400000, { boss: "nightmare_train" })).toBeNull();
    // Possible at Lunatic, not at the Torment the classifier read.
    expect(approximate("ホド TORMENT 5292+", 52920000, { difficulty: "TORMENT" })).toBeNull();
    expect(approximate("ホド 4000万", 40000000, { raidType: "unlimit" })).toBeNull();
  });

  it("gives nothing for a score written out in full", () => {
    expect(approximate("ホド TORMENT 39,480,562", 39480562)).toBeNull();
    expect(approximateClassificationScore({ ...base, score: 40000000 }, null)).toBeNull();
  });
});
