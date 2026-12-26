import type { RaidRecordSnapshotField } from "~/domain/raid-record";
import type { GameTextLanguage } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";
import { splitVisibleStudentName } from "../students/split-student-name";

export type RaidPartyStudent = {
  uid: string;
  name: string;
  // Set where the name is not in the language of the page.
  nameLanguage?: GameTextLanguage;
  // Other names the student goes by, which the search also matches.
  altNames: string[];
  role: "striker" | "special";
  initialTier: number;
  equipmentSlots: number;
  exSkillMaxLevel?: number | null;
};

// "시로코*테러" reads as "시로코(테러)", as the other v2 pickers show it. English has a space before the bracket.
export function formatRaidStudentName(rawName: string, language: SiteLanguage = "ko"): string {
  const { name, variant } = splitVisibleStudentName(rawName);
  if (!variant) return name;
  return language === "ko" ? `${name}(${variant})` : `${name} (${variant})`;
}

// A value the student cannot have: an equipment slot they lack, or a weapon or ability release below ★6.
export function isRaidGrowthFieldApplicable(
  field: RaidRecordSnapshotField,
  student: Pick<RaidPartyStudent, "equipmentSlots"> | undefined,
  tier: number | undefined,
): boolean {
  if (field === "equip1" || field === "equip2" || field === "equip3") {
    const index = Number(field.slice(-1)) - 1;
    return student !== undefined && index < student.equipmentSlots;
  }
  if (field === "weaponLevel" || field === "abilityHp" || field === "abilityAtk" || field === "abilityHeal") {
    return tier === undefined || tier > 5;
  }
  return true;
}
