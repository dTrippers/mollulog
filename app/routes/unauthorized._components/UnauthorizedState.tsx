import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { Button } from "~/components/v2/primitives/Button";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as unauthorizedMessages } from "~/messages/account/unauthorized";

export function UnauthorizedState() {
  const { showSignIn } = useSignIn();
  const t = unauthorizedMessages[useSiteLanguage()];
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-24 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-v2-inset">
        <ExclamationCircleIcon className="size-5 text-v2-fg-secondary" aria-hidden="true" />
      </span>
      <p className="text-base font-semibold text-v2-fg">{t.title}</p>
      <Button variant="primary" onClick={showSignIn}>
        {t.signIn}
      </Button>
    </div>
  );
}
