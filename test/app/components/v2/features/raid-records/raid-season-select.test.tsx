import { describe, expect, it } from "@jest/globals";
import { renderToStaticMarkup } from "react-dom/server";
import { RaidSeasonSelect, type RaidSeasonSelectOption } from "~/components/v2/features/raid-records/RaidSeasonSelect";

function render(bossName: string | null): string {
  const value: RaidSeasonSelectOption = {
    server: "kr",
    raidType: "total_assault",
    seasonIndex: 88,
    counterpartSeasonIndex: null,
    startAt: "2026-12-01T02:00:00.000Z" as RaidSeasonSelectOption["startAt"],
    endAt: "2026-12-07T19:00:00.000Z" as RaidSeasonSelectOption["startAt"],
    terrain: "indoor" as RaidSeasonSelectOption["terrain"],
    boss: { uid: "binah", name: bossName },
    displayDefenseTypes: ["heavy"],
    scoreDefenseTypes: [],
    rankConfirmAt: null,
    ongoing: false,
    recordUid: null,
  };
  return renderToStaticMarkup(
    <RaidSeasonSelect options={[value]} value={value} timeZone="Asia/Seoul" onChange={() => {}} onOpenRecord={() => {}} />,
  );
}

describe("RaidSeasonSelect accessible name", () => {
  it("names the chosen season with its boss, or by its number alone when the boss has no name", () => {
    expect(render("비나")).toContain('aria-label="시즌 #88 비나, 바꾸기"');
    expect(render(null)).toContain('aria-label="시즌 #88, 바꾸기"');
  });
});
