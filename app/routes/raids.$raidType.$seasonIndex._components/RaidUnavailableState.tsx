import { ClockIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { gameTerms } from "~/locales";
import { messages } from "~/messages/raid-season/raid-unavailable-state";
import type { RaidType } from "~/models/content.d";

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
        {raidType ? t.preparingType({ type: gameTerms[language].raidType[raidType] }) : t.preparing}
      </p>
      <p className="text-sm text-v2-fg-secondary">{t.chooseReady}</p>
    </div>
  );
}
