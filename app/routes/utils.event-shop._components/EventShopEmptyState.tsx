import { CubeTransparentIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    title: "이용 가능한 이벤트 상점이 없어요",
    description: "진행 중이거나 예정된 이벤트 상점이 생기면 여기에서 바로 이동할 수 있어요.",
  },
  en: {
    title: "No event shop is available",
    description: "When an event shop is open or coming up, you can go straight to it from here.",
  },
});

export function EventShopEmptyState() {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-24 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-v2-inset">
        <CubeTransparentIcon className="size-5 text-v2-fg-secondary" aria-hidden="true" />
      </span>
      <div>
        <p className="text-base font-semibold text-v2-fg">{t.title}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-v2-fg-tertiary">{t.description}</p>
      </div>
    </div>
  );
}
