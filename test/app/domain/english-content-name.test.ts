import { describe, expect, it } from "@jest/globals";
import {
  composeEnglishContentName,
  contentNameText,
  type EnglishContentNameRow,
  type EnglishContentNameSources,
} from "~/domain/english-content-name";
import { getHomeEntryPoints, getHomeRecruitmentKindLabel } from "~/domain/home-portal";
import type { GameText } from "~/lib/game-text";

const sources: EnglishContentNameSources = {
  events: new Map<string, GameText | null>([
    ["1", "Named Event"],
    ["2", { value: "日本の名前", language: "ja" }],
    ["3", null],
  ]),
  miniEvents: new Map(),
  miniStories: new Map(),
  mainStoryParts: new Map(),
  campaigns: new Map([
    ["c", { category: ["bounty_hunt"], multiplier: 2 }],
    ["f", { category: ["new_category"], multiplier: 2 }],
  ]),
  drills: new Map([
    ["d", { season: null, drillType: "shooting" }],
    ["e", { season: 56, drillType: "defense" }],
  ]),
  raidBosses: new Map([["boss", "Binah"]]),
  raidScheduleBosses: new Map([["schedule", "boss"]]),
};

const name = (row: Partial<EnglishContentNameRow> & { contentType: string }) =>
  composeEnglishContentName({ contentUid: null, nameI18n: { ko: "한국어 이름" }, ...row }, sources);

describe("a content title on the English site", () => {
  it("takes the title an operator wrote in English first", () => {
    expect(name({ contentType: "event", contentUid: "1", nameI18n: { ko: "이름", en: " Written " } })).toEqual([
      "Written",
    ]);
  });

  it("takes the game data's English name, else its Japanese one", () => {
    expect(name({ contentType: "event", contentUid: "1" })).toEqual(["Named Event"]);
    expect(name({ contentType: "event", contentUid: "2" })).toEqual([{ value: "日本の名前", language: "ja" }]);
    expect(name({ contentType: "raid", contentUid: "schedule" })).toEqual(["Binah"]);
    expect(name({ contentType: "raid", raidBossUid: "boss" })).toEqual(["Binah"]);
  });

  it("never gives game content its Korean name", () => {
    expect(name({ contentType: "event", contentUid: "3" })).toEqual(["Name unavailable"]);
    expect(name({ contentType: "raid", contentUid: "unknown" })).toEqual(["Name unavailable"]);
    expect(name({ contentType: "event", contentUid: "3", nameI18n: { ko: "이름", ja: "名前" } })).toEqual([
      { value: "名前", language: "ja" },
    ]);
  });

  it("keeps a row an operator typed as written, marked as Korean", () => {
    expect(name({ contentType: "live" })).toEqual([{ value: "한국어 이름", language: "ko" }]);
  });

  it("shows no code for a campaign category without a label", () => {
    expect(name({ contentType: "campaign", contentUid: "f" })).toEqual(["Name unavailable"]);
  });

  it("names campaigns and drills from their data", () => {
    expect(contentNameText(name({ contentType: "campaign", contentUid: "c" }))).toBe("Bounty: 2x Rewards");
    expect(
      contentNameText(name({ contentType: "joint_firing_drill", contentUid: "d", nameI18n: { ko: "55차: 사격시험" } })),
    ).toBe("#55: Shooting Drill");
    expect(contentNameText(name({ contentType: "joint_firing_drill", contentUid: "e" }))).toBe("#56: Defense Drill");
  });
});

describe("the home's labels in English", () => {
  it("names the recruitment kind from the same recruitments as the Korean label", () => {
    const rerun = [{ recruitmentType: "usual", pickup: true, rerun: true }];
    expect(getHomeRecruitmentKindLabel(rerun)).toBe("복각 픽업 모집");
    expect(getHomeRecruitmentKindLabel(rerun, "en")).toBe("Pick-Up Recruitment Rerun");
    expect(getHomeRecruitmentKindLabel([{ recruitmentType: "recollect", pickup: true, rerun: false }], "en")).toBe(
      "Recollection Recruitment",
    );
  });

  it("names the entry points of an event", () => {
    const content = {
      uid: "a",
      contentType: "event",
      contentUid: "1",
      shopContentUid: null,
      runType: "first",
    } as const;
    expect(getHomeEntryPoints(content, "card_flip", true, "en").map(({ label }) => label)).toEqual([
      "Shop Calculator",
      "Recruitment Simulator",
      "Card Shop",
    ]);
  });
});
