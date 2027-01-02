import { describe, expect, it } from "@jest/globals";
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
      text: { template: "쁘리벳 워크 랭크 {{1}} 달성", parameters: [{ id: 1, text: "2", emphasized: true }] },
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
