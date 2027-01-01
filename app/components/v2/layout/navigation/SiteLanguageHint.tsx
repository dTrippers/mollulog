import { XMarkIcon } from "@heroicons/react/16/solid";
import { LanguageIcon } from "@heroicons/react/24/outline";
import type { MouseEvent } from "react";
import { useLocation } from "react-router";
import { localizedPath, type TranslatedLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../styles";

type SiteLanguageHintProps = {
  language: TranslatedLanguage;
  onSwitch: (event: MouseEvent<HTMLAnchorElement>) => void;
  onClose: () => void;
  className?: string;
};

const TEXTS: Record<TranslatedLanguage, { label: string; offer: string; switch: string; close: string }> = {
  en: { label: "Site language", offer: "View this site in English", switch: "Switch", close: "Close" },
  ja: { label: "サイトの言語", offer: "このサイトを日本語で見る", switch: "切り替え", close: "閉じる" },
};

// Offers the address in the visitor's language on a Korean page. Its text is in that language on purpose: it is for a
// visitor who may not read the page. It floats, so it moves nothing, and `v2-site-language-hint` hides it while a popover, a dialog or a screen's own
// bottom bar needs the space.
export function SiteLanguageHint({ language, onSwitch, onClose, className }: SiteLanguageHintProps) {
  const { pathname, search } = useLocation();
  const t = TEXTS[language];
  return (
    <section
      lang={language}
      aria-label={t.label}
      className={cn(
        "v2-site-language-hint v2-floating-inverse absolute flex w-max items-center gap-1.5 rounded-lg p-2 text-xs whitespace-nowrap shadow-lg backdrop-blur-md",
        className,
      )}
    >
      <LanguageIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
      <p>{t.offer}</p>
      <a
        href={localizedPath(`${pathname}${search}`, language)}
        hrefLang={language}
        className={cn(
          "ml-0.5 inline-flex h-6 items-center rounded-md bg-v2-inset px-2 font-medium hover:bg-v2-filled-hover v2-interaction-transition",
          v2FocusRing,
        )}
        onClick={onSwitch}
      >
        {t.switch}
      </a>
      <button
        type="button"
        aria-label={t.close}
        className={cn(
          "inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-v2-fg-tertiary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
          v2FocusRing,
        )}
        onClick={onClose}
      >
        <XMarkIcon className="size-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}
