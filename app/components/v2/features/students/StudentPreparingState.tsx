import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { StatusNotice } from "../../primitives/StatusNotice";

const messages = defineMessages({
  ko: { preparing: "학생 기본 정보를 준비하고 있어요" },
  en: { preparing: "Basic student info isn't ready yet." },
});

export function StudentPreparingState({ compact = false }: { compact?: boolean }) {
  const t = messages[useSiteLanguage()];
  const notice = (
    <StatusNotice tone="neutral" className="[&>svg]:hidden">
      <span className="relative block pl-6 leading-[1.43]"><InformationCircleIcon className="absolute top-0.5 left-0 size-4 text-v2-fg-secondary" aria-hidden="true" />{t.preparing}</span>
    </StatusNotice>
  );
  return compact ? notice : <div className="rounded-lg bg-v2-surface p-v2-block-p">{notice}</div>;
}
