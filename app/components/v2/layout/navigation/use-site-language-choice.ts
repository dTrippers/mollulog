import { type MouseEvent, useCallback, useEffect, useState } from "react";
import type { PreferenceSubmission } from "~/auth/preference.server";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { isEnglishSiteOpen } from "~/lib/english-site";
import { submitPreference } from "~/lib/preference-submission.client";
import { isKoreanLanguageTag, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";

// A slow or failed save must not hold the visitor on the page they want to leave.
const MAX_SAVE_WAIT_MS = 1000;

type SiteLanguageChoiceDependencies = {
  submit?: (preference: PreferenceSubmission) => Promise<unknown>;
  openAddress?: (href: string) => void;
};

function openInThisTab(href: string) {
  window.location.assign(href);
}

// Whether the visitor has settled the site language, by choosing one or by closing the English hint. Either ends the
// hint for good. The browser's language is known only on the client, so the hint is never part of the server's HTML.
export function useSiteLanguageChoice(
  storedChoice: boolean,
  { submit = submitPreference, openAddress = openInThisTab }: SiteLanguageChoiceDependencies = {},
) {
  const language = useSiteLanguage();
  const [settled, setSettled] = useState(storedChoice);
  const [prefersOtherLanguage, setPrefersOtherLanguage] = useState(false);

  useEffect(() => {
    const firstLanguage = navigator.languages?.[0] ?? navigator.language;
    setPrefersOtherLanguage(Boolean(firstLanguage) && !isKoreanLanguageTag(firstLanguage));
  }, []);

  const settle = useCallback(
    (siteLanguage: SiteLanguage) => {
      setSettled(true);
      return submit({ siteLanguageSettled: true, siteLanguage }).catch(() => undefined);
    },
    [submit],
  );

  const closeHint = useCallback(() => {
    void settle(language);
  }, [language, settle]);

  // Leaving at once would cancel the save, and the next page would offer the hint again.
  const handleLanguageLinkClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const { href } = event.currentTarget;
      const chosen = parseSiteAddress(new URL(href).pathname).language;
      if (settled && chosen === language) return;
      const saved = settle(chosen);
      const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
      if (opensElsewhere) return;
      event.preventDefault();
      const waited = new Promise((resolve) => setTimeout(resolve, MAX_SAVE_WAIT_MS));
      void Promise.race([saved, waited]).then(() => openAddress(href));
    },
    [language, openAddress, settle, settled],
  );

  return {
    showHint: isEnglishSiteOpen() && language === "ko" && prefersOtherLanguage && !settled,
    closeHint,
    handleLanguageLinkClick,
  };
}
