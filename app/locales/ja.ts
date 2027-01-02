import type { Attack, Defense } from "~/graphql/graphql";
import type { EventType, RaidType, Role, TacticRole, Terrain } from "~/models/content.d";
import type { TimelineContentType } from "~/models/timeline-content";
import type { minigameTypeLabels as koreanMinigameTypeLabels } from "./ko";

// Japanese game terms follow the text of the Japanese client. The Korean counterparts are in `ko.ts`; colors and orders,
// which no language changes, stay there too. `index.ts` pairs the languages for screens that exist in all of them.

export const attackTypeLocale: Record<Attack, string> = {
  explosive: "爆発",
  piercing: "貫通",
  mystic: "神秘",
  sonic: "振動",
  chemical: "分解",
  normal: "通常",
};

export const defenseTypeLocale: Record<Defense, string> = {
  light: "軽装備",
  heavy: "重装甲",
  special: "特殊装甲",
  elastic: "弾力装甲",
  composite: "複合装甲",
  normal: "通常",
};

export const defenseTypeShortLocale: Record<Defense, string> = {
  light: "軽装",
  heavy: "重装",
  special: "特殊",
  elastic: "弾力",
  composite: "複合",
  normal: "通常",
};

export const roleLocale: Record<Role, string> = {
  striker: "ストライカー",
  special: "スペシャル",
};

export const terrainLocale: Record<Terrain, string> = {
  indoor: "屋内",
  outdoor: "屋外",
  street: "市街地",
};

export const difficultyLocale: Record<string, string> = {
  normal: "NORMAL",
  hard: "HARD",
  very_hard: "VERYHARD",
  hardcore: "HARDCORE",
  extreme: "EXTREME",
  insane: "INSANE",
  torment: "TORMENT",
  lunatic: "LUNATIC",
};

export const eventTypeLocale: Record<EventType, string> = {
  live: "公式生放送",
  event: "イベント",
  immortal_event: "イベント常設化",
  mini_event: "ミニイベント",
  guide_mission: "ガイドミッション",
  collab: "コラボイベント",
  fes: "フェスイベント",
  pickup: "ピックアップ募集",
  campaign: "キャンペーン",
  joint_firing_drill: "合同火力演習",
  main_story: "メインストーリー",
  mini_story: "ミニストーリー",
  ko_voice: "韓国語ボイス",
  battle_pass: "バトルパス",
  update: "メンテナンス・アップデート",
};

export const raidTypeLocale: Record<RaidType, string> = {
  raid: "レイド",
  total_assault: "総力戦",
  elimination: "大決戦",
  unlimit: "制約解除決戦",
  allied: "連合作戦",
};

export const timelineContentTypeLocale: Record<TimelineContentType, string> = {
  live: "公式生放送",
  event: "イベント",
  mini_event: "ミニイベント",
  pickup: "ピックアップ募集",
  main_story: "メインストーリー",
  mini_story: "ミニストーリー",
  ko_voice: "韓国語ボイス",
  campaign: "キャンペーン",
  joint_firing_drill: "合同火力演習",
  raid: "レイド",
  total_assault: "総力戦",
  elimination: "大決戦",
  unlimit: "制約解除決戦",
  allied: "連合作戦",
};

/** Compact labels for the student directory card and group headings. */
export const schoolShortLocale: Record<string, string> = {
  abydos: "アビドス",
  shanhaijing: "山海経",
  hyakkiyako: "百鬼夜行",
  millennium: "ミレニアム",
  srt: "SRT",
  arius: "アリウス",
  trinity: "トリニティ",
  gehenna: "ゲヘナ",
  valkyrie: "ヴァルキューレ",
  redwinter: "レッドウィンター",
  sakugawa: "柵川",
  tokiwadai: "常盤台",
  highlander: "ハイランダー",
  wildhunt: "ワイルドハント",
  odyssey: "オデュッセイア",
  others: "その他",
};

export const tacticRoleLocale: Record<TacticRole, string> = {
  attacker: "アタッカー",
  tank: "タンク",
  healer: "ヒーラー",
  support: "サポーター",
  tactical_support: "T.S.",
};

export const positionLocale: Record<"front" | "middle" | "back", string> = {
  front: "FRONT",
  middle: "MIDDLE",
  back: "BACK",
};

export const equipmentTypeLocale: Record<string, string> = {
  hat: "帽子",
  gloves: "グローブ",
  shoes: "シューズ",
  bag: "バッグ",
  badge: "バッジ",
  hairpin: "ヘアピン",
  charm: "お守り",
  watch: "腕時計",
  necklace: "ネックレス",
};

// The short label under a student thumbnail: the recruitment's kind, and whether the student returns.
export function recruitmentLabelLocale({ recruitmentType, rerun }: { recruitmentType: string; rerun: boolean }) {
  const labels: Record<string, string> = {
    archive: "アーカイブ",
    recollect: "リコレクト",
    encore: "アンコール",
    usual: rerun ? "恒常・復刻" : "恒常・新規",
    limited: rerun ? "限定・復刻" : "限定・新規",
    fes: rerun ? "フェス・復刻" : "フェス・新規",
    premium_dash: "プレミアム",
    given: "配布",
  };
  return labels[recruitmentType] ?? "-";
}

export const minigameTypeLabels: Record<keyof typeof koreanMinigameTypeLabels, string | null> = {
  roguelike: null,
  prize_exchange: null,
  dice: null,
  defense: null,
  card_flip: "カードショップ",
  fortune_gacha: null,
  box_gacha: null,
  clue_search: null,
  treasure_hunt: "宝探し",
  road_puzzle: "鉄道パズル",
  janken: "武術大会",
  card_game: "カードゲーム",
  event_location: "イベントスケジュール",
};

export const campaignCategoryLocale: Record<string, string> = {
  bounty_hunt: "指名手配",
  commision: "特別依頼",
  exp: "先生レベル経験値",
  mission_hard: "任務（Hard）",
  mission_normal: "任務（Normal）",
  schedule: "スケジュール",
  scrimmage: "学園交流会",
  virtual_aptitude_test: "仮想適性試験",
};

export const drillTypeLocale: Record<string, string> = {
  shooting: "射撃",
  defense: "防御",
  assault: "突破",
  escort: "護衛",
};

export const pickupGroupTypeLocale: Record<string, string> = {
  limited: "限定募集",
  usual: "ピックアップ募集",
  fes: "フェス募集",
  encore: "アンコール募集",
  archive: "アーカイブ募集",
  recollect: "リコレクト募集",
  given: "配布",
};
