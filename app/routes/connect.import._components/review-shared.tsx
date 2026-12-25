import { CheckIcon, ExclamationTriangleIcon, MinusIcon } from "@heroicons/react/16/solid";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { useId } from "react";
import { Form, useNavigation } from "react-router";
import { PageActionBar } from "~/components/v2/layout/PageActionBar";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useV2Page } from "~/components/v2/layout/V2Page";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { TierFace } from "../connect._components/TierFace";
import type { SyncDraftDisplayMetadata, SyncDraftReviewActionData } from "./review-types";

export type { SyncDraftDisplayMetadata, SyncDraftReviewActionData };
export { TierFace };

/** The cell and row states of a review table, shared by the student and the item/tier reviews. */
export const reviewChangedClassName = "ring-1 ring-inset ring-v2-accent";

const messages = defineMessages({
  ko: {
    needsReviewOf: (reasons: string) => `확인 필요: ${reasons}`,
    currentHint: "입력칸 아래 숫자는 지금 값",
    changed: "바뀌는 값",
    toCheck: "확인할 값",
    needsReview: "확인 필요",
    invalidInputs: (count: number) => `확인할 입력값이 ${count.toLocaleString(NUMBER_LOCALES.ko)}개 있어요.`,
    retry: "다시 시도",
    applyFailed: "프로필에 반영하지 못했어요.",
    discardFailed: "데이터를 삭제하지 못했어요. 잠시 후 다시 시도해주세요.",
    discarding: "삭제 중…",
    discard: "삭제",
    applying: "반영 중…",
    apply: "프로필에 반영",
  },
  en: {
    needsReviewOf: (reasons: string) => `Needs review: ${reasons}`,
    currentHint: "Numbers under the fields are current values",
    changed: "Changing value",
    toCheck: "Value to check",
    needsReview: "Needs review",
    invalidInputs: (count: number) =>
      `Check ${count.toLocaleString(NUMBER_LOCALES.en)} ${count === 1 ? "value you entered" : "values you entered"}.`,
    retry: "Try again",
    applyFailed: "Couldn't apply the data to your profile.",
    discardFailed: "Couldn't discard the data. Please try again in a moment.",
    discarding: "Discarding…",
    discard: "Discard",
    applying: "Applying…",
    apply: "Apply to profile",
  },
});

/** A checkbox that can show a partial selection. The name comes from `label`, so a table needs no visible text. */
export function SelectionCheckbox({
  checked,
  mixed = false,
  disabled = false,
  label,
  onCheckedChange,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label: string;
  onCheckedChange: (checked: boolean) => void;
}) {
  const active = checked || mixed;
  return (
    <span className="relative inline-flex size-4 shrink-0">
      <input
        type="checkbox"
        aria-label={label}
        aria-checked={mixed ? "mixed" : checked}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
        className={cn(
          "peer size-4 cursor-pointer appearance-none rounded border bg-transparent disabled:cursor-not-allowed disabled:opacity-50",
          active ? "border-v2-accent bg-v2-accent" : "border-v2-fg-tertiary",
          v2FocusRing,
        )}
      />
      {mixed ? (
        <MinusIcon
          className="pointer-events-none absolute inset-0 m-auto size-3.5 text-v2-on-media"
          aria-hidden="true"
        />
      ) : (
        <CheckIcon
          className={cn(
            "pointer-events-none absolute inset-0 m-auto size-3.5 text-v2-on-media",
            checked ? "opacity-100" : "opacity-0",
          )}
          aria-hidden="true"
        />
      )}
    </span>
  );
}

/** The mark beside a student or item name for a value to check. Its reasons are the accessible description. */
export function ReviewWarningMark({ reasons }: { reasons: string[] }) {
  const t = messages[useSiteLanguage()];
  if (reasons.length === 0) return null;
  const description = reasons.join(" ");
  return (
    <button
      type="button"
      aria-label={t.needsReviewOf(description)}
      title={description}
      className={cn("inline-flex shrink-0 cursor-help rounded-sm text-v2-warning", v2FocusRing)}
    >
      <ExclamationTriangleIcon className="size-3.5" aria-hidden="true" />
    </button>
  );
}

