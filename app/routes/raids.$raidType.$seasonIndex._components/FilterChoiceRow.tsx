import type { ReactNode } from "react";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { cn } from "~/lib/utils";

export type FilterChoice<T extends string> = { value: T; label: ReactNode; ariaLabel?: string };

// A titled row of chips where exactly one is chosen.
export function FilterChoiceRow<T extends string>({
  title,
  choices,
  value,
  onChange,
  className,
}: {
  title?: string;
  choices: readonly FilterChoice<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {title ? <legend className="mb-1.5 text-xs font-semibold text-v2-fg-tertiary">{title}</legend> : null}
      <div className="flex flex-wrap gap-1.5">
        {choices.map((choice) => (
          <ToggleChip
            key={choice.value}
            pressed={choice.value === value}
            ariaLabel={choice.ariaLabel}
            onPressedChange={() => onChange(choice.value)}
          >
            {choice.label}
          </ToggleChip>
        ))}
      </div>
    </fieldset>
  );
}
