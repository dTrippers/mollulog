import type { ReactNode } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { NeedCompositionBar } from "./NeedCompositionBar";

export type ExpBalanceSummaryProps = {
  requiredExp: number;
  ownedExp: number;
  /** Surplus when positive, shortage when negative. */
  balance: number;
  /** A line under each value, such as how many students the EXP raises from level 1 to 90. */
  equivalentOf?: (exp: number) => string;
  note?: string | null;
  /** The 필요 경험치 opens its 필요량 내역. Null when the 내역 cannot explain the number. */
  needTrigger?: { key: string; open: boolean } | null;
};

const messages = defineMessages({
  ko: { required: "필요 경험치", owned: "보유 경험치", surplus: "여유 경험치", shortage: "부족 경험치" },
  en: { required: "EXP Needed", owned: "EXP Owned", surplus: "EXP Spare", shortage: "EXP Short" },
});

function formatExp(value: number, language: SiteLanguage): string {
  return value.toLocaleString(NUMBER_LOCALES[language]);
}

// An EXP section compares total EXP instead of item counts: required, owned, and the surplus or shortage, with one bar
// that splits the requirement into owned and short. With no requirement it shows the owned EXP only.
export function ExpBalanceSummary({
  requiredExp,
  ownedExp,
  balance,
  equivalentOf,
  note,
  needTrigger,
}: ExpBalanceSummaryProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const hasTarget = requiredExp > 0;
  const ownedPart = Math.min(ownedExp, requiredExp);
  return (
    <div className="px-4 pb-2.5">
      {hasTarget ? (
        <NeedCompositionBar
          segments={[
            { kind: "own", amount: ownedPart },
            { kind: "shortage", amount: Math.max(0, -balance) },
          ]}
          className="mb-2 bg-v2-inset"
        />
      ) : null}
      <div className={cn("grid gap-x-3 gap-y-1", hasTarget ? "grid-cols-3" : "grid-cols-1")}>
        {hasTarget ? (
          <ExpCell label={t.required} equivalent={equivalentOf?.(requiredExp)}>
            {needTrigger ? (
              <button
                type="button"
                data-need-exp={needTrigger.key}
                aria-expanded={needTrigger.open}
                aria-haspopup="dialog"
                className={cn(
                  "cursor-pointer rounded-sm text-left underline decoration-v2-fg-tertiary decoration-dotted underline-offset-3 hover:decoration-v2-fg-secondary",
                  needTrigger.open && "decoration-v2-fg-secondary",
                  v2FocusRing,
                )}
              >
                {formatExp(requiredExp, language)}
              </button>
            ) : (
              formatExp(requiredExp, language)
            )}
          </ExpCell>
        ) : null}
        <ExpCell label={t.owned} equivalent={equivalentOf?.(ownedExp)}>
          {formatExp(ownedExp, language)}
        </ExpCell>
        {hasTarget ? (
          <ExpCell
            label={balance >= 0 ? t.surplus : t.shortage}
            equivalent={equivalentOf?.(Math.abs(balance))}
            tone={balance >= 0 ? "success" : "danger"}
          >
            {formatExp(Math.abs(balance), language)}
          </ExpCell>
        ) : null}
      </div>
      {hasTarget && note ? <p className="mt-1.5 text-[0.71875rem] leading-4 text-v2-fg-tertiary">{note}</p> : null}
    </div>
  );
}

function ExpCell({
  label,
  equivalent,
  tone,
  children,
}: {
  label: string;
  equivalent?: string;
  tone?: "success" | "danger";
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[0.71875rem] leading-4 text-v2-fg-tertiary">{label}</p>
      <p
        className={cn(
          "text-sm leading-5 font-semibold [overflow-wrap:anywhere] tabular-nums",
          tone === "success" && "text-v2-success",
          tone === "danger" && "text-v2-danger",
        )}
      >
        {children}
      </p>
      {equivalent ? <p className="text-[0.6875rem] leading-3.75 break-keep text-v2-fg-tertiary">{equivalent}</p> : null}
    </div>
  );
}
