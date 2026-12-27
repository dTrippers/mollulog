import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { useAddressLanguage } from "~/contexts/SiteLanguageContext";
import type { TranslatedLanguage } from "~/lib/site-language";

type TranslationScopeDialogProps = {
  open: boolean;
  onClose: () => void;
};

const TEXTS: Record<TranslatedLanguage, { title: string; description: string; close: string }> = {
  en: {
    title: "Some features aren't translated yet",
    description: "Some pages are still in Korean, and names without an English version are shown in Japanese.",
    close: "Got it",
  },
  ja: {
    title: "一部の機能はまだ翻訳されていません",
    description: "一部のページは韓国語で表示されます。イベントなどの日程は、グローバル版のものです。",
    close: "OK",
  },
};

// Shown once each time the visitor chooses a translated language, on the first page in it. Every screen exists in
// Korean, so Korean does not need it.
export function TranslationScopeDialog({ open, onClose }: TranslationScopeDialogProps) {
  const language = useAddressLanguage();
  if (language === "ko") return null;
  const t = TEXTS[language];
  return (
    <Dialog open={open} onClose={onClose} title={t.title} size="sm">
      <p className="text-sm text-v2-fg-secondary">{t.description}</p>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onClose}>
          {t.close}
        </Button>
      </div>
    </Dialog>
  );
}
