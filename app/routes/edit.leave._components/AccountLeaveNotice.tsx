import { UserMinusIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/account/account-leave-notice";

export default function AccountLeaveNotice() {
  const text = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col items-center px-4 pt-3 text-center sm:pt-5">
      <div className="flex size-16 items-center justify-center rounded-full bg-v2-danger-subtle text-v2-danger">
        <UserMinusIcon className="size-8" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-xl font-bold text-v2-fg">{text.heading}</h2>
      <p className="mt-2 text-sm text-v2-fg-secondary">{text.description}</p>
    </div>
  );
}
