// Written by scripts/build-messages.mjs from "validation" in messages/*/growth-planner.json. Do not edit.
import { withTopicParticle } from "~/lib/korean";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    abilityNeedsWeapon: "능력 개방은 고유무기 장착 후 입력할 수 있어요",
    targetAbilityNeedsWeapon: "능력 개방 목표값은 고유무기 장착 후 입력할 수 있어요",
    range: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `${withTopicParticle(String(name))} ${min}부터 ${max} 사이만 입력할 수 있어요`,
    targetRange: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `${name} 목표값은 ${min}부터 ${max} 사이만 입력할 수 있어요`,
  },
  en: {
    abilityNeedsWeapon: "Talent Unlock needs the Exclusive Weapon.",
    targetAbilityNeedsWeapon: "A Talent Unlock target needs the Exclusive Weapon.",
    range: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `${name} must be between ${min} and ${max}.`,
    targetRange: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `The ${name} target must be between ${min} and ${max}.`,
  },
  ja: {
    abilityNeedsWeapon: "能力解放は固有武器を装備してから入力できます",
    targetAbilityNeedsWeapon: "能力解放の目標値は固有武器を装備してから入力できます",
    range: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `${name}は${min}〜${max}の範囲で入力できます`,
    targetRange: ({ max, min, name }: { max: string | number; min: string | number; name: string | number }) => `${name}の目標値は${min}〜${max}の範囲で入力できます`,
  },
});
