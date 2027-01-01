import { BellIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as contactMessages } from "~/messages/contact/contact";

// Same visual form as the v2 secondary Button used for the scanner feedback action, rendered as a router link.
export function ContactNotificationLink() {
  const text = contactMessages[useSiteLanguage()];
  return (
    <Link
      to="/notifications"
      {...getV2LinkTransitionProps("forward")}
      className={v2ButtonClassName({ variant: "secondary", className: "text-xs focus-visible:-outline-offset-2" })}
    >
      <BellIcon className="size-4" aria-hidden="true" />
      {text.replyNotifications}
    </Link>
  );
}
