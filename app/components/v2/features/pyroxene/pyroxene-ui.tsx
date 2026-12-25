import { CheckIcon, ExclamationCircleIcon, ExclamationTriangleIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { PyroxeneEventStatus } from "~/domain/pyroxene-planner-view";
import { PYROXENE_RESOURCE_UIDS } from "~/domain/pyroxene-sources";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { resourceImageUrl } from "~/models/assets";
import { useV2Page } from "../../layout/V2Page";
import { Dialog } from "../../primitives/Dialog";
import { Sheet } from "../../primitives/Sheet";

export const KST = "Asia/Seoul";

export type PyroxeneResourceKey = keyof typeof PYROXENE_RESOURCE_UIDS;

export const PYROXENE_RESOURCE_LABELS: Record<PyroxeneResourceKey, string> = {
  pyroxene: "청휘석",
  tenTimeTicket: "10회 모집 티켓",
  oneTimeTicket: "1회 모집 티켓",
};

const resourceLabels = defineMessages({
  ko: PYROXENE_RESOURCE_LABELS,
  en: { pyroxene: "Pyroxenes", tenTimeTicket: "10-Recruitment Ticket", oneTimeTicket: "1-Recruitment Ticket" },
});

export function usePyroxeneResourceLabels() {
  return resourceLabels[useSiteLanguage()];
}

export const RECRUITMENT_STACK_LABELS = { regular: "모집 스택", limited: "특별 스택" } as const;

const recruitmentStackLabels = defineMessages({
  ko: RECRUITMENT_STACK_LABELS,
  en: { regular: "Recruitment Charge", limited: "Unique Recruitment Charge" },
});

export function useRecruitmentStackLabels() {
  return recruitmentStackLabels[useSiteLanguage()];
}

// Korean and English group digits alike, so one locale serves both and the server writes what the browser writes.
function groupDigits(value: number): string {
  return value.toLocaleString(NUMBER_LOCALES.en);
}

export function formatAmount(value: number): string {
  return value < 0 ? `−${groupDigits(Math.abs(value))}` : groupDigits(value);
}

export function formatSigned(value: number): string {
  if (value === 0) return "0";
  return value > 0 ? `+${groupDigits(value)}` : `−${groupDigits(Math.abs(value))}`;
}

export function ResourceIcon({ resource, className }: { resource: PyroxeneResourceKey; className?: string }) {
  const labels = usePyroxeneResourceLabels();
  return (
    <img
      src={resourceImageUrl(resource === "pyroxene" ? "currency" : "item", PYROXENE_RESOURCE_UIDS[resource])}
      alt={labels[resource]}
      className={cn("-my-1 inline-block size-6 shrink-0 object-contain", className)}
      loading="lazy"
    />
  );
}

const statusContent: Record<PyroxeneEventStatus, { className: string; Icon: typeof CheckIcon }> = {
  enough: { className: "bg-v2-success-subtle text-v2-success", Icon: CheckIcon },
  caution: { className: "bg-v2-warning-subtle text-v2-warning", Icon: ExclamationTriangleIcon },
  short: { className: "bg-v2-danger-subtle text-v2-danger", Icon: ExclamationCircleIcon },
};

const statusLabels = defineMessages({
  ko: { enough: "충분", caution: "주의", short: "부족" },
  en: { enough: "Enough", caution: "Tight", short: "Short" },
});

export function StatusPill({ status }: { status: PyroxeneEventStatus }) {
  const label = statusLabels[useSiteLanguage()][status];
  const { className, Icon } = statusContent[status];
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

/**
 * Shared columns for the schedule: date, content, change, balance, actions. Narrow containers keep the numbers in fixed
 * widths so they line up across separate rows, and a long title wraps inside its own column. The action column always
 * keeps an IconButton's width, so a row with a delete button lines up with one without. Wide containers match the
 * event cards.
 */
export const SCHEDULE_GRID_CLASS_NAME =
  "grid grid-cols-[3rem_minmax(0,1fr)_4.25rem_3.5rem_2rem] gap-x-1.5 @2xl:grid-cols-[3.25rem_minmax(0,1fr)_6rem_7rem_4.5rem] @2xl:gap-x-3";

export function balanceClassName(value: number): string {
  return value < 0 ? "text-v2-danger" : "text-v2-fg";
}

/** A dialog on side-by-side layouts and a bottom sheet on stacked ones, with a scrolling body and a footer. */
export function PlannerDialog({
  open,
  title,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { stacked } = useV2Page();
  if (stacked) {
    return (
      <Sheet open={open} title={title} onClose={onClose} footer={footer}>
        <div className="flex flex-col gap-4">{children}</div>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onClose={onClose} title={title} size="sm">
      <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">{children}</div>
      {footer ? <div className="flex justify-end gap-2">{footer}</div> : null}
    </Dialog>
  );
}

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-xs font-medium text-v2-fg-secondary">
      {children}
    </label>
  );
}

export const v2TextInputClassName =
  "min-h-v2-input-min w-full rounded-md border border-v2-control-border bg-v2-surface px-3 py-1 text-sm text-v2-fg tabular-nums focus:border-v2-control-border-strong";
