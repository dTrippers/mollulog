import { type MouseEvent, useCallback, useEffect, useState } from "react";
import type { PreferenceSubmission } from "~/auth/preference.server";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { submitPreference } from "~/lib/preference-submission.client";
import { isTranslatedLanguage, parseSiteAddress, type SiteLanguage, siteLanguageOfTag, type TranslatedLanguage } from "~/lib/site-language";

// A slow or failed save must not hold the visitor on the page they want to leave.
const MAX_SAVE_WAIT_MS = 1000;
// How long the settings popover stands open before its language changes, and again before the page does.
const SHOW_STEP_MS = 500;
// Set when the visitor chooses a translated language, to where they chose it, so the page in that language opens with its
// notice. It is in the local storage because that page can be a new tab.
const CHOSEN_TRANSLATION_KEY = "mollulog:chosen-translation";

type ChoicePlace = "settings" | "hint";

type SiteLanguageChoiceDependencies = {
  submit?: (preference: PreferenceSubmission) => Promise<unknown>;
  openAddress?: (href: string) => void;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function opensElsewhere(event: MouseEvent<HTMLAnchorElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

// Storage can be unavailable; the translated page then opens without its notice.
function readChosenPlace(): ChoicePlace | null {
  try {
    const place = window.localStorage.getItem(CHOSEN_TRANSLATION_KEY);
    return place === "settings" || place === "hint" ? place : null;
  } catch {
    return null;
  }
}

function writeChosenPlace(place: ChoicePlace | null) {
  try {
    if (place) window.localStorage.setItem(CHOSEN_TRANSLATION_KEY, place);
    else window.localStorage.removeItem(CHOSEN_TRANSLATION_KEY);
  } catch {
    // See above.
  }
}

function openInThisTab(href: string) {
  window.location.assign(href);
}

// Whether the visitor has settled the site language, by choosing one or by closing the language hint. Either ends the
// hint for good. The browser's language is known only on the client, so the hint is never part of the server's HTML.
export function useSiteLanguageChoice(
  storedChoice: boolean,
  showSettings: () => void,
  { submit = submitPreference, openAddress = openInThisTab }: SiteLanguageChoiceDependencies = {},
) {
  const language = useSiteLanguage();
  const [settled, setSettled] = useState(storedChoice);
  const [browserLanguage, setBrowserLanguage] = useState<SiteLanguage | null>(null);
  const [switchingTo, setSwitchingTo] = useState<SiteLanguage | null>(null);
  const [scopeNotice, setScopeNotice] = useState<ChoicePlace | null>(null);

  useEffect(() => {
    const firstLanguage = navigator.languages?.[0] ?? navigator.language;
    setBrowserLanguage(firstLanguage ? siteLanguageOfTag(firstLanguage) : null);
  }, []);

  useEffect(() => {
    const place = readChosenPlace();
    if (!place) return;
    if (isTranslatedLanguage(language)) setScopeNotice(place);
    // Later than this effect, because StrictMode runs it twice.
    const timer = setTimeout(() => writeChosenPlace(null), 0);
    return () => clearTimeout(timer);
  }, [language]);

  // The hint is gone after the switch, so the settings popover then shows where to change the language back.
  const closeScopeNotice = useCallback(() => {
    setScopeNotice(null);
    if (scopeNotice === "hint") showSettings();
  }, [scopeNotice, showSettings]);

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
      if (isTranslatedLanguage(chosen) && chosen !== language) writeChosenPlace("settings");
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
      writeChosenPlace("hint");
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

  // A visitor on a Korean page is offered the language of their browser.
  const hintLanguage: TranslatedLanguage | null =
    language === "ko" && !settled && browserLanguage && isTranslatedLanguage(browserLanguage) ? browserLanguage : null;

  return {
    hintLanguage,
    closeHint,
    handleLanguageLinkClick,
    handleHintSwitch,
    switchingTo,
    showScopeNotice: scopeNotice !== null,
    closeScopeNotice,
  };
}
