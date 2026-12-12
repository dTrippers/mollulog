import { describe, expect, it } from "@jest/globals";
import { RAID_VIDEO_MODEL } from "~/lib/raid-videos/anthropic.server";
import {
  buildUidByJaName,
  DESCRIPTION_PARTIES_VIDEOS_PER_REQUEST,
  descriptionPartiesRequestParams,
  parseDescriptionParties,
  resolveDescriptionParties,
} from "~/lib/raid-videos/description-parties.server";
import {
  acceptedClassificationScore,
  buildClassificationItems,
  buildClassificationPrompt,
  CLASSIFICATION_PROMPT_VERSION,
  CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO,
  CLASSIFICATION_VIDEOS_PER_REQUEST,
  classificationDescriptionInput,
  classificationRequestParams,
  defenseTypeFromClassification,
  isCollectedClassification,
  parseClassifications,
  statedDifficulty,
  writtenNumbers,
} from "~/lib/raid-videos/title-classifier.server";

const item = {
  i: 0,
  kind: "run",
  raid_type: "elimination",
  mock: false,
  boss: "binah",
  armors: ["heavy", "bogus"],
  difficulty: "torment",
  score: 39480562,
  terrain: "street",
  region: null,
  auto: true,
};

describe("classification", () => {
  it("lists bosses once with Korean and Japanese names and asks for auto from the description", () => {
    const prompt = buildClassificationPrompt([
      { uid: "shirokuro", name: "시로&쿠로", nameJa: "シロ＆クロ" },
      { uid: "binah", name: "비나", nameJa: "ビナー" },
    ]);
    expect(prompt).toContain("binah: 비나 / ビナー\nshirokuro: 시로&쿠로 / シロ＆クロ");
    expect(prompt).toContain("title and description");
    expect(prompt).toContain("- auto: whether the whole clear is played on auto.");
  });

  it("asks for auto only for a whole clear on auto or by hand, with contrasting examples, under v3", () => {
    const prompt = buildClassificationPrompt([]);
    const autoRule = prompt.split("\n").find((line) => line.startsWith("- auto:"))!;
    expect(CLASSIFICATION_PROMPT_VERSION).toBe("title-description-2026-12-v3");
    expect(CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO).toEqual(["title-description-2026-12-v2"]);
    // A whole clear labeled auto, or played by hand.
    for (const label of ["フルオート", "【オート】", "풀오토", "Full Auto", "手動クリア", "수동 클리어"]) {
      expect(autoRule).toContain(`"${label}"`);
    }
    // TL notes about one student or skill: null, not true or false.
    const nullPart = autoRule.slice(autoRule.indexOf("Else null."));
    for (const note of [
      "AUTO カヨコ",
      "オート(スズミ チヒロ)",
      "AUTO〆",
      "オート〆",
      "オート撃ち",
      "Auto連打",
      "セミオート",
      "ほぼオート",
      "아루 오토 택틱",
      "ミカ手動",
    ]) {
      expect(nullPart).toContain(`"${note}"`);
    }
    // The v2 rule that took any auto word as an auto clear is gone.
    expect(prompt).not.toContain("states an auto clear (オート/AUTO/오토/フルオート)");
  });

  it("frames each video as one JSON line with its normalized description", () => {
    expect(
      buildClassificationItems([
        { title: 'a\t"b"', description: "  1行目\n\n2行目\tAUTO  " },
        { title: "c", description: null },
      ]),
    ).toBe(
      'Items (one JSON object per line: i, title, description):\n{"i":0,"title":"a\\t\\"b\\"","description":"1行目 2行目 AUTO"}\n{"i":1,"title":"c","description":""}',
    );
  });

  it("cuts a description to 1,500 characters without splitting a character", () => {
    const long = `${"あ".repeat(1499)}😀😀`;
    const input = classificationDescriptionInput(long);
    expect(Array.from(input)).toHaveLength(1500);
    expect(input.endsWith("あ😀")).toBe(true);
    expect(classificationDescriptionInput("short")).toBe("short");
  });

  it("builds a batch request body with the structured output schema, auto required", () => {
    const params = classificationRequestParams(
      [{ uid: "binah", name: "비나", nameJa: "ビナー" }],
      [{ title: "t", description: "d" }],
    );
    expect(params).toMatchObject({
      model: RAID_VIDEO_MODEL,
      max_tokens: 8192,
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema" } },
    });
    expect(params).not.toHaveProperty("stream");
    const itemSchema = (
      params.output_config.format.schema as { properties: { items: { items: { required: string[] } } } }
    ).properties.items.items;
    expect(itemSchema.required).toContain("auto");
    expect(params.messages).toEqual([{ role: "user", content: expect.stringContaining('"description":"d"') }]);
    expect(() => classificationRequestParams([], [])).toThrow("1 to 25");
    expect(() =>
      classificationRequestParams(
        [],
        Array(CLASSIFICATION_VIDEOS_PER_REQUEST + 1).fill({ title: "t", description: "" }),
      ),
    ).toThrow("1 to 25");
  });

  it("parses auto as true, false or null, under the current prompt version", () => {
    const [yes, no, unknown, missing] = parseClassifications(
      {
        items: [
          item,
          { ...item, i: 1, auto: false },
          { ...item, i: 2, auto: null },
          { ...item, i: 3, auto: undefined },
        ],
      },
      4,
      new Set(["binah"]),
    );
    expect([yes!.auto, no!.auto, unknown!.auto, missing!.auto]).toEqual([true, false, null, null]);
    expect(yes!.promptVersion).toBe(CLASSIFICATION_PROMPT_VERSION);
    expect(yes!.model).toBe(RAID_VIDEO_MODEL);
  });

  it("parses one classification per title and maps unknown bosses to unknown", () => {
    const [first, second] = parseClassifications(
      { items: [item, { ...item, i: 1, boss: "not-a-boss", score: -1, terrain: "space" }] },
      2,
      new Set(["binah"]),
    );
    expect(first).toMatchObject({
      kind: "run",
      raidType: "elimination",
      boss: "binah",
      armors: ["heavy"],
      score: 39480562,
    });
    expect(second).toMatchObject({ boss: "unknown", score: null, terrain: null });
  });

  it("fails when an item is missing", () => {
    expect(() => parseClassifications({ items: [item] }, 2, new Set(["binah"]))).toThrow("missing item 1");
  });

  it("collects total assault and elimination runs and guides of a known boss", () => {
    const [classification] = parseClassifications({ items: [item] }, 1, new Set(["binah"]));
    expect(isCollectedClassification(classification!)).toBe(true);
    expect(isCollectedClassification({ ...classification!, kind: "stream" })).toBe(false);
    expect(isCollectedClassification({ ...classification!, raidType: "unlimit" })).toBe(false);
    expect(isCollectedClassification({ ...classification!, boss: "unknown" })).toBe(false);
  });

  it("takes a defense type only from an elimination title naming one armor, as ranks does", () => {
    const [classification] = parseClassifications({ items: [item] }, 1, new Set(["binah"]));
    expect(defenseTypeFromClassification(classification!)).toBe("heavy");
    expect(defenseTypeFromClassification({ ...classification!, armors: ["heavy", "light"] })).toBe("unknown");
    expect(defenseTypeFromClassification({ ...classification!, raidType: "total_assault" })).toBe("unknown");
  });
});

