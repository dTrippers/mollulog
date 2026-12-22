import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

// A titled block of the card game screen. The card is the surface the section's content sits on.
export function CardGameSection({
  title,
  trailing,
  card = true,
  className,
  children,
}: {
  title: string;
  trailing?: ReactNode;
  card?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-v2-fg">{title}</h2>
        {trailing}
      </div>
      {card ? <div className="rounded-lg bg-v2-surface p-v2-block-p">{children}</div> : children}
    </section>
  );
}
