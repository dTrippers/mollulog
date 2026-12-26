import { describe, expect, it, jest } from "@jest/globals";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: async () => null }));

import { meta } from "~/routes/raids.$raidType.$seasonIndex";

type MetaArgs = Parameters<typeof meta>[0];

function metaFor(name: string | null) {
  const currentRaid = {
    raidType: "total_assault",
    seasonIndex: 88,
    startAt: "2026-12-01T02:00:00.000Z",
    endAt: "2026-12-08T02:00:00.000Z",
    raidBoss: { uid: "boss", name, nameJa: null },
  };
  return (
    meta({
      data: { currentRaid },
      location: { pathname: "/raids/total_assault/88" },
      matches: [],
    } as unknown as MetaArgs) ?? []
  );
}

describe("raid season meta", () => {
  it("names the boss in the title and description", () => {
    const tags = metaFor("비나");
    expect(tags).toContainEqual({ title: "총력전 시즌 #88 비나(2026년 12월) 정보 | 몰루로그" });
    expect(tags).toContainEqual(
      expect.objectContaining({ name: "description", content: expect.stringContaining("총력전 비나의") }),
    );
  });

  it("leaves the boss out, with no placeholder, when BAQL has no name for it in any language", () => {
    const tags = metaFor(null);
    expect(tags).toContainEqual({ title: "총력전 시즌 #88(2026년 12월) 정보 | 몰루로그" });
    const description = tags.find((tag) => "name" in tag && tag.name === "description") as { content: string };
    expect(description.content).toContain("총력전의 상위권 순위");
    expect(JSON.stringify(tags)).not.toContain("null");
  });
});
