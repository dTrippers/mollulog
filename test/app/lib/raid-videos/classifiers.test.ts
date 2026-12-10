import { describe, expect, it } from "@jest/globals";
import {
  buildUidByJaName,
  parseDescriptionParties,
  resolveDescriptionParties,
} from "~/lib/raid-videos/description-parties.server";
import {
  buildTitleClassificationItems,
  buildTitleClassificationPrompt,
  defenseTypeFromClassification,
  isCollectedClassification,
  parseTitleClassifications,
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
};

describe("title classification", () => {
  it("lists bosses once with Korean and Japanese names and frames titles by index", () => {
    const prompt = buildTitleClassificationPrompt([
      { uid: "shirokuro", name: "시로&쿠로", nameJa: "シロ＆クロ" },
      { uid: "binah", name: "비나", nameJa: "ビナー" },
    ]);
    expect(prompt).toContain("binah: 비나 / ビナー\nshirokuro: 시로&쿠로 / シロ＆クロ");
    expect(buildTitleClassificationItems(["a\tb", "c"])).toBe("Items (index<TAB>title):\n0\ta b\n1\tc");
  });

  it("parses one classification per title and maps unknown bosses to unknown", () => {
    const [first, second] = parseTitleClassifications(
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
    expect(() => parseTitleClassifications({ items: [item] }, 2, new Set(["binah"]))).toThrow("missing item 1");
  });

  it("collects total assault and elimination runs and guides of a known boss", () => {
    const [classification] = parseTitleClassifications({ items: [item] }, 1, new Set(["binah"]));
    expect(isCollectedClassification(classification!)).toBe(true);
    expect(isCollectedClassification({ ...classification!, kind: "stream" })).toBe(false);
    expect(isCollectedClassification({ ...classification!, raidType: "unlimit" })).toBe(false);
    expect(isCollectedClassification({ ...classification!, boss: "unknown" })).toBe(false);
  });

  it("takes a defense type only from an elimination title naming one armor, as ranks does", () => {
    const [classification] = parseTitleClassifications({ items: [item] }, 1, new Set(["binah"]));
    expect(defenseTypeFromClassification(classification!)).toBe("heavy");
    expect(defenseTypeFromClassification({ ...classification!, armors: ["heavy", "light"] })).toBe("unknown");
    expect(defenseTypeFromClassification({ ...classification!, raidType: "total_assault" })).toBe("unknown");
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
    ]);
    // Parties 1 and 3 fully mapped, party 2 names a student the list does not know (as nzIuC8hVaXs in the PoC).
    expect(
      resolveDescriptionParties(
        [{ students: full }, { students: [...full.slice(0, 5), "Z"] }, { students: [...full].reverse() }],
        uids,
      ),
    ).toEqual([
      ["1", "2", "3", "4", "5", "6"],
      ["6", "5", "4", "3", "2", "1"],
    ]);
  });

  it("stores nothing when every party is dropped", () => {
    expect(resolveDescriptionParties([{ students: full.slice(0, 5) }], uids)).toBeNull();
    expect(resolveDescriptionParties([{ students: [...full.slice(0, 5), "Z"] }, { students: ["A"] }], uids)).toBeNull();
    expect(resolveDescriptionParties([], uids)).toBeNull();
  });

  it("answers every requested video and refuses items for other videos", () => {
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
    expect(() =>
      parseDescriptionParties({ items: [{ n: 0, id: "v1", has_parties: false, parties: [] }] }, inputs, uids),
    ).toThrow("missing v2");
  });
});
