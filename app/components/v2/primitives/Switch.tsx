import { cn } from "~/lib/utils";
import { v2FocusRing } from "../layout/styles";

export type SwitchProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  size?: "sm";
  layout?: "inline";
  hideLabel?: boolean;
  // "ai" opts the inline switch into the AI gradient for its on color, with a white knob, on the AI screens. The default
  // keeps the neutral on color.
  tone?: "ai";
};

// Switch row. The track has a text label next to it, so the state is readable without its color.
export function Switch({
  id,
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  size,
  layout,
  hideLabel = false,
  tone,
}: SwitchProps) {
  const descriptionId = `${id}-description`;
  if (layout === "inline") {
    return (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "group inline-flex min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md text-left",
          "disabled:cursor-not-allowed disabled:opacity-50",
          v2FocusRing,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-5 w-8 shrink-0 items-center rounded-full transition-colors duration-v2-base ease-v2-standard",
            tone === "ai" ? "overflow-hidden bg-v2-switch-off" : checked ? "bg-v2-fg" : "bg-v2-switch-off",
          )}
        >
          {tone === "ai" ? (
            <span
              className={cn(
                "absolute inset-0 bg-v2-ai-user transition-opacity duration-v2-base ease-v2-standard",
                checked ? "opacity-100" : "opacity-0",
              )}
            />
          ) : null}
          <span
            className={cn(
              "absolute size-4 rounded-full transition-[left] duration-v2-base ease-v2-standard",
              tone === "ai" ? "bg-v2-on-media" : "bg-v2-surface",
              checked ? "left-[0.875rem]" : "left-0.5",
            )}
          />
        </span>
        <span
          id={`${id}-label`}
          className={cn(
            "text-[0.8125rem] font-medium text-v2-fg-secondary group-hover:text-v2-fg v2-interaction-transition",
            tone === "ai" && "group-aria-checked:text-v2-fg",
            hideLabel && "sr-only",
          )}
        >
          {label}
        </span>
        {description ? (
          <span id={descriptionId} className="sr-only">
            {description}
          </span>
        ) : null}
      </button>
    );
  }
  return (
    <div className="flex min-h-v2-row-min items-center justify-between gap-3">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm text-v2-fg [&:lang(en)]:text-balance">
          {label}
        </p>
        {description ? (
          <p id={descriptionId} className="text-xs text-v2-fg-tertiary">
            {description}
          </p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          cn(
            "relative inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors duration-v2-base ease-v2-standard",
            size === "sm" ? "h-5 w-8 p-0" : "h-6 w-10 p-0.5",
          ),
          checked ? "bg-v2-fg" : "bg-v2-switch-off",
          "disabled:cursor-not-allowed disabled:opacity-50",
          v2FocusRing,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute rounded-full bg-v2-surface transition-[left] duration-v2-base ease-v2-standard",
            size === "sm" ? "top-0.5 size-4" : "top-0.5 size-5",
            checked ? (size === "sm" ? "left-[0.875rem]" : "left-[1.125rem]") : "left-0.5",
          )}
        />
      </button>
    </div>
  );
}
