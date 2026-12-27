import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { getExSkillLevelError } from "./student-skill-configuration";

/**
 * The translations of the messages the importer and the draft review refuse input with. Those checks write Korean, and their
 * behaviour is the same in every language, so only what a screen shows is translated here.
 */

const TRANSLATED_MESSAGES: Record<TranslatedLanguage, Readonly<Record<string, string>>> = {
  en: {
    "데이터를 가져오지 못했어요. SchaleDB 또는 Justin163 플래너에서 내보낸 데이터를 그대로 붙여넣었는지 확인해주세요.":
      "Couldn't import the data. Check that you pasted the exact data exported from SchaleDB or Justin163's planner.",
    "가져올 데이터를 입력해주세요.": "Enter the data to import.",
    "학생 등급은 1부터 9까지의 값만 가져올 수 있어요.": "Only student star levels from 1 to 9 can be imported.",
    "가져올 학생 데이터가 없어요.": "There's no student data to import.",
    "데이터를 가져오지 못했어요. 같은 학생의 데이터가 여러 번 들어 있어요.":
      "Couldn't import the data. It contains the same student more than once.",
    "숫자 형식이 아닌 값이 있어요.": "Some values aren't numbers.",
    "변경된 항목이 없어요": "There are no changes.",
    "아이템 수량은 0 이상의 정수만 입력해주세요": "Enter item quantities as whole numbers of 0 or more.",
    "학생 등급은 1부터 9까지의 정수만 입력해주세요": "Enter star levels as whole numbers from 1 to 9.",
    "반영할 항목을 찾을 수 없어요": "Couldn't find the entries to apply.",
    "중복된 반영 항목이 있어요": "Some entries are selected more than once.",
    "반영할 항목이 가져온 데이터와 일치하지 않아요": "The selected entries don't match the imported data.",
    "반영할 항목을 선택해주세요": "Select the entries to apply.",
    "학생 상태 변경안 데이터를 찾을 수 없어요": "Couldn't read the imported student data.",
    "학생 상태 변경안 데이터를 읽을 수 없어요": "Couldn't read the imported student data.",
    "학생 상태 변경안 데이터 형식이 올바르지 않아요": "The imported student data isn't in the right format.",
    "학생 현재 상태 데이터 형식이 올바르지 않아요": "The current student state isn't in the right format.",
    "학생 육성 목표 데이터 형식이 올바르지 않아요": "The growth goal data isn't in the right format.",
    "학생 상태 변경안의 등급 정보가 일치하지 않아요": "The star levels in the imported data don't match.",
    "다른 곳에서 값이 변경되었어요. 새로고침 후 다시 확인해주세요.":
      "A value was changed somewhere else. Reload and check again.",
    "학생 정보를 확인하지 못했어요. 잠시 후 다시 시도해주세요":
      "Couldn't read this student's data. Please try again in a moment.",
  },
  ja: {
    "데이터를 가져오지 못했어요. SchaleDB 또는 Justin163 플래너에서 내보낸 데이터를 그대로 붙여넣었는지 확인해주세요.": "データをインポートできませんでした。SchaleDBまたはJustin163プランナーからエクスポートしたデータをそのまま貼り付けたか確認してください。",
    "가져올 데이터를 입력해주세요.": "インポートするデータを入力してください。",
    "학생 등급은 1부터 9까지의 값만 가져올 수 있어요.": "インポートできる生徒のレアリティは1〜9の値のみです。",
    "가져올 학생 데이터가 없어요.": "インポートする生徒のデータがありません。",
    "데이터를 가져오지 못했어요. 같은 학생의 데이터가 여러 번 들어 있어요.": "データをインポートできませんでした。同じ生徒のデータが複数含まれています。",
    "숫자 형식이 아닌 값이 있어요.": "数値ではない値があります。",
    "변경된 항목이 없어요": "変更された項目はありません。",
    "아이템 수량은 0 이상의 정수만 입력해주세요": "アイテムの数量は0以上の整数で入力してください。",
    "학생 등급은 1부터 9까지의 정수만 입력해주세요": "生徒のレアリティは1〜9の整数で入力してください。",
    "반영할 항목을 찾을 수 없어요": "反映する項目が見つかりません。",
    "중복된 반영 항목이 있어요": "反映する項目が重複しています。",
    "반영할 항목이 가져온 데이터와 일치하지 않아요": "反映する項目がインポートしたデータと一致しません。",
    "반영할 항목을 선택해주세요": "反映する項目を選択してください。",
    "학생 상태 변경안 데이터를 찾을 수 없어요": "インポートした生徒データを読み取れません。",
    "학생 상태 변경안 데이터를 읽을 수 없어요": "インポートした生徒データを読み取れません。",
    "학생 상태 변경안 데이터 형식이 올바르지 않아요": "インポートした生徒データの形式が正しくありません。",
    "학생 현재 상태 데이터 형식이 올바르지 않아요": "生徒の現在の状態の形式が正しくありません。",
    "학생 육성 목표 데이터 형식이 올바르지 않아요": "育成目標のデータの形式が正しくありません。",
    "학생 상태 변경안의 등급 정보가 일치하지 않아요": "インポートしたデータのレアリティが一致しません。",
    "다른 곳에서 값이 변경되었어요. 새로고침 후 다시 확인해주세요.": "別の場所で値が変更されました。再読み込みしてからもう一度確認してください。",
    "학생 정보를 확인하지 못했어요. 잠시 후 다시 시도해주세요": "生徒の情報を確認できませんでした。しばらくしてからもう一度お試しください。",
  },
};

