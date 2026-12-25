import { CubeTransparentIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/event-shop/event-shop-empty-state";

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
