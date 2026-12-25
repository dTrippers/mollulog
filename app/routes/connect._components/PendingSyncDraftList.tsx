import { ArchiveBoxIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { v2ButtonClassName } from "~/components/v2/primitives/Button";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { defineMessages } from "~/lib/messages";
import type { SyncDraftSummary } from "~/models/sync-draft";
import { ConnectStateMessage } from "./ConnectStateMessage";
import { formatDraftTimestamp, syncDraftCountLabel, syncDraftToolName, syncDraftTypeLabel } from "./sync-draft-labels";

const messages = defineMessages({
  ko: { empty: "대기 중인 데이터가 없어요", review: "검토하기", reviewItem: (title: string) => `${title} 검토하기` },
  en: { empty: "No data waiting for review", review: "Review", reviewItem: (title: string) => `Review ${title}` },
});

export type PendingSyncDraft = SyncDraftSummary & { entryCount: number };

export default function PendingSyncDraftList({ drafts }: { drafts: PendingSyncDraft[] }) {
  const language = useSiteLanguage();
  const text = messages[language];
  const timeZone = useDisplayTimeZone();

  if (drafts.length === 0) {
    return (
      <div className="rounded-lg bg-v2-surface">
        <ConnectStateMessage Icon={ArchiveBoxIcon} title={text.empty} />
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-v2-list-gap">
      {drafts.map((draft) => {
        const title = draft.toolName
          ? syncDraftToolName(draft.toolName, language)
          : syncDraftTypeLabel(draft.type, language);
        return (
          <li
            key={draft.uid}
            className="flex items-center justify-between gap-3 rounded-lg bg-v2-surface px-v2-row-x py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-v2-fg">
                <ForeignText>{title}</ForeignText>
              </p>
              <p className="mt-0.5 text-xs text-v2-fg-tertiary tabular-nums">
                {[
                  formatDraftTimestamp(draft.createdAt, language === "en" ? timeZone : undefined),
                  syncDraftTypeLabel(draft.type, language),
                  syncDraftCountLabel(draft.type, draft.entryCount, language),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Link
              to={`/connect/import/${draft.uid}`}
              aria-label={text.reviewItem(title)}
              className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "shrink-0" })}
            >
              {text.review}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