// The names the range checks give a value.
const TRANSLATED_VALUE_NAMES: Record<TranslatedLanguage, Readonly<Record<string, string>>> = {
  en: {
    레벨: "Level",
    "학생 등급": "Star level",
    "고유무기 레벨": "Exclusive Weapon level",
    "EX 스킬": "EX Skill",
    "기본 스킬": "Basic Skill",
    "강화 스킬": "Enhanced Skill",
    "서브 스킬": "Sub Skill",
    "장비 1": "Equipment 1",
    "장비 2": "Equipment 2",
    "장비 3": "Equipment 3",
    애용품: "Unique Item",
    "능력 개방 체력": "Talent Unlock Max HP",
    "능력 개방 공격력": "Talent Unlock ATK",
    "능력 개방 치유력": "Talent Unlock Healing",
    "능력 해방": "Talent Unlock",
    "인연 랭크": "Relationship Rank",
    등급: "star level",
  },
  ja: {
    레벨: "レベル",
    "학생 등급": "生徒のレアリティ",
    "고유무기 레벨": "固有武器レベル",
    "EX 스킬": "EXスキル",
    "기본 스킬": "ノーマルスキル",
    "강화 스킬": "パッシブスキル",
    "서브 스킬": "サブスキル",
    "장비 1": "装備1",
    "장비 2": "装備2",
    "장비 3": "装備3",
    애용품: "愛用品",
    "능력 개방 체력": "能力解放 最大HP",
    "능력 개방 공격력": "能力解放 攻撃力",
    "능력 개방 치유력": "能力解放 治癒力",
    "능력 해방": "能力解放",
    "인연 랭크": "絆ランク",
    등급: "レアリティ",
  },
};

function translatedValueName(name: string, language: TranslatedLanguage): string | null {
  const names = TRANSLATED_VALUE_NAMES[language];
  if (names[name]) return names[name];
  if (!name.startsWith("목표 ")) return null;
  const target = names[name.slice("목표 ".length)];
  return target ? { en: `Target ${target}`, ja: `目標の${target}` }[language] : null;
}

type RangeText = (name: string, groups: string[]) => string;

const RANGE_PATTERNS: readonly ({ pattern: RegExp } & Record<TranslatedLanguage, RangeText>)[] = [
  {
    pattern: /^(.+)은\(는\) (\d+)부터 (\d+) 사이만 입력할 수 있어요$/,
    en: (name, [min, max]) => `${name} must be from ${min} to ${max}.`,
    ja: (name, [min, max]) => `${name}は${min}〜${max}の範囲で入力してください。`,
  },
  {
    pattern: /^(.+)은\(는\) 현재 성급 기준 0부터 (\d+) 사이만 입력할 수 있어요$/,
    // A goal is checked against the star level of the goal, though the Korean message says the current one.
    en: (name, [max]) =>
      `${name} must be from 0 to ${max} at the ${name.startsWith("Target ") ? "target" : "current"} star level.`,
    ja: (name, [max]) =>
      `${name}は、${name.startsWith("目標の") ? "目標" : "現在"}のレアリティでは0〜${max}の範囲で入力してください。`,
  },
  {
    pattern: /^(.+)은\(는\) (\d+) 이상만 입력할 수 있어요$/,
    en: (name, [min]) => `${name} must be at least ${min}.`,
    ja: (name, [min]) => `${name}は${min}以上で入力してください。`,
  },
  {
    pattern: /^(.+)은\(는\) 정수만 입력할 수 있어요$/,
    en: (name) => `${name} must be a whole number.`,
    ja: (name) => `${name}は整数で入力してください。`,
  },
  {
    pattern: /^(.+)은\(는\) 1부터 9까지의 정수만 입력해주세요$/,
    en: (name) => `${name} must be a whole number from 1 to 9.`,
    ja: (name) => `${name}は1〜9の整数で入力してください。`,
  },
  {
    pattern: /^(.+)은\(는\) 고유무기 장착 후 입력할 수 있어요$/,
    en: (name) => `${name} can be entered once the Exclusive Weapon is equipped.`,
    ja: (name) => `${name}は固有武器の解放後に入力できます。`,
  },
];

/**
 * The message in the language of the page. A Korean message is returned as it is; one without a translation becomes
 * `fallback`, so a translated page never shows the Korean one.
 */
export function studentStateMessage(message: string, language: SiteLanguage, fallback: string): string {
  if (!isTranslatedLanguage(language)) return message;

  const exact = TRANSLATED_MESSAGES[language][message];
  if (exact) return exact;

  const exSkill = /^EX 스킬은 1~(\d+) 사이로 입력해주세요\.$/.exec(message);
  if (exSkill) return getExSkillLevelError(0, Number(exSkill[1]), language) ?? fallback;

  for (const range of RANGE_PATTERNS) {
    const match = range.pattern.exec(message);
    const name = match ? translatedValueName(match[1], language) : null;
    if (match && name) return range[language](name, match.slice(2));
  }
  return /[가-힣]/.test(message) ? fallback : message;
}
