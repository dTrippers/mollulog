import { describe, expect, it } from "@jest/globals";
import { buildPerkMissionSummary } from "~/components/v2/features/card-game/card-game-labels";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { transformCardGameMissions } from "~/models/card-game-content";
import { cardGameBaqlMissions } from "../domain/fixtures/card-game-baql-response";

const serverMissions = cardGameBaqlMissions as never;

describe("perk activation mission summary", () => {
  it("is empty without missions or without perk activation rows", () => {
    expect(buildPerkMissionSummary(null)).toBeNull();
    const missions = transformCardGameMissions(serverMissions);
    expect(buildPerkMissionSummary(missions && { ...missions, perkActivation: [] })).toBeNull();
  });

  it("groups the rows by what they pay, from the first to the last count", () => {
    const summary = buildPerkMissionSummary(transformCardGameMissions(serverMissions));
    expect(summary?.map(({ countText, resource, amount }) => [countText, resource.resourceName, amount])).toEqual([
      ["1~22회", "크레딧 포인트", "200만~600만"],
      ["26회", "티파티 앨범 수납장 교환 티켓", null],
    ]);
  });

  it("names a single count and quantity once", () => {
    const missions = transformCardGameMissions(serverMissions);
    if (!missions) throw new Error("the missions map");
    const only = {
      ...missions,
      perkActivation: [
        {
          count: 3,
          reward: { resourceType: ResourceTypeEnum.Item, resourceUid: "x", resourceName: "청휘석", quantity: 30 },
        },
      ],
    };
    expect(
      buildPerkMissionSummary(only)?.map(({ countText, resource, amount }) => [
        countText,
        resource.resourceName,
        amount,
      ]),
    ).toEqual([["3회", "청휘석", "30"]]);
  });
});
