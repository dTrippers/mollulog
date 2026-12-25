import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/resource-planner/need-composition-bar";

export type NeedCompositionSegmentKind = "own" | "choiceBox" | "universal" | "shortage";

export type NeedCompositionSegment = { kind: NeedCompositionSegmentKind; amount: number };

/** What each segment of a requirement stands for, in the bar's order. The detail lists the same names with the counts. */
export function getNeedSegmentLabel(kind: NeedCompositionSegmentKind, language: SiteLanguage): string {
  return messages[language][kind];
}

export const needSegmentFillClassName: Record<NeedCompositionSegmentKind, string> = {
  own: "bg-v2-fg/40",
  choiceBox: "bg-v2-accent",
  universal: "bg-v2-attr-purple",
  shortage: "bg-v2-danger",
};

// How a requirement is met, as one thin stacked bar: owned, covered by choice boxes, replaced by universal blueprints,
// and still short. Its length is the requirement. The exact counts live in the tile's detail (hover, long press, or
// keyboard focus), so the bar carries no labels of its own and stays out of the accessibility tree.
export function NeedCompositionBar({
  segments,
  className,
}: {
  segments: NeedCompositionSegment[] | null;
  className?: string;
}) {
  const shown = segments?.filter((segment) => segment.amount > 0) ?? [];
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-1 gap-px overflow-hidden rounded-full", shown.length > 0 && "bg-v2-inset", className)}
    >
      {shown.map((segment) => (
        <span
          key={segment.kind}
          className={cn("h-full min-w-0.5 basis-0", needSegmentFillClassName[segment.kind])}
          style={{ flexGrow: segment.amount }}
        />
      ))}
    </span>
  );
}
