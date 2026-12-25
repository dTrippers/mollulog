import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getFixedBarInsets } from "../../primitives/Popover";
import { getPopoverPosition } from "../../primitives/popover-position";
import { getNeedSegmentLabel, type NeedCompositionSegmentKind, needSegmentFillClassName } from "./NeedCompositionBar";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export type InventoryTileDetailRow = {
  kind: NeedCompositionSegmentKind;
  amount: number;
  offset: number;
  share: number;
  universalUsed: number | null;
};

export type InventoryTileDetailData = {
  name: string;
  /** Set when the name is not in the language of the page. */
  nameLanguage?: GameTextLanguage;
  required: number | null;
  rows: InventoryTileDetailRow[];
  ownedOnly: number | null;
  universal: { tier: number; cost: number } | null;
};

const messages = defineMessages({
  ko: {
    requiredOf: (count: string) => `필요 ${count}개 중`,
    owned: "보유",
    count: (count: string) => `${count}개`,
    universalRate: (tier: number, cost: string, _cost: number) =>
      `T${tier} 설계도 1개를 대체하려면 만능 설계도 ${cost}개가 필요해요.`,
    universalUsed: (count: string, _count: number) => `만능 설계도 ${count}개 사용`,
  },
  en: {
    requiredOf: (count: string) => `${count} needed`,
    owned: "Owned",
    count: (count: string) => count,
    universalRate: (tier: number, cost: string, total: number) =>
      `Replacing 1 T${tier} blueprint takes ${cost} universal ${total === 1 ? "blueprint" : "blueprints"}.`,
    universalUsed: (count: string, total: number) =>
      `${count} universal ${total === 1 ? "blueprint" : "blueprints"} used`,
  },
});

function formatCount(value: number, language: SiteLanguage): string {
  return value.toLocaleString(NUMBER_LOCALES[language]);
}

// The exact counts behind a tile's bar: how much of the requirement is owned, covered by choice boxes, replaced by
// universal blueprints, and still short. It opens on hover, a long press, or keyboard focus on the tile's 보유 input,
// and never takes the pointer, so the tile below stays usable.
export function InventoryTileDetail({
  id,
  anchor,
  detail,
  keyboardHint,
}: {
  id: string;
  anchor: HTMLElement;
  detail: InventoryTileDetailData;
  /** The shortcut to the 필요량 내역, shown while the 보유 input has keyboard focus. */
  keyboardHint: string | null;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const place = () => {
      const panel = panelRef.current;
      if (!panel || !anchor.isConnected) {
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const insets = getFixedBarInsets(window.innerHeight);
      // A focus-opened detail stays while the page scrolls; once its tile is out of view it hides rather than
      // clinging to the viewport edge over other tiles, and comes back with the tile.
      if (rect.bottom <= insets.top || rect.top >= window.innerHeight - insets.bottom) {
        setPosition(null);
        return;
      }
      const width = panel.offsetWidth;
      // Centered under the tile, so the counts sit beside the bar they explain.
      const centeredLeft = rect.left + rect.width / 2 - width / 2;
      const next = getPopoverPosition({
        anchor: { top: rect.top, bottom: rect.bottom, left: centeredLeft },
        panel: { width, height: panel.offsetHeight },
        viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
        insets,
        gap: 6,
      });
      setPosition((prev) => (prev && prev.top === next.top && prev.left === next.left ? prev : next));
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, detail, keyboardHint]);

  if (typeof document === "undefined") {
    return null;
  }
  return createPortal(
    <div
      ref={panelRef}
      id={id}
      role="tooltip"
      style={{ top: position?.top ?? 0, left: position?.left ?? 0 }}
      className={cn(
        "pointer-events-none fixed z-30 w-67 max-w-[calc(100vw-1rem)] rounded-lg bg-v2-popover-surface px-3 pt-3 pb-2.5 text-sm text-v2-fg shadow-v2-popover backdrop-blur-md",
        !position && "invisible",
      )}
    >
      <h4 className="text-sm leading-[1.35] font-bold" lang={detail.nameLanguage}>
        {detail.name}
      </h4>
      {detail.required !== null ? (
        <p className="mt-0.5 text-xs text-v2-fg-tertiary tabular-nums">
          {t.requiredOf(formatCount(detail.required, language))}
        </p>
      ) : null}
      {detail.rows.length > 0 || detail.ownedOnly !== null ? (
        <div className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5">
          {detail.rows.map((row) => (
            <DetailRow key={row.kind} row={row} />
          ))}
          {detail.ownedOnly !== null ? (
            <>
              <span className="text-xs whitespace-nowrap text-v2-fg-secondary">{t.owned}</span>
              <span />
              <span className="text-right text-xs font-semibold whitespace-nowrap tabular-nums">
                {t.count(formatCount(detail.ownedOnly, language))}
              </span>
            </>
          ) : null}
        </div>
      ) : null}
      {detail.universal ? (
        <p className="mt-2.5 border-t border-v2-popover-divider pt-2 text-xs text-v2-fg-secondary">
          {t.universalRate(detail.universal.tier, formatCount(detail.universal.cost, language), detail.universal.cost)}
        </p>
      ) : null}
      {keyboardHint ? <p className="mt-2 text-[0.71875rem] text-v2-fg-tertiary">{keyboardHint}</p> : null}
    </div>,
    document.body,
  );
}

function DetailRow({ row }: { row: InventoryTileDetailRow }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <>
      <span className="text-xs whitespace-nowrap text-v2-fg-secondary">{getNeedSegmentLabel(row.kind, language)}</span>
      <span className="relative h-1.5 rounded-full bg-v2-inset">
        {row.amount > 0 ? (
          <span
            className={cn("absolute inset-y-0 min-w-0.5 rounded-full", needSegmentFillClassName[row.kind])}
            style={{ left: `${row.offset * 100}%`, width: `${row.share * 100}%` }}
          />
        ) : null}
      </span>
      <span
        className={cn(
          "text-right text-xs whitespace-nowrap tabular-nums",
          row.amount === 0 ? "font-medium text-v2-fg-disabled" : "font-semibold",
        )}
      >
        {t.count(formatCount(row.amount, language))}
      </span>
      {row.universalUsed !== null ? (
        <span className="col-span-2 col-start-2 -mt-0.75 text-[0.6875rem] text-v2-fg-tertiary tabular-nums">
          {t.universalUsed(formatCount(row.universalUsed, language), row.universalUsed)}
        </span>
      ) : null}
    </>
  );
}