/** The reading guide above a review table. */
// `showCurrentHint` is for reviews that print the current value under each input; others show it in its own column.
export function ReviewLegend({ showCurrentHint = true }: { showCurrentHint?: boolean }) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-v2-fg-tertiary">
      {showCurrentHint ? <span>{t.currentHint}</span> : null}
      <span className="inline-flex items-center gap-1">
        <span className={cn("inline-block h-3.5 w-4 rounded-sm", reviewChangedClassName)} aria-hidden="true" />
        {t.changed}
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3.5 w-4 rounded-sm bg-v2-warning-subtle" aria-hidden="true" />
        {t.toCheck}
      </span>
      <span className="inline-flex items-center gap-1">
        <ExclamationTriangleIcon className="size-3.5 text-v2-warning" aria-hidden="true" />
        {t.needsReview}
      </span>
    </div>
  );
}

/**
 * The bottom bar of a pending review: the selection summary and what happens to the unselected values, the failure of
 * the last attempt, and the delete and apply actions. The forms are the review's own, joined by id.
 */
export function DraftApplyBar({
  applyFormId,
  summary,
  discardNote,
  canApply,
  actionData,
  invalidInputCount,
}: {
  applyFormId: string;
  summary: ReactNode;
  discardNote: string;
  canApply: boolean;
  actionData?: SyncDraftReviewActionData;
  invalidInputCount: number;
}) {
  const navigation = useNavigation();
  const { stacked } = useV2Page();
  const t = messages[useSiteLanguage()];
  const discardFormId = useId();
  const submittingIntent = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  const isApplying = submittingIntent === "apply";
  const isDiscarding = submittingIntent === "discard";
  const busy = navigation.state === "submitting";
  const applyFailed = actionData?.code === "apply_failed";
  const conflictMessage =
    actionData?.code === "conflict" || actionData?.code === "invalid_selection" ? actionData.error : null;

  return (
    <>
      <Form method="post" id={discardFormId} className="hidden" />
      <div className="flex flex-col gap-v2-block-gap">
        {invalidInputCount > 0 ? (
          <div role="alert">
            <StatusNotice tone="danger" boxed>
              {t.invalidInputs(invalidInputCount)}
            </StatusNotice>
          </div>
        ) : null}
        {applyFailed ? (
          <div role="alert">
            <StatusNotice
              tone="danger"
              boxed
              action={
                <Button type="submit" name="intent" value="apply" form={applyFormId} size="sm" disabled={busy}>
                  {t.retry}
                </Button>
              }
            >
              {t.applyFailed}
            </StatusNotice>
          </div>
        ) : null}
        {actionData?.code === "discard_failed" ? (
          <div role="alert">
            <StatusNotice tone="danger" boxed>
              {t.discardFailed}
            </StatusNotice>
          </div>
        ) : null}
        {conflictMessage ? (
          <div role="alert">
            <StatusNotice tone="danger" boxed>
              {conflictMessage}
            </StatusNotice>
          </div>
        ) : null}
        <PageActionBar placement={stacked ? "fixed" : "sticky"} expandActions summary={summary} note={discardNote}>
          <Button
            type="submit"
            name="intent"
            value="discard"
            form={discardFormId}
            variant="danger-subtle"
            disabled={busy}
          >
            {isDiscarding ? t.discarding : t.discard}
          </Button>
          <Button
            type="submit"
            name="intent"
            value="apply"
            form={applyFormId}
            variant="primary"
            disabled={busy || !canApply}
          >
            {isApplying ? <ArrowPathIcon className="size-4 animate-spin" aria-hidden="true" /> : null}
            {isApplying ? t.applying : t.apply}
          </Button>
        </PageActionBar>
        {/* The stacked bar is fixed above the navigation, so the screen keeps room for it at the end. */}
        {stacked ? <div aria-hidden="true" className="h-[calc(var(--mobile-nav-height)+6.25rem)]" /> : null}
      </div>
    </>
  );
}