describe("classifier scores", () => {
  it("reads the one difficulty the classifier named", () => {
    expect(statedDifficulty("Torment")).toBe("torment");
    expect(statedDifficulty("TMT")).toBe("torment");
    expect(statedDifficulty("ins")).toBe("insane");
    expect(statedDifficulty("Very Hard")).toBe("very_hard");
    expect(statedDifficulty("LUNATIC 10凸")).toBe("lunatic");
    expect(statedDifficulty("Torment/Insane")).toBeNull();
    expect(statedDifficulty("HARD～EXTREME")).toBeNull();
    expect(statedDifficulty(null)).toBeNull();
  });

  it("reads numbers written out, leaving out broken groupings, decimals and dates", () => {
    expect([...writtenNumbers("Pt.40,041,040 / 25, 944, 321 / ４６，１２３，４５６")]).toEqual([
      40041040, 25944321, 46123456,
    ]);
    expect([...writtenNumbers("52.449.480pt (1:58.067) 40.1M")]).toEqual([52449480, 1]);
    expect([...writtenNumbers("Lunatic 53,007,239 990位")]).toEqual([53007239, 990]);
    expect([...writtenNumbers("53,707,8482")]).toEqual([]);
    expect([...writtenNumbers("2610.1万")]).toEqual([]);
    expect([...writtenNumbers("20261025 그레고리오 토먼트")]).toEqual([]);
    expect([...writtenNumbers("4001万")]).toEqual([4001]);
  });

  it("takes a score written out in the title or the description read, possible for the raid", () => {
    const [classification] = parseClassifications({ items: [item] }, 1, new Set(["binah"]));
    const score = (title: string, description: string | null = null, extra = {}) =>
      acceptedClassificationScore({ ...classification!, ...extra }, { title, description });

    expect(score("ビナー TORMENT 39,480,562")).toBe(39480562);
    expect(score("ビナー TORMENT", "Score: 39480562")).toBe(39480562);
    expect(score("ビナー TORMENT", `${"x".repeat(1500)} 39,480,562`)).toBeNull();
    // Abbreviated: the classifier's 39,480,000 is not written.
    expect(score("ビナー TOR 3948", null, { score: 39480000 })).toBeNull();
    // Written, but not a torment score, in total assault or elimination.
    expect(score("ビナー 52,201,608", null, { score: 52201608, raidType: "total_assault" })).toBeNull();
    expect(score("ビナー 52,201,608", null, { score: 52201608 })).toBeNull();
    expect(score("ビナー TORMENT 39,480,562", null, { raidType: "unlimit" })).toBeNull();
    expect(score("ビナー TORMENT", null, { score: null })).toBeNull();
    expect(acceptedClassificationScore(classification!, null)).toBeNull();
  });

  it("takes one armor's score in elimination, never the three armors' total", () => {
    const [classification] = parseClassifications({ items: [item] }, 1, new Set(["binah"]));
    const score = (title: string, extra: { boss: string; difficulty: string | null; score: number }) =>
      acceptedClassificationScore({ ...classification!, ...extra }, { title, description: null });

    expect(
      score("대결전 호버크래프트 특수장갑 토먼트 39,865,760 클리어 영상", {
        boss: "hovercraft",
        difficulty: "Torment",
        score: 39865760,
      }),
    ).toBe(39865760);
    expect(
      score("【Blue Archive】Grand Assault: Hieronymus Total 107,445,505pts.", {
        boss: "hieronymus",
        difficulty: null,
        score: 107445505,
      }),
    ).toBeNull();
    expect(
      score(
        "【ブルアカ 大決戦】カイテンジャー 市街地 torment(軽装備/神重装甲) + insane(神秘装甲) 104,146,432pt【ブルーアーカイブ】",
        { boss: "kaiten", difficulty: "torment/insane", score: 104146432 },
      ),
    ).toBeNull();
    // Three Insane clears: above any one clear's score even with no difficulty read.
    expect(
      score("대결전 시로&쿠로 실내 3인세인 83,191,869 [블루 아카이브]", {
        boss: "shirokuro",
        difficulty: null,
        score: 83191869,
      }),
    ).toBeNull();
  });
});

