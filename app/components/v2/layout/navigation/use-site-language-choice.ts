import { type MouseEvent, useCallback, useEffect, useState } from "react";
import type { PreferenceSubmission } from "~/auth/preference.server";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { isEnglishSiteOpen } from "~/lib/english-site";
import { submitPreference } from "~/lib/preference-submission.client";
import { isKoreanLanguageTag, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";

// A slow or failed save must not hold the visitor on the page they want to leave.
const MAX_SAVE_WAIT_MS = 1000;
// How long the settings popover stands open before its language changes, and again before the page does.
const SHOW_STEP_MS = 500;
// Set just before a switch from the hint, so the page in the other language opens with the settings popover too.
const SHOW_SETTINGS_KEY = "mollulog:show-language-setting";

type SiteLanguageChoiceDependencies = {
  submit?: (preference: PreferenceSubmission) => Promise<unknown>;
  openAddress?: (href: string) => void;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function opensElsewhere(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

// Storage can be unavailable; the next page then opens without the popover.
function readShownSetting(): string | null {
  try {
    return window.sessionStorage.getItem(SHOW_SETTINGS_KEY);
  } catch {
    return null;
  }
}

function writeShownSetting(language: SiteLanguage | null) {
  try {
    if (language) window.sessionStorage.setItem(SHOW_SETTINGS_KEY, language);
    else window.sessionStorage.removeItem(SHOW_SETTINGS_KEY);
  } catch {
    // See above.
  }
}

function openInThisTab(href: string) {
  window.location.assign(href);
}

// Whether the visitor has settled the site language, by choosing one or by closing the English hint. Either ends the
// hint for good. The browser's language is known only on the client, so the hint is never part of the server's HTML.
export function useSiteLanguageChoice(
  storedChoice: boolean,
  showSettings: () => void,
  { submit = submitPreference, openAddress = openInThisTab }: SiteLanguageChoiceDependencies = {},
) {
  const language = useSiteLanguage();
  const [settled, setSettled] = useState(storedChoice);
  const [prefersOtherLanguage, setPrefersOtherLanguage] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<SiteLanguage | null>(null);

  useEffect(() => {
    const firstLanguage = navigator.languages?.[0] ?? navigator.language;
    setPrefersOtherLanguage(Boolean(firstLanguage) && !isKoreanLanguageTag(firstLanguage));
  }, []);

  // The visitor came here with the hint: the popover shows where to change the language back.
  useEffect(() => {
    const shownLanguage = readShownSetting();
    if (!shownLanguage) return;
    if (shownLanguage === language) showSettings();
    // Later than this effect, because StrictMode runs it twice.
    const timer = setTimeout(() => writeShownSetting(null), 0);
    return () => clearTimeout(timer);
  }, [language, showSettings]);

  // Going back can bring this page back as it was left, with the other language still marked.
  useEffect(() => {
    const clear = () => setSwitchingTo(null);
    window.addEventListener("pageshow", clear);
    return () => window.removeEventListener("pageshow", clear);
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
      if (opensElsewhere(event)) return;
      event.preventDefault();
      void Promise.race([saved, wait(MAX_SAVE_WAIT_MS)]).then(() => openAddress(href));
    },
    [language, openAddress, settle, settled],
  );

  // The hint is gone after the switch, so it first opens the settings popover and changes the language there.
  const handleHintSwitch = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const { href } = event.currentTarget;
      const chosen = parseSiteAddress(new URL(href).pathname).language;
      const saved = settle(chosen);
      if (opensElsewhere(event)) return;
      event.preventDefault();
      showSettings();
      const shown = wait(SHOW_STEP_MS).then(() => {
        setSwitchingTo(chosen);
        return wait(SHOW_STEP_MS);
      });
      void Promise.all([Promise.race([saved, wait(MAX_SAVE_WAIT_MS)]), shown]).then(() => {
        writeShownSetting(chosen);
        openAddress(href);
      });
    },
    [openAddress, settle, showSettings],
  );

  return {
    showHint: isEnglishSiteOpen() && language === "ko" && prefersOtherLanguage && !settled,
    closeHint,
    handleLanguageLinkClick,
    handleHintSwitch,
    switchingTo,
  };
}
