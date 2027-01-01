import { ArrowPathIcon, CheckCircleIcon, ClockIcon } from "@heroicons/react/16/solid";
import type { ElementType } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages as contactMessages } from "~/messages/contact/contact";
import type { FeedbackTicketStatus } from "~/models/feedback";

const statusPresentation = {
  waiting: { Icon: ClockIcon, className: "text-v2-fg-secondary" },
  in_progress: { Icon: ArrowPathIcon, className: "text-v2-fg-secondary" },
  resolved: { Icon: CheckCircleIcon, className: "text-v2-success" },
} as const satisfies Record<FeedbackTicketStatus, { Icon: ElementType; className: string }>;

export function ContactStatus({ status }: { status: FeedbackTicketStatus }) {
  const { Icon, className } = statusPresentation[status];
  const label = contactMessages[useSiteLanguage()].status[status];

  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${className}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
