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
// Set when the visitor chooses English, to where they chose it, so the English page opens with its notice. It is in the
// local storage because that page can be a new tab.
const CHOSEN_ENGLISH_KEY = "mollulog:chosen-english";

type EnglishChoicePlace = "settings" | "hint";

type SiteLanguageChoiceDependencies = {
  submit?: (preference: PreferenceSubmission) => Promise<unknown>;
  openAddress?: (href: string) => void;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function opensElsewhere(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

// Storage can be unavailable; the English page then opens without its notice.
function readChosenEnglish(): EnglishChoicePlace | null {
  try {
    const place = window.localStorage.getItem(CHOSEN_ENGLISH_KEY);
    return place === "settings" || place === "hint" ? place : null;
  } catch {
    return null;
  }
}

function writeChosenEnglish(place: EnglishChoicePlace | null) {
  try {
    if (place) window.localStorage.setItem(CHOSEN_ENGLISH_KEY, place);
    else window.localStorage.removeItem(CHOSEN_ENGLISH_KEY);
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
  const [englishNotice, setEnglishNotice] = useState<EnglishChoicePlace | null>(null);

  useEffect(() => {
    const firstLanguage = navigator.languages?.[0] ?? navigator.language;
    setPrefersOtherLanguage(Boolean(firstLanguage) && !isKoreanLanguageTag(firstLanguage));
  }, []);

  useEffect(() => {
    const place = readChosenEnglish();
    if (!place) return;
    if (language === "en") setEnglishNotice(place);
    // Later than this effect, because StrictMode runs it twice.
    const timer = setTimeout(() => writeChosenEnglish(null), 0);
    return () => clearTimeout(timer);
  }, [language]);

  // The hint is gone after the switch, so the settings popover then shows where to change the language back.
  const closeEnglishNotice = useCallback(() => {
    setEnglishNotice(null);
    if (englishNotice === "hint") showSettings();
  }, [englishNotice, showSettings]);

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
      if (chosen === "en" && language !== "en") writeChosenEnglish("settings");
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
      writeChosenEnglish("hint");
      if (opensElsewhere(event)) return;
      event.preventDefault();
      showSettings();
      const shown = wait(SHOW_STEP_MS).then(() => {
        setSwitchingTo(chosen);
        return wait(SHOW_STEP_MS);
      });
      void Promise.all([Promise.race([saved, wait(MAX_SAVE_WAIT_MS)]), shown]).then(() => openAddress(href));
    },
    [openAddress, settle, showSettings],
  );

  return {
    showHint: isEnglishSiteOpen() && language === "ko" && prefersOtherLanguage && !settled,
    closeHint,
    handleLanguageLinkClick,
    handleHintSwitch,
    switchingTo,
    showEnglishNotice: englishNotice !== null,
    closeEnglishNotice,
  };
}
