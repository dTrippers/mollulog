import { type MetaFunction, Outlet, useLocation } from "react-router";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";

const messages = defineMessages({
  ko: { title: "Passkey 관리", profile: "프로필 관리" },
  en: { title: "Manage Passkeys", profile: "Edit Profile" },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

export default function EditPasskey() {
  const location = useLocation();
  const text = messages[useSiteLanguage()];
  const parentPath = location.pathname.split("/").slice(0, -1).join("/");
  return (
    <V2Page width="reading">
      <PageHeader
        title={text.title}
        back={{ title: parentPath === "/edit" ? text.profile : text.title, to: parentPath }}
      />
      <PageMain>
        <Outlet />
      </PageMain>
    </V2Page>
  );
}
