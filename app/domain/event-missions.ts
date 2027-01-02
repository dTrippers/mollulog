import type { RewardItem } from "~/domain/event-shop";
import type { GameTextLanguage } from "~/lib/game-text";

// The missions of an event run and the rewards for the event points collected in total. Everything here is pure.

export type EventMissionKind = "daily" | "event" | "minigame";

export type EventMissionParameter = { id: number; text: string; emphasized: boolean };

// A mission's sentence as the game data writes it: `{{1}}` in the template stands for the parameter with that id.
// `language` is set when the text is not in the language of the page.
export type EventMissionText = {
  template: string;
  parameters: EventMissionParameter[];
  language?: GameTextLanguage;
};

export type EventMission = {
  uid: string;
  kind: EventMissionKind;
  // The number the game shows, which starts again at 1 for each kind and which other missions refer to.
  number: number;
  conditionType: string;
  // null while the game data has no sentence for the mission.
  text: EventMissionText | null;
  reward: RewardItem;
};

// What a total of event points gives.
export type EventPointReward = { requiredAmount: number; rewards: RewardItem[] };

export type EventMissionContent = { missions: EventMission[]; pointRewards: EventPointReward[] };
