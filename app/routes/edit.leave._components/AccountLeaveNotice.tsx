import { UserMinusIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

// Leaving deactivates the account and keeps what the user wrote, so the text promises no more than losing access.
const messages = defineMessages({
  ko: {
    heading: "회원 탈퇴를 진행할까요?",
    description: "탈퇴하면 모든 데이터에 접근할 수 없고 복구할 수 없어요. 정말 진행할까요?",
  },
  en: {
    heading: "Delete your account?",
    description:
      "Once you delete your account, you can't access any of your data, and it can't be recovered. Do you want to continue?",
  },
});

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
