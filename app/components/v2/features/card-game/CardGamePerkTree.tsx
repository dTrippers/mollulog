import { useEffect, useId, useRef, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { isHoverPointer, TooltipBubble } from "~/components/v2/primitives/Tooltip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  buildPerkTree,
  type CardGamePerk,
  type CardGamePerkNode,
  type CardGameResource,
  cardGameResourceKey,
} from "~/domain/event-shop/card-game";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import { CardGameResourceThumb } from "./CardGameResource";
import { CardGameSection } from "./CardGameSection";
import type { PerkMissionGroup } from "./card-game-labels";

const missionThumb = "inline-flex [&_span]:size-[1.125rem] [&_span]:rounded-[4px]";
const smallThumb = "inline-flex [&_span]:size-3.5 [&_span]:rounded-[3px]";
const EDGE_HEIGHT = 16;

// S5: the perks as a tree by their prerequisites. A node names the perk and its cost (a gate that every path passes
// through also its cumulative cost); the effect and the prerequisites are in a bubble that hover, focus, and a tap open.
export function CardGamePerkTree({
  perks,
  perkCurrency,
  missionSummary = null,
}: {
  perks: readonly CardGamePerk[];
  perkCurrency: CardGameResource | null;
  // What the perk activation missions pay, read from the missions; null when there are none to state.
  missionSummary?: PerkMissionGroup[] | null;
}) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].perks;
  const tree = buildPerkTree(perks);
  return (
    <CardGameSection title={t.title} card={false}>
      <div className="mt-3">
        <p className="mb-1.5 text-[0.78125rem] text-v2-fg-secondary">{t.intro}</p>
        {missionSummary ? (
          <p className="mb-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.78125rem] text-v2-fg-tertiary">
            {t.mission}
            {missionSummary.map(({ countText, resource, amount }, index) => {
              const separator = index < missionSummary.length - 1 ? "," : "";
              return (
                <span key={cardGameResourceKey(resource)} className="inline-flex items-center gap-1">
                  <span>{countText}</span>
                  {amount ? (
                    <>
                      <span className={missionThumb}>
                        <CardGameResourceThumb resource={resource} size="sm" />
                      </span>
                      <span>{`${amount}${separator}`}</span>
                    </>
                  ) : (
                    <span
                      lang={gameNameLang(resource.resourceName, language)}
                    >{`${resource.resourceName}${separator}`}</span>
                  )}
                </span>
              );
            })}
          </p>
        ) : (
          <div className="mb-3" />
        )}
        <div className="mt-1">
          {tree.levels.map((level, levelIndex) => (
            <div key={level[0].perk.uid}>
              {levelIndex > 0 ? (
                <Edges level={level} previous={tree.levels[levelIndex - 1]} columns={tree.columns} />
              ) : null}
              <ul className="grid gap-x-2" style={{ gridTemplateColumns: `repeat(${tree.columns}, minmax(0, 1fr))` }}>
                {level.map((node) => (
                  <li key={node.perk.uid} className="min-w-0" style={{ gridColumn: Math.round(node.lane) + 1 }}>
                    <PerkNode node={node} perkCurrency={perkCurrency} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </CardGameSection>
  );
}

function Edges({
  level,
  previous,
  columns,
}: {
  level: CardGamePerkNode[];
  previous: CardGamePerkNode[];
  columns: number;
}) {
  const laneOf = new Map(previous.map((node) => [node.perk.uid, node.lane]));
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${columns * 100} ${EDGE_HEIGHT}`}
      preserveAspectRatio="none"
      className="block h-4 w-full text-v2-fg-tertiary"
    >
      {level.flatMap((node) =>
        node.requires.flatMap((parent) => {
          const from = laneOf.get(parent.uid);
          return from == null
            ? []
            : [
                <line
                  key={`${parent.uid}-${node.perk.uid}`}
                  x1={(from + 0.5) * 100}
                  y1={0}
                  x2={(node.lane + 0.5) * 100}
                  y2={EDGE_HEIGHT}
                  stroke="currentColor"
                  strokeWidth={1.2}
                  vectorEffect="non-scaling-stroke"
                />,
              ];
        }),
      )}
    </svg>
  );
}

function PerkNode({ node, perkCurrency }: { node: CardGamePerkNode; perkCurrency: CardGameResource | null }) {
  const language = useSiteLanguage();
  const t = cardGameMessages[language].perks;
  const fmt = (n: number) => n.toLocaleString(NUMBER_LOCALES[language]);
  const nameLang = gameNameLang(node.perk.name, language);
  // The English words beside a Japanese name keep the language of the page.
  const textLang = nameLang ? language : undefined;
  const { perk } = node;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const lastPointerType = useRef<string | null>(null);
  const bubbleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!triggerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const cost = perkCurrency ? (
    <span className={smallThumb}>
      <CardGameResourceThumb resource={perkCurrency} size="sm" tooltip={false} />
    </span>
  ) : null;
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t.nodeLabel(perk.name, perk.cost)}
        lang={nameLang}
        aria-expanded={open}
        aria-describedby={open ? bubbleId : undefined}
        onPointerDown={(event) => {
          lastPointerType.current = event.pointerType;
        }}
        onPointerEnter={(event) => {
          if (isHoverPointer(event.pointerType)) setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (isHoverPointer(event.pointerType)) setOpen(false);
        }}
        onClick={(event) => {
          // A keyboard click has no detail and a tap toggles; a mouse click keeps the bubble hover has opened.
          if (event.detail === 0 || !isHoverPointer(lastPointerType.current)) setOpen((value) => !value);
          else setOpen(true);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        className={cn(
          "flex min-h-[50px] w-full cursor-pointer flex-col items-start justify-between gap-[3px] rounded-lg bg-v2-inset px-2 py-1.5 text-left text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition",
          open && "shadow-[inset_0_0_0_1.5px_var(--color-v2-link)]",
          v2FocusRing,
        )}
      >
        <span className="text-xs leading-[1.3] font-semibold [overflow-wrap:anywhere] break-keep">{perk.name}</span>
        <span className="flex flex-wrap items-center gap-x-2">
          <span className="inline-flex items-center gap-[3px] text-[0.71875rem] text-v2-fg-secondary tabular-nums">
            {cost}
            {fmt(perk.cost)}
          </span>
          {node.gate ? (
            <span lang={textLang} className="text-[0.6875rem] text-v2-fg-tertiary tabular-nums">
              {t.cumulative(node.cumulativeCost)}
            </span>
          ) : null}
        </span>
      </button>
      <TooltipBubble open={open} anchorRef={triggerRef} id={bubbleId} prefer="below">
        <span className="flex w-max max-w-[17.5rem] flex-col gap-1 py-0.5 text-[0.78125rem] leading-normal whitespace-normal break-keep [overflow-wrap:anywhere]">
          <b lang={nameLang} className="font-semibold">
            {perk.name}
          </b>
          <span lang={gameNameLang(perk.description, language)}>{perk.description}</span>
          <span className="inline-flex flex-wrap items-center gap-1 text-[0.71875rem] opacity-80">
            {cost}
            {fmt(perk.cost)} · {t.cumulative(node.cumulativeCost)}
          </span>
          {node.requires.length > 0 ? (
            <span lang={gameNameLang(node.requires[0].name, language)} className="text-xs opacity-80">
              {t.required(node.requires.map(({ name }) => name).join(", "))}
            </span>
          ) : null}
        </span>
      </TooltipBubble>
    </>
  );
}
