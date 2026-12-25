import { type InputHTMLAttributes, useState } from "react";
import { NumberInput } from "../../primitives/NumberInput";

type RelationshipNumberInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "type" | "min" | "max"
> & {
  value: number | null;
  onChange: (value: number | null) => void;
  minValue: number;
  maxValue?: number;
  // An empty field is a value the user has not entered yet, so it reports null at once. Otherwise an empty field is only
  // a draft that reports nothing until the field loses focus, and then the value becomes `minValue`.
  nullable?: boolean;
};

// An integer field with step buttons that keeps what the user is typing while the field has focus. The value goes up on
// every valid keystroke and every step, clamped to the range, and the field shows the stored value again once it loses
// focus.
export function RelationshipNumberInput({
  value,
  onChange,
  minValue,
  maxValue,
  nullable = false,
  onBlur,
  ...inputProps
}: RelationshipNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // The field also reports its value when it loses focus, which is not a change of the user's.
  const report = (next: number | null) => {
    if (next !== value) onChange(next);
  };

  return (
    <NumberInput
      {...inputProps}
      grouped
      showMin={false}
      showMax={false}
      min={minValue}
      max={maxValue}
      value={draft ?? (value === null ? "" : value)}
      onValueChange={(next) => {
        // A step replaces what was typed. While typing, `onChange` below runs after this and keeps the text.
        setDraft(null);
        report(Math.round(next));
      }}
      onEmpty={() => {
        if (nullable) report(null);
      }}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={(event) => {
        if (draft === "" && !nullable) report(minValue);
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
