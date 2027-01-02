// Written by scripts/build-messages.mjs from "validation" in messages/*/student-detail.json. Do not edit.
import { withTopicParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    integer: ({ label }: { label: string | number }) => `${withTopicParticle(String(label))} 정수로 입력해주세요.`,
    tierRange: ({ initialTier, maxWeaponTier }: { initialTier: string | number; maxWeaponTier: string | number }) => `성급은 ★${initialTier}부터 고유무기 ${maxWeaponTier}까지 선택해주세요.`,
    weaponBeforeEquip: "고유무기 Lv는 고유무기를 장착한 뒤 입력할 수 있어요.",
    weaponMax: ({ max, weaponTier }: { max: string | number; weaponTier: string | number }) => `고유무기 ${weaponTier}단계에서는 고유무기 Lv를 ${max}까지 입력할 수 있어요.`,
    abilityBeforeEquip: "능력 개방은 고유무기 장착 후 입력할 수 있어요.",
    notApplicable: ({ label }: { label: string | number }) => `${withTopicParticle(String(label))} 이 학생에게 입력할 수 없어요.`,
    equipmentUnknown: ({ slot }: { slot: string | number }) => `장비 ${slot} 정보를 확인하지 못했어요.`,
    equipmentRange: ({ max, min, slot }: { max: string | number; min: string | number; slot: string | number }) => `장비 ${slot} Lv는 ${min}부터 ${max} 사이로 입력해주세요.`,
    range: ({ label, max, min }: { label: string | number; max: string | number; min: string | number }) => `${withTopicParticle(String(label))} ${min}~${max} 사이로 입력해주세요.`,
  },
  en: {
    integer: ({ label }: { label: string | number }) => `${label} must be a whole number.`,
    tierRange: ({ initialTier, maxWeaponTier }: { initialTier: string | number; maxWeaponTier: string | number }) => `Choose a Star Level from ★${initialTier} to Exclusive Weapon ${maxWeaponTier}.`,
    weaponBeforeEquip: "You can enter Exclusive Weapon Level after the Exclusive Weapon is equipped.",
    weaponMax: ({ max, weaponTier }: { max: string | number; weaponTier: string | number }) => `At Exclusive Weapon ${weaponTier}, Exclusive Weapon Level can be up to ${max}.`,
    abilityBeforeEquip: "You can enter Talent Unlock after the Exclusive Weapon is equipped.",
    notApplicable: ({ label }: { label: string | number }) => `${label} can't be entered for this student.`,
    equipmentUnknown: ({ slot }: { slot: string | number }) => `Couldn't check Equipment Slot ${slot}.`,
    equipmentRange: ({ max, min, slot }: { max: string | number; min: string | number; slot: string | number }) => `Enter Equipment Slot ${slot} Level from ${min} to ${max}.`,
    range: ({ label, max, min }: { label: string | number; max: string | number; min: string | number }) => `Enter ${label} from ${min} to ${max}.`,
  },
  ja: {
    integer: ({ label }: { label: string | number }) => `${label}は整数で入力してください。`,
    tierRange: ({ initialTier, maxWeaponTier }: { initialTier: string | number; maxWeaponTier: string | number }) => `レアリティは★${initialTier}から固有武器★${maxWeaponTier}までの範囲で選んでください。`,
    weaponBeforeEquip: "固有武器Lvは、固有武器を装備してから入力できます。",
    weaponMax: ({ max, weaponTier }: { max: string | number; weaponTier: string | number }) => `固有武器★${weaponTier}では、固有武器Lvは${max}まで入力できます。`,
    abilityBeforeEquip: "能力解放は固有武器を装備してから入力できます。",
    notApplicable: ({ label }: { label: string | number }) => `${label}はこの生徒には入力できません。`,
    equipmentUnknown: ({ slot }: { slot: string | number }) => `装備${slot}の情報を確認できませんでした。`,
    equipmentRange: ({ max, min, slot }: { max: string | number; min: string | number; slot: string | number }) => `装備${slot}のLvは${min}から${max}の範囲で入力してください。`,
    range: ({ label, max, min }: { label: string | number; max: string | number; min: string | number }) => `${label}は${min}〜${max}の範囲で入力してください。`,
  },
});
