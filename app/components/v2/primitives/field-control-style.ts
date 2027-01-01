import { v2FocusRing } from "../layout/styles";

// The look shared by the 2.0 form controls: a bordered surface that turns danger-colored when the field is invalid.
// 16px text on phones keeps iOS Safari from zooming into the field.
export const v2FieldControlClassName = [
  v2FocusRing,
  "min-h-v2-input-min w-full min-w-0 rounded-md border border-v2-control-border bg-v2-surface px-3 py-2 text-base text-v2-fg placeholder:text-v2-fg-tertiary sm:text-sm",
  "hover:border-v2-control-border-strong focus:border-v2-control-border-strong v2-interaction-transition",
  "disabled:cursor-not-allowed disabled:text-v2-fg-disabled",
  "aria-invalid:border-v2-danger aria-invalid:ring-1 aria-invalid:ring-v2-danger",
].join(" ");
