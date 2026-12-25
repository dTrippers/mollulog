import { type ReactNode, useId } from "react";

// What a control needs from its field, ready to spread: the id the label points at, the label's own id for a control
// that is not a native input, the invalid state, and the ids of the tag, hint and error text that describe it.
export type FormFieldControlProps = {
  id: string;
  "aria-labelledby": string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

export type FormFieldProps = {
  label: string;
  // Marks a field that may stay empty with the small "선택" tag. A required field carries no mark.
  optional?: boolean;
  // A short rule beside the label, such as the allowed characters.
  hint?: string;
  error?: string;
  children: (control: FormFieldControlProps) => ReactNode;
};

// One labelled form field. The tag and the hint sit beside the label, and the error text sits under the control.
export function FormField({ label, optional = false, hint, error, children }: FormFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const optionalId = `${id}-optional`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [optional ? optionalId : null, hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <label id={labelId} htmlFor={id} className="text-sm font-semibold text-v2-fg">
          {label}
        </label>
        {optional ? (
          <span
            id={optionalId}
            className="inline-flex min-h-5 items-center rounded bg-v2-inset px-1.5 text-xs font-semibold whitespace-nowrap text-v2-fg-secondary"
          >
            선택
          </span>
        ) : null}
        {hint ? (
          <span id={hintId} className="text-sm text-v2-fg-secondary">
            {hint}
          </span>
        ) : null}
      </div>
      {children({
        id,
        "aria-labelledby": labelId,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {error ? (
        <p id={errorId} className="text-sm text-v2-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
