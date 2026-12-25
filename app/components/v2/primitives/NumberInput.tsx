import {
  type ChangeEvent,
  type FocusEvent,
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";

const messages = defineMessages({
  ko: {
    quantity: "수량",
    minimum: "최소",
    maximum: "최대",
    minimumLabel: (label: string) => `${label} 최소`,
    decreaseLabel: (label: string) => `${label} 감소`,
    increaseLabel: (label: string) => `${label} 증가`,
    maximumLabel: (label: string) => `${label} 최대`,
  },
  en: {
    quantity: "Quantity",
    minimum: "Min",
    maximum: "Max",
    minimumLabel: (label: string) => `${label}: minimum`,
    decreaseLabel: (label: string) => `${label}: decrease`,
    increaseLabel: (label: string) => `${label}: increase`,
    maximumLabel: (label: string) => `${label}: maximum`,
  },
});

type NumberInputBaseProps = InputHTMLAttributes<HTMLInputElement> & {
  // A value that needs confirmation. The warning tone is the background only, and the text keeps the default color.
  warning?: boolean;
  compact?: boolean;
  formatThousands?: boolean;
};

export type NumberInputProps = NumberInputBaseProps &
  (
    | { grouped?: false; onValueChange?: never; onEmpty?: never; showMin?: never; showMax?: never }
    | {
        grouped: true;
        onValueChange: (value: number) => void;
        // Called instead of setting the minimum when the field is left empty, for a value the user must enter.
        onEmpty?: () => void;
        showMin?: boolean;
        showMax?: boolean;
      }
  );

type GroupedNumberInputProps = NumberInputBaseProps & {
  showMin: boolean;
  showMax?: boolean;
  onValueChange: (value: number) => void;
  onEmpty?: () => void;
};

// Height follows the input token: 1.75rem on every layout, the same as ToggleChip.
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  {
    warning = false,
    compact = false,
    grouped = false,
    showMin = true,
    showMax,
    formatThousands = false,
    onValueChange,
    onEmpty,
    className,
    ...props
  },
  ref,
) {
  if (grouped && onValueChange) {
    return (
      <GroupedNumberInput
        warning={warning}
        showMin={showMin}
        showMax={showMax}
        formatThousands={formatThousands}
        onValueChange={onValueChange}
        onEmpty={onEmpty}
        className={className}
        ref={ref}
        {...props}
      />
    );
  }

  return (
    <input
      ref={ref}
      type="number"
      inputMode="numeric"
      className={cn(
        "block w-full min-w-0 [appearance:textfield] rounded-md border border-v2-control-border bg-v2-surface px-2 text-center text-sm font-normal text-v2-fg-secondary tabular-nums focus:border-v2-control-border-strong disabled:text-v2-fg-disabled [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        compact ? "min-h-7" : "min-h-v2-input-min",
        warning && "bg-v2-warning-subtle",
        v2FocusRing,
        className,
      )}
      {...props}
    />
  );
});

