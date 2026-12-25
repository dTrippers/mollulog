import { type ReactNode, useId } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({ ko: { required: "필수" }, en: { required: "Required" } });

// What a control needs from its field, ready to spread: the id the label points at, the label's own id for a control
// that is not a native input, the required and invalid states, and the ids of the hint and error text that describe it.
export type FormFieldControlProps = {
  id: string;
  required: true | undefined;
  "aria-labelledby": string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

export type FormFieldProps = {
  label: string;
  // Marks a field that must be filled with the small "필수" tag. A field that may stay empty carries no mark.
  required?: boolean;
  // A short rule under the label, such as the allowed characters.
  hint?: string;
  error?: string;
  children: (control: FormFieldControlProps) => ReactNode;
};

// One labelled form field. The tag sits beside the label, the hint under it, and the error text under the control.
export function FormField({ label, required = false, hint, error, children }: FormFieldProps) {
  const text = messages[useSiteLanguage()];
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <label id={labelId} htmlFor={id} className="text-sm font-semibold text-v2-fg">
            {label}
          </label>
          {required ? (
            // The control's own required state tells a screen reader the same.
            <span
              aria-hidden="true"
              className="inline-flex min-h-5 items-center rounded bg-v2-inset px-1.5 text-xs font-semibold whitespace-nowrap text-v2-fg-secondary"
            >
              {text.required}
            </span>
          ) : null}
        </div>
        {hint ? (
          <p id={hintId} className="text-sm text-v2-fg-secondary">
            {hint}
          </p>
        ) : null}
      </div>
      {children({
        id,
        required: required || undefined,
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
