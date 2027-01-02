import { describe, expect, it } from "@jest/globals";
import { eventMissionSentence } from "~/domain/event-missions";
import { transformEventMissions } from "~/models/event-missions";
import { eventMissionsEnglish, eventMissionsKorean } from "../domain/fixtures/event-missions-862";

type Content = Parameters<typeof transformEventMissions>[0];
const korean = eventMissionsKorean as unknown as Content;
const byNumber = (content: ReturnType<typeof transformEventMissions>, number: number) =>
  content.missions.find((mission) => mission.number === number);
const texts = (content: ReturnType<typeof transformEventMissions>, number: number) =>
  byNumber(content, number)?.text?.parameters.map(({ text }) => text);

describe("event missions", () => {
  it("reads the missions with their sentences and rewards, and the rewards for event points", () => {
    const content = transformEventMissions(korean, "ko");
    expect(content.missions.map(({ number }) => number)).toEqual([1, 2, 3, 8, 9, 10, 11, 22, 25]);
    expect(byNumber(content, 1)).toMatchObject({
      kind: "event",
      text: { template: "쁘리벳 워크 랭크 {{1}} 달성", parameters: [{ id: 1, text: "2" }] },
      reward: { resourceType: "currency", resourceUid: "1", quantity: 100000 },
    });
    expect(byNumber(content, 9)?.reward.imageUrl).toContain("/emblems/");
    expect(content.pointRewards.map(({ requiredAmount }) => requiredAmount)).toEqual([10, 50, 15000]);
  });

  it("names the stage of a mission by its kind in place of the event's name", () => {
    const content = transformEventMissions(korean, "ko");
    expect(texts(content, 10)).toEqual(["1", "Quest", "75"]);
    expect(texts(content, 22)).toEqual(["1", "Challenge", "300"]);
    // Several stages in the condition are no stage of their own.
    expect(byNumber(content, 9)?.text?.template).toBe("Story, Quest, Challenge를 모두 클리어");
  });

  it("writes the sentence with the particle that fits the number", () => {
    const content = transformEventMissions(korean, "ko");
    const sentence = (number: number) => {
      const text = byNumber(content, number)?.text;
      return text && eventMissionSentence(text, "ko");
    };
    expect(sentence(1)).toBe("쁘리벳 워크 랭크 2 달성");
    expect(sentence(10)).toBe("Quest 1을 75초 이내 클리어");
    expect(sentence(11)).toBe("Quest 2를 75초 이내 클리어");
    expect(sentence(8)).toBe("No.1 ~ No.7 미션 모두 완료");
    const japanese = {
      template: "{{2}}の{{1}}を{{3}}秒以内にクリア",
      parameters: [
        { id: 1, text: "1" },
        { id: 2, text: "Quest" },
      ],
    };
    expect(eventMissionSentence(japanese, "ja")).toBe("Questの1を{{3}}秒以内にクリア");
  });

  it("keeps the event's name when the stage is not in the data", () => {
    const content = transformEventMissions({ ...korean, stages: [] }, "ko");
    expect(texts(content, 10)?.[1]).toContain("It’s our Engine!");
  });

  it("marks the Japanese sentence an English page falls back to", () => {
    const content = transformEventMissions(eventMissionsEnglish as unknown as Content, "en");
    expect(byNumber(content, 10)?.text).toMatchObject({ language: "ja" });
    expect(texts(content, 10)).toEqual(["1", "Quest", "75"]);
  });

  it("has no text, rather than an empty one, for a mission without a sentence", () => {
    const missions = korean.missions.map((mission) => ({ ...mission, description: { template: "", parameters: [] } }));
    const content = transformEventMissions({ ...korean, missions }, "ko");
    expect(content.missions.every(({ text }) => text === null)).toBe(true);
    expect(content.missions).toHaveLength(9);
  });

  it("lists daily missions first and minigame missions last, each by its own number", () => {
    const [first, second, third] = korean.missions;
    const missions = [
      { ...first, category: "minigameEvent", displayOrder: 1 },
      { ...second, displayOrder: 2 },
      { ...third, category: "daily", resetType: "daily", displayOrder: 3 },
    ] as Content["missions"];
    expect(transformEventMissions({ ...korean, missions }, "ko").missions.map(({ kind }) => kind)).toEqual([
      "daily",
      "event",
      "minigame",
    ]);
  });
});
