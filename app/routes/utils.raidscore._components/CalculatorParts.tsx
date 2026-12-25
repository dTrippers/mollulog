import type { ElementType, ReactNode } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameText } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";

export type RaidScoreBossOption = {
  uid: string;
  name: GameText;
};

const messages = defineMessages({
  ko: { conditions: "변환 조건", conditionsDescription: "계산에 사용할 값을 입력해주세요" },
  en: { conditions: "Conversion Inputs", conditionsDescription: "Enter the values to calculate with." },
});

// The inputs of one conversion, on one surface under their section title.
export function CalculatorForm({ children }: { children: ReactNode }) {
  const t = messages[useSiteLanguage()];
  return (
    <section className="rounded-lg bg-v2-surface p-v2-block-p">
      <h2 className="text-sm font-semibold text-v2-fg">{t.conditions}</h2>
      <p className="mt-1 text-sm text-v2-fg-secondary">{t.conditionsDescription}</p>
      <div className="mt-v2-block-gap grid min-w-0 grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function CalculatorField({
  label,
  htmlFor,
  wide = false,
  children,
}: {
  label: string;
  // The v2 Select names itself with an aria-label and has no id to point a label at.
  htmlFor?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "flex min-w-0 flex-col gap-1.5 sm:col-span-2" : "flex min-w-0 flex-col gap-1.5"}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-xs font-medium text-v2-fg-secondary">
          {label}
        </label>
      ) : (
        <span className="text-xs font-medium text-v2-fg-secondary">{label}</span>
      )}
      {children}
    </div>
  );
}

export function CalculatorTextInput({
  id,
  name,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  name: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      id={id}
      name={name}
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.currentTarget.value)}
      className={`${v2FocusRing} min-h-v2-control-min w-full min-w-0 rounded-md border border-v2-control-border bg-v2-surface px-3 py-1 text-base text-v2-fg placeholder:text-v2-fg-tertiary focus:border-v2-control-border-strong sm:text-sm`}
    />
  );
}

// The converted value is the largest text of the screen.
export function CalculationResult({ Icon, label, value }: { Icon: ElementType; label: string; value: string }) {
  return (
    <section aria-live="polite" className="rounded-lg bg-v2-surface p-v2-block-p">
      <div className="flex items-center gap-1.5 text-sm font-semibold text-v2-fg-secondary">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <h2>{label}</h2>
      </div>
      <p className="mt-1 text-2xl font-bold break-keep text-v2-fg tabular-nums md:text-3xl">{value}</p>
    </section>
  );
}

export function CalculationError({ message }: { message: string }) {
  return (
    <StatusNotice tone="danger" boxed>
      {message}
    </StatusNotice>
  );
}
