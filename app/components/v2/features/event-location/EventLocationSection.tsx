import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

// A titled block of the event location screen. The card is the surface the section's content sits on.
export function EventLocationSection({
  title,
  trailing,
  className,
  children,
}: {
  title: string;
  trailing?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-v2-fg">{title}</h2>
        {trailing}
      </div>
      <div className="rounded-lg bg-v2-surface p-v2-block-p">{children}</div>
    </section>
  );
}
