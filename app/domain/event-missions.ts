import type { RewardItem } from "~/domain/event-shop";
import type { GameTextLanguage } from "~/lib/game-text";
import { withObjectParticle } from "~/lib/korean";
import type { SiteLanguage } from "~/lib/site-language";

// The missions of an event run and the rewards for the event points collected in total. Everything here is pure.

export type EventMissionKind = "daily" | "event" | "minigame";

export type EventMissionParameter = { id: number; text: string };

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
  // null while the game data has no sentence for the mission.
  text: EventMissionText | null;
  reward: RewardItem;
};

// What a total of event points gives.
export type EventPointReward = { requiredAmount: number; rewards: RewardItem[] };

export type EventMissionContent = { missions: EventMission[]; pointRewards: EventPointReward[] };

/**
 * The sentence with its parameters filled in. The game's Korean template writes 를 after every number ("Quest 1를"), so a
 * Korean sentence gets the particle that fits the word before it. A placeholder without a parameter stays visible.
 */
export function eventMissionSentence(text: EventMissionText, pageLanguage: SiteLanguage): string {
  const korean = (text.language ?? pageLanguage) === "ko";
  const values = new Map(text.parameters.map((parameter) => [String(parameter.id), parameter.text]));
  return text.template.replace(/\{\{(\d+)\}\}([을를](?=\s|$))?/g, (placeholder, id: string, particle?: string) => {
    const value = values.get(id);
    if (value === undefined) return placeholder;
    return korean && particle ? withObjectParticle(value) : `${value}${particle ?? ""}`;
  });
}