describe("description parties", () => {
  const uids = buildUidByJaName([
    { uid: "1", name: "", nameJa: "A" },
    { uid: "2", name: "", nameJa: "B" },
    { uid: "3", name: "", nameJa: "C" },
    { uid: "4", name: "", nameJa: "D" },
    { uid: "5", name: "", nameJa: "E" },
    { uid: "6", name: "", nameJa: "F" },
  ]);
  const full = ["A", "B", "C", "D", "E", "F"];

  it("keeps each party of six known students and drops the others", () => {
    expect(resolveDescriptionParties([{ students: full }, { students: [...full].reverse() }], uids)).toEqual([
      ["1", "2", "3", "4", "5", "6"],
      ["6", "5", "4", "3", "2", "1"],
    ]);
    expect(resolveDescriptionParties([{ students: full }, { students: ["A"] }], uids)).toEqual([
      ["1", "2", "3", "4", "5", "6"],
      [],
    ]);
    // Parties 1 and 3 fully mapped, party 2 names a student the list does not know (as nzIuC8hVaXs in the PoC).
    expect(
      resolveDescriptionParties(
        [{ students: full }, { students: [...full.slice(0, 5), "Z"] }, { students: [...full].reverse() }],
        uids,
      ),
    ).toEqual([["1", "2", "3", "4", "5", "6"], [], ["6", "5", "4", "3", "2", "1"]]);
  });

  it("stores nothing when every party is dropped", () => {
    expect(resolveDescriptionParties([{ students: full.slice(0, 5) }], uids)).toBeNull();
    expect(resolveDescriptionParties([{ students: [...full.slice(0, 5), "Z"] }, { students: ["A"] }], uids)).toBeNull();
    expect(resolveDescriptionParties([], uids)).toBeNull();
  });

  it("builds a batch request body of at most five videos", () => {
    const params = descriptionPartiesRequestParams(
      [{ uid: "1", name: "에이", nameJa: "A" }],
      [{ youtubeId: "v1", title: "t", description: "d".repeat(7000) }],
    );
    const content = JSON.parse(params.messages[0]!.content) as Array<{ description: string }>;
    expect(content[0]!.description).toHaveLength(6000);
    expect(params.system).toContain("A\t에이");
    expect(() =>
      descriptionPartiesRequestParams(
        [],
        Array(DESCRIPTION_PARTIES_VIDEOS_PER_REQUEST + 1).fill({ youtubeId: "v", title: "t", description: "d" }),
      ),
    ).toThrow("1 to 5");
  });

  it("answers the videos in the response, leaves out the rest and refuses items for other videos", () => {
    const inputs = [
      { youtubeId: "v1", title: "t", description: "d" },
      { youtubeId: "v2", title: "t", description: "d" },
    ];
    const result = parseDescriptionParties(
      {
        items: [
          { n: 0, id: "v1", has_parties: true, parties: [{ students: full }] },
          { n: 1, id: "v2", has_parties: false, parties: [] },
        ],
      },
      inputs,
      uids,
    );
    expect(result.get("v1")).toEqual([["1", "2", "3", "4", "5", "6"]]);
    expect(result.get("v2")).toBeNull();
    expect(() =>
      parseDescriptionParties({ items: [{ n: 0, id: "other", has_parties: false, parties: [] }] }, inputs, uids),
    ).toThrow("unknown video");
    const partial = parseDescriptionParties(
      { items: [{ n: 0, id: "v1", has_parties: false, parties: [] }] },
      inputs,
      uids,
    );
    expect([...partial.keys()]).toEqual(["v1"]);
  });
});
