import { ClockIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import type { RaidType } from "~/models/content.d";

const messages = defineMessages({
  ko: {
    preparing: "정보를 준비 중이에요",
    preparingType: (type: string) => `${type} 정보를 준비 중이에요`,
    chooseReady: "정보가 준비된 콘텐츠를 선택해 확인해 보세요",
  },
  en: {
    preparing: "This data isn't ready yet.",
    preparingType: (type: string) => `${type} data isn't ready yet.`,
    chooseReady: "Choose a season that has data.",
  },
});

type RaidUnavailableStateProps = {
  raidType?: RaidType;
};

export default function RaidUnavailableState({ raidType }: RaidUnavailableStateProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <div className="flex w-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      {raidType ? <ClockIcon className="size-8 text-v2-fg-tertiary" aria-hidden="true" /> : null}
      <p className="text-base font-semibold text-v2-fg">
        {raidType ? t.preparingType(gameTerms[language].raidType[raidType]) : t.preparing}
      </p>
      <p className="text-sm text-v2-fg-secondary">{t.chooseReady}</p>
    </div>
  );
}
