import { ProgressBar } from "~/components/v2/primitives/ProgressBar";
import { type ChatQuota, chatQuotaState } from "~/domain/chat-quota";
import { cn } from "~/lib/utils";

const LABEL = "이번 주 남은 질문";

const states = {
  normal: { tone: "default", track: "default", className: "text-v2-fg-secondary" },
  low: { tone: "warning", track: "default", className: "text-v2-warning" },
  exhausted: { tone: "danger", track: "danger", className: "text-v2-danger" },
} as const;

// One line under the composer: a bar of the remaining share of the week's questions and the numbers. An account without
// a weekly limit has no line.
export function ChatQuotaLine({ quota }: { quota: ChatQuota }) {
  if (quota.limit === null) return null;
  const { kind, remaining } = chatQuotaState(quota.limit, quota.used);
  const { tone, track, className } = states[kind];
  return (
    <div className="flex items-center justify-center gap-2 pt-2 text-xs leading-4 text-v2-fg-tertiary">
      <span className="whitespace-nowrap">{LABEL}</span>
      <ProgressBar
        value={remaining}
        max={quota.limit}
        label={`${LABEL}, ${remaining} / ${quota.limit}`}
        tone={tone}
        track={track}
        className="w-24"
      />
      <span className={cn("whitespace-nowrap font-semibold tabular-nums", className)} aria-hidden="true">
        {remaining} / {quota.limit}
      </span>
    </div>
  );
}
