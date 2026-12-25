import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: { api: "몰루로그 API", center: "몰루로그 개발자 센터", beta: "베타" },
  en: { api: "MolluLog API", center: "MolluLog Developer Center", beta: "Beta" },
});

export function ApiName() {
  const t = messages[useSiteLanguage()];
  return (
    <span className="whitespace-nowrap">
      {t.api}
      <sup className="ml-1 text-xs font-medium text-v2-fg-tertiary">{t.beta}</sup>
    </span>
  );
}

export function DeveloperCenterName() {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    // The English name is too long for one line on a narrow phone, so it may wrap between words.
    <span className={language === "ko" ? "whitespace-nowrap" : undefined}>
      {t.center}
      <sup className="ml-1 text-xs font-medium text-v2-fg-tertiary">{t.beta}</sup>
    </span>
  );
}
