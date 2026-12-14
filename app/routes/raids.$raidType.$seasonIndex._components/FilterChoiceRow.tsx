import type { ReactNode } from "react";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { cn } from "~/lib/utils";

export type FilterChoice<T extends string> = { value: T; label: ReactNode; ariaLabel?: string };

// Up to this many choices share one full-width track; longer sets wrap instead.
const FULL_WIDTH_MAX_CHOICES = 4;

// A titled segmented track where exactly one choice is selected.
export function FilterChoiceRow<T extends string>({
  title,
  label,
  choices,
  value,
  onChange,
  className,
}: {
  title?: string;
  // Accessible name when the row has no visible title.
  label?: string;
  choices: readonly FilterChoice<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const fullWidth = choices.length <= FULL_WIDTH_MAX_CHOICES;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {title ? (
        <p aria-hidden className="text-xs font-semibold text-v2-fg-tertiary">
          {title}
        </p>
      ) : null}
      <SegmentedControl
        label={title ?? label ?? "선택"}
        size="sm"
        fullWidth={fullWidth}
        wrap={!fullWidth}
        options={choices}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
