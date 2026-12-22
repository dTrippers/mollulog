import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  buildTlSearchUrl,
  fetchTlSearchVariant,
  goPathEscape,
  isTlSearchBlockStatus,
  mergeTlSearchVideo,
  parseTlSearchVideos,
  resolveTlSearchFormations,
  TlSearchError,
  tlSearchVariantsFor,
} from "~/lib/raid-videos/tl-search.server";

function card(youtubeId: string, title: string, teams: string[][]) {
  const ld = JSON.stringify({
    "@type": "VideoObject",
    name: title,
    thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
    contentUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
  });
  const formation = teams
    .map(
      (team, index) => `<div class="team-container"><div class="team-header">${index + 1}部隊目</div>
${team.map((name) => `<div class="character-item"><div class="character-name">${name}</div></div>`).join("\n")}
</div>`,
    )
    .join("\n");
  return `<script type="application/ld+json">${ld}</script>\n<div class="video-card"><div class="character-formation">${formation}</div></div>`;
}

const boss = {
  uid: "hieronymus",
  nameJa: "ヒエロニムス",
  raidType: "",
  terrain: null,
  startsAt: "2026-04-01T02:00:00Z",
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe("TL Search", () => {
  it("builds the boss page URL as ranks does (Go path escape, sorted query, UTC date)", () => {
    expect(buildTlSearchUrl(boss, "4")).toBe(
      "https://kina-ko-m-ochi.net/tlsearch/boss/%E3%83%92%E3%82%A8%E3%83%AD%E3%83%8B%E3%83%A0%E3%82%B9/?armor_id=4&exclude_keywords_operator=OR&include_keywords_operator=OR&posted_after=2026-04-01&sort_order=score_desc",
    );
    expect(buildTlSearchUrl({ ...boss, uid: "shirokuro", nameJa: "シロ&クロ" }, "")).toContain(
      "/boss/%E3%82%B7%E3%83%AD%EF%BC%86%E3%82%AF%E3%83%AD/?exclude_keywords_operator=OR",
    );
    expect(goPathEscape("a b&c=d(e)")).toBe("a%20b&c=d%28e%29");
  });

  it("searches every armor for total assault and elimination bosses and none for unlimit", () => {
    expect(tlSearchVariantsFor("").map((variant) => variant.armorId)).toEqual(["4", "3", "2", "1", "6"]);
    expect(tlSearchVariantsFor("elimination").map((variant) => variant.defenseType)).toEqual([
      "light",
      "heavy",
      "special",
      "elastic",
      "special",
    ]);
    expect(tlSearchVariantsFor("unlimit")).toEqual([{ armorId: "", defenseType: "" }]);
    expect(tlSearchVariantsFor("joint_firing")).toEqual([]);
  });

  it("pairs each video with its card's teams", () => {
    const body = card("vid-1", "動画1", [["アリス（臨戦）", "ニコ"], ["ケイ"]]) + card("vid-2", "動画2", []);
    expect(parseTlSearchVideos(body, "light", "q")).toEqual([
      {
        youtubeId: "vid-1",
        title: "動画1",
        thumbnailUrl: "https://i.ytimg.com/vi/vid-1/hqdefault.jpg",
        defenseType: "light",
        searchQuery: "q",
        formations: [["アリス（臨戦）", "ニコ"], ["ケイ"]],
      },
      expect.objectContaining({ youtubeId: "vid-2", formations: [] }),
    ]);
  });

  it("drops every formation when cards and ld+json blocks do not line up", () => {
    const body = `${card("vid-1", "動画1", [["アリス（臨戦）"]])}<div class="video-card">stray</div>`;
    expect(parseTlSearchVideos(body, "", "q")[0]?.formations).toEqual([]);
  });

  it("keeps a formation only when every name resolves and no team is empty", () => {
    const uids = new Map([
      ["アリス（臨戦）", "10099"],
      ["ニコ", "10100"],
    ]);
    expect(resolveTlSearchFormations([["アリス（臨戦）", "ニコ"]], uids)).toEqual([["10099", "10100"]]);
    expect(resolveTlSearchFormations([["アリス（臨戦）", "ケイ"]], uids)).toBeNull();
    expect(resolveTlSearchFormations([["アリス（臨戦）"], []], uids)).toBeNull();
    expect(resolveTlSearchFormations([], uids)).toBeNull();
  });

  it("keeps the first value of a video seen under several armor filters", () => {
    const first = {
      youtubeId: "v",
      title: "",
      thumbnailUrl: "t",
      defenseType: "unknown",
      searchQuery: "a",
      formations: [],
    };
    const second = {
      youtubeId: "v",
      title: "x",
      thumbnailUrl: "u",
      defenseType: "heavy",
      searchQuery: "b",
      formations: [["n"]],
    };
    expect(mergeTlSearchVideo(first, second)).toEqual({
      youtubeId: "v",
      title: "x",
      thumbnailUrl: "t",
      defenseType: "heavy",
      searchQuery: "a",
      formations: [["n"]],
    });
  });

  it("reports 403 and 429 as a block with the status", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response("slow down", { status: 429 }));
    const error = await fetchTlSearchVariant(boss, { armorId: "4", defenseType: "light" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TlSearchError);
    expect((error as TlSearchError).status).toBe(429);
    expect(isTlSearchBlockStatus(429)).toBe(true);
    expect(isTlSearchBlockStatus(403)).toBe(true);
    expect(isTlSearchBlockStatus(500)).toBe(false);
  });

  it("reports a 429 whose body breaks off as a block", async () => {
    const body = new ReadableStream({
      pull(controller) {
        controller.error(new Error("connection reset"));
      },
    });
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { status: 429 }));
    const error = await fetchTlSearchVariant(boss, { armorId: "4", defenseType: "light" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TlSearchError);
    expect((error as TlSearchError).status).toBe(429);
  });

  it("rejects TL Search's generic search page", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("<html><title>TLサーチ | ブルアカ</title></html>", { status: 200 }));
    await expect(fetchTlSearchVariant(boss, { armorId: "", defenseType: "" })).rejects.toThrow("generic search page");
  });
});
