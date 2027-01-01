import { AronaGradientMark } from "~/components/v2/features/ai/AronaMark";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/student-detail/student-ai-summary-card";
import type { PublicKnowledgeEntry } from "~/models/knowledge-entry";
import { KnowledgeAnnotatedText } from "./StudentKnowledgeAnnotations";

export default function StudentAiSummaryCard({ summary, entries }: { summary: string; entries: PublicKnowledgeEntry[] }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <section className="mt-6 rounded-lg bg-v2-surface p-3 md:p-v2-block-p" aria-labelledby="student-ai-summary-title">
      <h2 id="student-ai-summary-title" className="flex items-center gap-1.5 text-sm leading-[1.43] font-semibold">
        <AronaGradientMark className="size-4" />
        <span className="bg-v2-ai-gradient bg-clip-text text-transparent">{t.title}</span>
      </h2>
      {/* The summary is written in Korean on both sites. */}
      <p lang={language === "ko" ? undefined : "ko"} className="mt-2 whitespace-pre-line text-sm leading-[1.43] text-v2-fg-secondary">
        <KnowledgeAnnotatedText text={summary} entries={entries} />
      </p>
      <p className="mt-2 text-xs leading-[1.43] text-v2-fg-tertiary">{t.disclaimer}</p>
    </section>
  );
}
