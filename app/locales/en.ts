import type { Attack, Defense } from "~/graphql/graphql";
import type { EventType, RaidType, Role, TacticRole, Terrain } from "~/models/content.d";
import type { TimelineContentType } from "~/models/timeline-content";
import type { minigameTypeLabels as koreanMinigameTypeLabels } from "./ko";

// English game terms follow the text of the Global client. The Korean counterparts are in `ko.ts`; colors and orders,
// which no language changes, stay there too. `index.ts` pairs the languages for screens that exist in all of them.

export const attackTypeLocale: Record<Attack, string> = {
  explosive: "Explosive",
  piercing: "Piercing",
  mystic: "Mystic",
  sonic: "Sonic",
  chemical: "Corrosive",
  normal: "Normal",
};

export const defenseTypeLocale: Record<Defense, string> = {
  light: "Light",
  heavy: "Heavy",
  special: "Special",
  elastic: "Elastic",
  composite: "Composite",
  normal: "Normal",
};

/** The Global client has one form for the armor types, where Korean has a short and a long one. */
export const defenseTypeShortLocale = defenseTypeLocale;

export const roleLocale: Record<Role, string> = {
  striker: "Striker",
  special: "Special",
};

export const terrainLocale: Record<Terrain, string> = {
  indoor: "Indoor",
  outdoor: "Field",
  street: "Urban",
};

export const difficultyLocale: Record<string, string> = {
  normal: "Normal",
  hard: "Hard",
  very_hard: "Very Hard",
  hardcore: "Hardcore",
  extreme: "Extreme",
  insane: "Insane",
  torment: "Torment",
  lunatic: "Lunatic",
};

export const eventTypeLocale: Record<EventType, string> = {
  live: "Official Livestream",
  event: "Event",
  immortal_event: "Event Recap",
  mini_event: "Mini Event",
  guide_mission: "Guide Task",
  collab: "Collab Event",
  fes: "Fest Event",
  pickup: "Pick-Up Recruitment",
  campaign: "Campaign",
  joint_firing_drill: "Joint Firing Drill",
  main_story: "Main Story",
  mini_story: "Mini Story",
  ko_voice: "Korean Voice-Over",
  battle_pass: "Battle Pass",
  update: "Maintenance / Update",
};

export const raidTypeLocale: Record<RaidType, string> = {
  raid: "Raid",
  total_assault: "Total Assault",
  elimination: "Grand Assault",
  unlimit: "Final Restriction Release",
  allied: "Allied Operation",
};

export const timelineContentTypeLocale: Record<TimelineContentType, string> = {
  live: "Official Livestream",
  event: "Event",
  mini_event: "Mini Event",
  pickup: "Pick-Up Recruitment",
  main_story: "Main Story",
  mini_story: "Mini Story",
  ko_voice: "Korean Voice-Over",
  campaign: "Campaign",
  joint_firing_drill: "Joint Firing Drill",
  raid: "Raid",
  total_assault: "Total Assault",
  elimination: "Grand Assault",
  unlimit: "Final Restriction Release",
  allied: "Allied Operation",
};

/** Compact labels for the student directory card and group headings. */
export const schoolShortLocale: Record<string, string> = {
  abydos: "Abydos",
  shanhaijing: "Shanhaijing",
  hyakkiyako: "Hyakkiyako",
  millennium: "Millennium",
  srt: "SRT",
  arius: "Arius",
  trinity: "Trinity",
  gehenna: "Gehenna",
  valkyrie: "Valkyrie",
  redwinter: "Red Winter",
  sakugawa: "Sakugawa",
  tokiwadai: "Tokiwadai",
  highlander: "Highlander",
  wildhunt: "Wildhunt",
  odyssey: "Odyssey",
  others: "Other",
};

export const tacticRoleLocale: Record<TacticRole, string> = {
  attacker: "Dealer",
  tank: "Tank",
  healer: "Healer",
  support: "Support",
  tactical_support: "T.S.",
};

export const positionLocale: Record<"front" | "middle" | "back", string> = {
  front: "FRONT",
  middle: "MIDDLE",
  back: "BACK",
};

export const equipmentTypeLocale: Record<string, string> = {
  hat: "Hat",
  gloves: "Gloves",
  shoes: "Shoes",
  bag: "Bag",
  badge: "Badge",
  hairpin: "Hairpin",
  charm: "Amulet",
  watch: "Wristwatch",
  necklace: "Necklace",
};

// The short label under a student thumbnail: the recruitment's kind, and whether the student returns.
export function recruitmentLabelLocale({ recruitmentType, rerun }: { recruitmentType: string; rerun: boolean }) {
  const labels: Record<string, string> = {
    archive: "Archive",
    recollect: "Recollection",
    encore: "Encore",
    usual: rerun ? "Std Rerun" : "Standard",
    limited: rerun ? "Ltd Rerun" : "Limited",
    fes: rerun ? "Fest Rerun" : "Fest",
    premium_dash: "Premium",
    given: "Free",
  };
  return labels[recruitmentType] ?? "-";
}

export const minigameTypeLabels: Record<keyof typeof koreanMinigameTypeLabels, string | null> = {
  roguelike: null,
  prize_exchange: null,
  dice: null,
  defense: null,
  card_flip: "Card Shop",
  fortune_gacha: null,
  box_gacha: null,
  clue_search: null,
  treasure_hunt: "Treasure Hunt",
  road_puzzle: "Railroad Puzzle",
  janken: "Crab Tournament",
  card_game: "Card Game",
  event_location: "Event Lessons",
};

export const campaignCategoryLocale: Record<string, string> = {
  bounty_hunt: "Bounty",
  commision: "Commissions",
  exp: "Account EXP",
  mission_hard: "Hard Missions",
  mission_normal: "Normal Missions",
  schedule: "Lessons",
  scrimmage: "Scrimmage",
  virtual_aptitude_test: "Virtual Aptitude Test",
};

export const drillTypeLocale: Record<string, string> = {
  shooting: "Shooting",
  defense: "Defense",
  assault: "Breakthrough",
  escort: "Escort",
};

export const pickupGroupTypeLocale: Record<string, string> = {
  limited: "Limited Recruitment",
  usual: "Pick-Up Recruitment",
  fes: "Fest Recruitment",
  encore: "Encore Recruitment",
  archive: "Archive Recruitment",
  recollect: "Recollection Recruitment",
  given: "Free",
};
