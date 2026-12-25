import type { SiteLanguage } from "~/lib/site-language";

/**
 * The English of the messages the importer and the draft review refuse input with. Those checks write Korean, and their
 * behaviour is the same in both languages, so only what a screen shows is translated here.
 */

const ENGLISH_MESSAGES: Readonly<Record<string, string>> = {
  "데이터를 가져오지 못했어요. SchaleDB 또는 Justin163 플래너에서 내보낸 데이터를 그대로 붙여넣었는지 확인해주세요.":
    "Couldn't import the data. Check that you pasted the data exported from SchaleDB or Justin163's planner as it is.",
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
};

// The names the range checks give a value.
const ENGLISH_VALUE_NAMES: Readonly<Record<string, string>> = {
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
};

function englishValueName(name: string): string | null {
  if (ENGLISH_VALUE_NAMES[name]) return ENGLISH_VALUE_NAMES[name];
  if (!name.startsWith("목표 ")) return null;
  const target = ENGLISH_VALUE_NAMES[name.slice("목표 ".length)];
  return target ? `Target ${target}` : null;
}

const RANGE_PATTERNS: readonly [RegExp, (name: string, groups: string[]) => string][] = [
  [
    /^(.+)은\(는\) (\d+)부터 (\d+) 사이만 입력할 수 있어요$/,
    (name, [min, max]) => `${name} must be from ${min} to ${max}.`,
  ],
  [
    /^(.+)은\(는\) 현재 성급 기준 0부터 (\d+) 사이만 입력할 수 있어요$/,
    // A goal is checked against the star level of the goal, though the Korean message says the current one.
    (name, [max]) =>
      `${name} must be from 0 to ${max} at the ${name.startsWith("Target ") ? "target" : "current"} star level.`,
  ],
  [/^(.+)은\(는\) (\d+) 이상만 입력할 수 있어요$/, (name, [min]) => `${name} must be at least ${min}.`],
  [/^(.+)은\(는\) 정수만 입력할 수 있어요$/, (name) => `${name} must be a whole number.`],
  [/^(.+)은\(는\) 1부터 9까지의 정수만 입력해주세요$/, (name) => `${name} must be a whole number from 1 to 9.`],
  [
    /^(.+)은\(는\) 고유무기 장착 후 입력할 수 있어요$/,
    (name) => `${name} can be entered once the Exclusive Weapon is equipped.`,
  ],
];

/**
 * The message in the language of the page. A Korean message is returned as it is; one without an English text becomes
 * `fallback`, so the English page never shows the Korean one.
 */
export function studentStateMessage(message: string, language: SiteLanguage, fallback: string): string {
  if (language === "ko") return message;

  const exact = ENGLISH_MESSAGES[message];
  if (exact) return exact;

  const exSkill = /^EX 스킬은 1~(\d+) 사이로 입력해주세요\.$/.exec(message);
  if (exSkill) return `EX Skill must be between 1 and ${exSkill[1]}.`;

  for (const [pattern, english] of RANGE_PATTERNS) {
    const match = pattern.exec(message);
    const name = match ? englishValueName(match[1]) : null;
    if (match && name) return english(name, match.slice(2));
  }
  return /[가-힣]/.test(message) ? fallback : message;
}
