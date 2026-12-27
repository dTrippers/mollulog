import { CheckCircleIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { messages } from "~/messages/developers/copy-text-button";
import { Button } from "../../primitives/Button";
import { IconButton } from "../../primitives/IconButton";

export type CopyStatus = "idle" | "copied" | "failed";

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
        ? t.namedCopied({ context: accessibleContext })
        : t.copiedStatus
      : accessibleContext
        ? t.named({ context: accessibleContext, label: actionLabel })
        : actionLabel;
  const contextFirst = language !== "en";
  // The spoken name of a text button reads the context on the side of the action that the language puts it.
  const context = accessibleContext ? (
    <span className="sr-only">{contextFirst ? `${accessibleContext} ` : ` ${accessibleContext}`}</span>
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
          {contextFirst ? context : null}
          {status === "copied" ? (
            <>
              <CheckCircleIcon className="size-4" aria-hidden="true" /> {t.copiedText}
            </>
          ) : (
            <>
              <ClipboardDocumentIcon className="size-4" aria-hidden="true" /> {actionLabel}
            </>
          )}
          {contextFirst ? null : context}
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
