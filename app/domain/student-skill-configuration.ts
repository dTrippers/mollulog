import type { SiteLanguage } from "~/lib/site-language";

export const KOREAN_EX_SKILL_MAX_LEVEL = 5;
export const EX_SKILL_MAX_LEVEL = 6;

// Current growth uses GL for MAX. Explicit levels, targets and previews use the student's catalog cap.
export function getCurrentExSkillMaxLevel(catalogMax: number): number {
  return Math.min(KOREAN_EX_SKILL_MAX_LEVEL, catalogMax);
}

export function getStudentExSkillMaxLevel(
  skills: readonly { skillType: string; maxLevel: number }[],
): number | null {
  const maxLevel = Math.max(0, ...skills.filter((skill) => skill.skillType === "ex").map((skill) => skill.maxLevel));
  return Number.isInteger(maxLevel) && maxLevel >= 1 && maxLevel <= EX_SKILL_MAX_LEVEL ? maxLevel : null;
}

export function getExSkillLevelError(
  value: number | null | undefined,
  maxLevel: number | null | undefined,
  language: SiteLanguage = "ko",
): string | null {
  if (value == null) return null;
  if (maxLevel == null) {
    return {
      ko: "학생 정보를 확인하지 못했어요. 잠시 후 다시 시도해주세요",
      en: "Couldn't read this student's data. Please try again in a moment.",
      ja: "生徒の情報を確認できませんでした。しばらくしてからもう一度お試しください。",
    }[language];
  }
  if (Number.isInteger(value) && value >= 1 && value <= maxLevel) return null;
  return {
    ko: `EX 스킬은 1~${maxLevel} 사이로 입력해주세요.`,
    en: `EX Skill must be between 1 and ${maxLevel}.`,
    ja: `EXスキルは1〜${maxLevel}の範囲で入力してください。`,
  }[language];
}

export type SkillConfigurationThresholds = {
  formIndex: number;
  minimumWeaponStar: number;
  minimumGearTier: number;
};

export function selectUniqueMaximalSkillConfiguration<T extends SkillConfigurationThresholds>(
  configurations: readonly T[],
  formIndex: number,
  weaponStar: number,
  gearTier: number,
): T | undefined {
  const candidates = configurations.filter(
    (configuration) =>
      configuration.formIndex === formIndex &&
      configuration.minimumWeaponStar <= weaponStar &&
      configuration.minimumGearTier <= gearTier,
  );
  const maximal = candidates.filter(
    (candidate) =>
      !candidates.some(
        (other) =>
          other !== candidate &&
          other.minimumWeaponStar >= candidate.minimumWeaponStar &&
          other.minimumGearTier >= candidate.minimumGearTier &&
          (other.minimumWeaponStar > candidate.minimumWeaponStar || other.minimumGearTier > candidate.minimumGearTier),
      ),
  );
  return maximal.length === 1 ? maximal[0] : undefined;
}
