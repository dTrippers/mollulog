import { type ReactNode, useId } from "react";
import { ChipRow, DirectoryToggleChip } from "~/components/v2/features/students/DirectoryFilterPanel";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { cn } from "~/lib/utils";

export type FilterChoice<T extends string> = {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  // A color stripe before the label, such as an attack type's or a difficulty's color.
  mark?: ReactNode;
};

// A titled row of filter chips where exactly one is chosen, with the student directory's chips.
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
  const titleId = useId();
  const defaultLabel = { ko: "선택", en: "Options", ja: "選択" }[useSiteLanguage()];
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 sm:gap-1", className)}>
      {title ? (
        <h3 id={titleId} className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">
          {title}
        </h3>
      ) : null}
      <fieldset
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : (label ?? defaultLabel)}
        className="m-0 min-w-0 border-0 p-0"
      >
        <ChipRow>
          {choices.map((choice) => (
            <DirectoryToggleChip
              key={choice.value}
              pressed={choice.value === value}
              ariaLabel={choice.ariaLabel}
              onPressedChange={() => onChange(choice.value)}
            >
              {choice.mark}
              {choice.label}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </fieldset>
    </div>
  );
}

// The attribute stripe of the student directory's chips for a color given as a CSS value, such as a difficulty's.
export function ChoiceStripe({ color }: { color: string }) {
  return (
    <span aria-hidden="true" className="mr-1 inline-block h-3 w-0.5 rounded-full" style={{ backgroundColor: color }} />
  );
}