const GroupedNumberInput = forwardRef<HTMLInputElement, GroupedNumberInputProps>(function GroupedNumberInput(
  { warning = false, showMin, showMax, formatThousands = false, onValueChange, onEmpty, className, ...props },
  ref,
) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [draftValue, setDraftValue] = useState<string | null>(null);
  const selectAllOnFocusRef = useRef(false);
  const focusedInputRef = useRef<HTMLInputElement | null>(null);
  const {
    value,
    defaultValue,
    min: minProp,
    max: maxProp,
    step: stepProp,
    onChange,
    onBlur,
    onFocus,
    ...inputProps
  } = props;
  const min = typeof minProp === "number" ? minProp : 0;
  const max = typeof maxProp === "number" ? maxProp : undefined;
  const step = typeof stepProp === "number" && stepProp > 0 ? stepProp : 1;
  const accessibleLabel =
    typeof inputProps["aria-label"] === "string" ? inputProps["aria-label"] : (inputProps.name ?? t.quantity);
  const currentValue = Number(value ?? defaultValue ?? min);
  const clamp = (nextValue: number) => Math.max(min, max === undefined ? nextValue : Math.min(max, nextValue));
  const update = (nextValue: number) => {
    const next = clamp(nextValue);
    onValueChange(next);
  };
  const parseInputValue = (event: ChangeEvent<HTMLInputElement> | FocusEvent<HTMLInputElement>) => {
    if (!formatThousands) return event.currentTarget.valueAsNumber;
    const digits = event.currentTarget.value.replace(/\D/g, "");
    return digits ? Number(digits) : Number.NaN;
  };
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = parseInputValue(event);
    if (formatThousands) setDraftValue(event.currentTarget.value.replace(/\D/g, ""));
    if (Number.isFinite(nextValue)) update(nextValue);
    else if (onEmpty) onEmpty();
    else update(min);
    onChange?.(event);
  };
  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const nextValue = parseInputValue(event);
    if (Number.isFinite(nextValue)) update(nextValue);
    else if (onEmpty) onEmpty();
    else update(min);
    if (formatThousands) setDraftValue(null);
    onBlur?.(event);
  };
  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    if (formatThousands) {
      selectAllOnFocusRef.current = event.currentTarget.matches(":focus-visible");
      focusedInputRef.current = selectAllOnFocusRef.current ? event.currentTarget : null;
      setDraftValue(event.currentTarget.value.replace(/\D/g, ""));
    }
    onFocus?.(event);
  };
  const inputValue = value ?? defaultValue;
  const hasInputValue = inputValue != null && inputValue !== "";
  const displayValue = formatThousands
    ? (draftValue ?? (hasInputValue ? new Intl.NumberFormat(NUMBER_LOCALES[language]).format(Number(inputValue)) : ""))
    : value;

  useLayoutEffect(() => {
    if (!selectAllOnFocusRef.current || draftValue === null) return;
    focusedInputRef.current?.select();
    focusedInputRef.current = null;
    selectAllOnFocusRef.current = false;
  }, [draftValue]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: A <fieldset> does not stretch its flex content to its own height in Chromium, which left the step buttons and the input stuck to the top of the control.
    <div
      role="group"
      aria-label={accessibleLabel}
      className={cn(
        "flex h-7 min-w-0 items-stretch rounded-md border border-v2-control-border-strong bg-v2-surface text-sm text-v2-fg dark:border-v2-control-border",
        warning && "bg-v2-warning-subtle",
        v2FocusRing,
        className,
      )}
    >
      {showMin ? (
        <StepButton
          className="px-1"
          disabled={props.disabled}
          label={t.minimumLabel(accessibleLabel)}
          onClick={() => update(min)}
        >
          {t.minimum}
        </StepButton>
      ) : null}
      <StepButton
        className="min-w-4"
        disabled={props.disabled}
        label={t.decreaseLabel(accessibleLabel)}
        onClick={() => update(currentValue - step)}
      >
        −
      </StepButton>
      <input
        {...inputProps}
        ref={ref}
        type={formatThousands ? "text" : "number"}
        role="spinbutton"
        aria-valuenow={hasInputValue ? currentValue : undefined}
        aria-valuemin={min}
        aria-valuemax={max}
        min={formatThousands ? undefined : minProp}
        max={formatThousands ? undefined : maxProp}
        step={formatThousands ? undefined : stepProp}
        inputMode="numeric"
        value={displayValue}
        defaultValue={formatThousands ? undefined : defaultValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onFocus={handleFocus}
        className={cn(
          "block h-full min-h-0 min-w-0 flex-1 [appearance:textfield] border-0 bg-transparent px-0 text-center text-sm leading-5 font-normal text-v2-fg-secondary tabular-nums focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        )}
      />
      <StepButton
        className="min-w-4"
        disabled={props.disabled}
        label={t.increaseLabel(accessibleLabel)}
        onClick={() => update(currentValue + step)}
      >
        +
      </StepButton>
      {(showMax ?? max !== undefined) ? (
        <StepButton
          className="px-1"
          disabled={props.disabled || max === undefined}
          label={t.maximumLabel(accessibleLabel)}
          onClick={() => max !== undefined && update(max)}
        >
          {t.maximum}
        </StepButton>
      ) : null}
    </div>
  );
});

function StepButton({
  children,
  className,
  disabled,
  label,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative inline-flex h-full min-w-5 shrink-0 items-center justify-center px-0 whitespace-nowrap text-xs leading-4 text-v2-fg-tertiary before:absolute before:inset-x-0 before:inset-y-[min(0px,calc(50%-var(--spacing-v2-control-min)/2))] before:content-[''] hover:bg-v2-hover hover:text-v2-fg disabled:cursor-not-allowed disabled:text-v2-fg-disabled v2-interaction-transition",
        className,
        v2FocusRing,
      )}
    >
      {children}
    </button>
  );
}
