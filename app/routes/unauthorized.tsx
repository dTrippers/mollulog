import type { MetaFunction } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { messages as unauthorizedMessages } from "~/messages/account/unauthorized";
import { UnauthorizedState } from "./unauthorized._components/UnauthorizedState";
import { isTranslatedLanguage } from "~/lib/site-language";

// The Korean page has no title of its own.
export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return isTranslatedLanguage(language) ? [{ title: `${unauthorizedMessages[language].title} | ${SITE_NAMES[language]}` }] : [];
};

export default function Unauthorized() {
  return (
    <V2Page width="reading">
      <PageHeader title={unauthorizedMessages[useSiteLanguage()].title} titleHidden />
      <PageMain>
        <UnauthorizedState />
      </PageMain>
    </V2Page>
  );
}
