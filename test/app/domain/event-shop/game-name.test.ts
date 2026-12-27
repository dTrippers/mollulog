import { describe, expect, it } from "@jest/globals";
import { gameNameLang, withTranslatedNames, withTranslatedStudentNames } from "~/domain/event-shop/game-name";

describe("names of game data on a translated page", () => {
  it("marks a name that is not in the language of the page", () => {
    expect(gameNameLang("Credit", "en")).toBeUndefined();
    expect(gameNameLang("神名文字", "en")).toBe("ja");
    expect(gameNameLang("재화", "en")).toBe("ko");
    expect(gameNameLang("재화", "ko")).toBeUndefined();
    expect(gameNameLang("神名文字", "ja")).toBeUndefined();
    expect(gameNameLang("재화", "ja")).toBe("ko");
  });

  it("puts the English of a game data answer in place of its names and descriptions", () => {
    const answer = {
      items: [{ name: "크레딧", localizedName: { value: "Credit" }, description: undefined }],
      perk: { name: "특성", localizedName: null, description: "설명", localizedDescription: { value: "Text" } },
    };

    expect(withTranslatedNames(answer, "en")).toMatchObject({
      items: [{ name: "Credit" }],
      perk: { name: "Name unavailable", description: "Text" },
    });
    expect(withTranslatedNames(answer, "ja")).toMatchObject({ perk: { name: "名称不明" } });
    // The answer itself is left as it was read.
    expect(answer.items[0].name).toBe("크레딧");
  });

  it("names the students of a shop as the English site does", () => {
    const content = {
      shopResources: [
        { resource: { interactionStudents: [{ uid: "1", name: "아루" }] } },
        { resource: { uid: "item" } as { interactionStudents?: { uid: string; name: string }[] } },
      ],
      eventRewardBonus: [{ rewardBonuses: [{ student: { uid: "1", name: "아루" }, ratio: "0.3" }] }],
    };

    const named = withTranslatedStudentNames(content, new Map([["1", "Aru"]]));

    expect(named.shopResources[0].resource.interactionStudents).toEqual([{ uid: "1", name: "Aru" }]);
    expect(named.eventRewardBonus[0].rewardBonuses[0]).toEqual({ student: { uid: "1", name: "Aru" }, ratio: "0.3" });
  });
});
