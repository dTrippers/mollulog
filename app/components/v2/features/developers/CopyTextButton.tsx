import { CheckCircleIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { Button } from "../../primitives/Button";
import { IconButton } from "../../primitives/IconButton";

export type CopyStatus = "idle" | "copied" | "failed";

// Korean names what is copied before the action, and English after it.
const messages = defineMessages({
  ko: {
    copy: "복사하기",
    copiedText: "복사됨",
    copiedStatus: "복사됐어요",
    failed: "복사하지 못했어요. 텍스트를 직접 선택해 복사해주세요.",
    named: (context: string, label: string) => `${context} ${label}`,
    namedCopied: (context: string) => `${context} 복사됐어요`,
  },
  en: {
    copy: "Copy",
    copiedText: "Copied",
    copiedStatus: "Copied",
    failed: "Couldn't copy. Select the text and copy it yourself.",
    named: (context: string, label: string) => `${label} ${context}`,
    namedCopied: (context: string) => `${context} copied`,
  },
});

type CopyTextButtonProps = {
  value: string;
  label?: string;
  accessibleContext?: string;
  variant?: "icon" | "text";
  buttonVariant?: "primary" | "secondary" | "text";
  className?: string;
  onStatusChange: (status: CopyStatus) => void;
};

export function CopyTextButton({
  value,
  label,
  accessibleContext,
  variant = "text",
  buttonVariant = "text",
  className = "",
  onStatusChange,
}: CopyTextButtonProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const actionLabel = label ?? t.copy;
  const [status, setStatus] = useState<CopyStatus>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const updateStatus = (next: CopyStatus) => {
    setStatus(next);
    onStatusChange(next);
  };

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  async function copy() {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(value);
      updateStatus("copied");
      resetTimer.current = setTimeout(() => updateStatus("idle"), 1800);
    } catch {
      updateStatus("failed");
    }
  }

  const iconLabel =
    status === "copied"
      ? accessibleContext
        ? t.namedCopied(accessibleContext)
        : t.copiedStatus
      : accessibleContext
        ? t.named(accessibleContext, actionLabel)
        : actionLabel;
  // The spoken name of a text button reads the context on the side of the action that the language puts it.
  const context = accessibleContext ? (
    <span className="sr-only">{language === "ko" ? `${accessibleContext} ` : ` ${accessibleContext}`}</span>
  ) : null;

  return (
    <div className={`flex flex-col items-start gap-1 ${className}`}>
      {variant === "icon" ? (
        <IconButton
          icon={status === "copied" ? CheckCircleIcon : ClipboardDocumentIcon}
          label={iconLabel}
          onClick={copy}
        />
      ) : (
        <Button type="button" variant={buttonVariant} onClick={copy}>
          {language === "ko" ? context : null}
          {status === "copied" ? (
            <>
              <CheckCircleIcon className="size-4" aria-hidden="true" /> {t.copiedText}
            </>
          ) : (
            <>
              <ClipboardDocumentIcon className="size-4" aria-hidden="true" /> {actionLabel}
            </>
          )}
          {language === "ko" ? null : context}
        </Button>
      )}
    </div>
  );
}

export function CopyStatusMessage({ status }: { status: CopyStatus }) {
  const t = messages[useSiteLanguage()];
  return status === "failed" ? (
    <p aria-live="polite" className="mt-1 break-keep text-xs text-v2-fg-secondary">
      {t.failed}
    </p>
  ) : (
    <span aria-live="polite" className="sr-only">
      {status === "copied" ? t.copiedStatus : ""}
    </span>
  );
}
