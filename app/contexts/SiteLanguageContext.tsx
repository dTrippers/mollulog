import { createContext, useContext } from "react";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";

const SiteLanguageContext = createContext<SiteLanguage>(DEFAULT_SITE_LANGUAGE);

export const SiteLanguageProvider = SiteLanguageContext.Provider;

/**
 * The language to write text in, which is the language of the address the visitor is on. The content of a page that does
 * not exist in that language is written in Korean, so it reads "ko" there. Loaders, `meta` and pure functions take the
 * language as an argument instead.
 */
export function useSiteLanguage(): SiteLanguage {
  return useContext(SiteLanguageContext);
}

/** A page shown under another language's address although it only exists in Korean. */
export type UntranslatedPage = {
  /** The language of the address, the navigation and the notice. */
  addressLanguage: TranslatedLanguage;
  sitePath: string;
};

const UntranslatedPageContext = createContext<UntranslatedPage | null>(null);

export const UntranslatedPageProvider = UntranslatedPageContext.Provider;

/** The page being shown when it does not exist in the language of its address, and null on every other page. */
export function useUntranslatedPage(): UntranslatedPage | null {
  return useContext(UntranslatedPageContext);
}

/** The language of the address, for a link the router does not build. For text, use `useSiteLanguage`. */
export function useAddressLanguage(): SiteLanguage {
  const siteLanguage = useSiteLanguage();
  return useUntranslatedPage()?.addressLanguage ?? siteLanguage;
}
