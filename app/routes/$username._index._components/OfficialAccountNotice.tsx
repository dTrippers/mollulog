import { CheckBadgeIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as profileMessages } from "~/messages/profile/profile";

// "몰루로그 공식 계정이에요" sits at the top of the profile screen, once.
export function OfficialAccountNotice() {
  const language = useSiteLanguage();
  const t = profileMessages[language];
  return (
    <StatusNotice tone="neutral" boxed Icon={CheckBadgeIcon}>
      <p className="font-semibold text-v2-fg">{t.officialAccount}</p>
      <p className="text-v2-fg-secondary">
        {t.contactBefore}
        {language === "ja" ? null : " "}
        <Link to="/contact" className="font-medium text-v2-link underline underline-offset-2 hover:decoration-2 v2-interaction-transition">
          {t.contactLink}
        </Link>
        {t.contactAfter}
      </p>
    </StatusNotice>
  );
}
