import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

// The list around student thumbnails. Every v2 student list uses it, so the spacing between students is defined here
// once. `size` follows the thumbnail: `default` for the `StudentThumb` (56px, 64px from sm), and `large` for its 70px
// (88px from md) home size. The large gaps let four students fit in one row of a 375px screen's home tile. The children
// are the `li` items.
//
// `columns` lays the students out on a grid of that many columns instead of wrapping them, for lists whose rows must
// line up with each other, such as the parties of a formation. Each column shares the row's width up to the 64px the
// `StudentThumb` takes from sm, and the children are `fluid` thumbnails. Its columns keep the narrow 4px gap at every
// width, so six students still get about 49px each in a card 21rem wide. `slots` sizes the columns as if the row held
// that many, so a shorter row's students match a full row's in the same width.
export function StudentThumbList({
  size = "default",
  columns,
  slots = columns,
  className,
  children,
}: {
  size?: "default" | "large";
  columns?: number;
  slots?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ul
      className={cn(
        columns ? "grid" : "flex flex-wrap",
        size === "large"
          ? "gap-x-2.5 gap-y-3 md:gap-x-3 md:gap-y-4"
          : columns
            ? "gap-x-1 gap-y-3"
            : "gap-x-1 gap-y-3 sm:gap-x-2",
        className,
      )}
      style={
        columns
          ? {
              gridTemplateColumns: `repeat(${columns}, minmax(0, min(4rem, calc((100% - ${(slots ?? columns) - 1} * 0.25rem) / ${slots ?? columns}))))`,
            }
          : undefined
      }
    >
      {children}
    </ul>
  );
}
