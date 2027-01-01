import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { Fragment, useId, useState } from "react";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { CardGameResource } from "~/domain/event-shop/card-game";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { cn } from "~/lib/utils";
import { cardGameMessages } from "~/locales/event-shop-messages";
import type { CardGameGuideBlock, CardGameGuideFacts, CardGameRichText } from "~/locales/ko";
import { CardGameResourceThumb } from "./CardGameResource";
import { CardGameSection } from "./CardGameSection";

// S1: the text of how the game works, folded to its top with a fade until the reader opens it.
export function CardGameGuide({
  facts,
  entryResource,
  perkResource,
}: {
  facts: CardGameGuideFacts;
  entryResource: CardGameResource;
  perkResource: CardGameResource | null;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const language = useSiteLanguage();
  const { guide } = cardGameMessages[language];
  const parts = guide.parts(facts);
  const text = (rich: CardGameRichText) =>
    rich.map((part, index) => {
      const key = `${index}`;
      if (typeof part === "string") return <Fragment key={key}>{part}</Fragment>;
      if ("b" in part) {
        return (
          <b key={key} lang={gameNameLang(part.b, language)} className="font-semibold text-v2-fg">
            {part.b}
          </b>
        );
      }
      if ("name" in part) {
        return (
          <span key={key} lang={gameNameLang(part.name, language)}>
            {part.name}
          </span>
        );
      }
      const resource = part.icon === "entry" ? entryResource : perkResource;
      return resource ? (
        <span key={key} className="mx-[3px] inline-flex size-[18px] align-[-4px] [&_span]:size-[18px] [&_span]:rounded">
          <CardGameResourceThumb resource={resource} size="sm" tooltip={false} />
        </span>
      ) : null;
    });
  const blocks = (list: CardGameGuideBlock[]) =>
    list.map((block, index) =>
      block.kind === "p" ? (
        // biome-ignore lint/suspicious/noArrayIndexKey: static copy that never reorders
        <p key={`p${index}`} className="mb-2 text-sm leading-[1.7] text-v2-fg-secondary">
          {text(block.text)}
        </p>
      ) : (
        // biome-ignore lint/suspicious/noArrayIndexKey: static copy that never reorders
        <ul key={`ul${index}`} className="mb-2 flex list-disc flex-col gap-1 pl-[18px]">
          {block.items.map((item, itemIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static copy that never reorders
            <li key={`${itemIndex}`} className="text-sm leading-[1.6] text-v2-fg-secondary">
              {text(item)}
            </li>
          ))}
        </ul>
      ),
    );
  const column = (which: 1 | 2) => (
    <div className="flex min-w-0 flex-col">
      {parts.flatMap((part, index) =>
        part.column === which ? (
          <section key={part.title} className="pb-5 [&+&]:border-t [&+&]:border-v2-divider [&+&]:pt-5">
            <h3 className="mb-2.5 flex items-center gap-2.5 text-[0.9375rem] font-semibold text-v2-fg">
              <span className="inline-flex size-[22px] items-center justify-center rounded-full bg-v2-inset text-xs font-semibold text-v2-fg-secondary tabular-nums">
                {index + 1}
              </span>
              {part.title}
            </h3>
            {blocks(part.blocks)}
          </section>
        ) : (
          []
        ),
      )}
    </div>
  );

  return (
    <CardGameSection title={guide.title} card={false}>
      <div className={cn("@container/guide rounded-lg bg-v2-surface p-v2-block-p", !open && "pb-2.5")}>
        <div
          id={bodyId}
          className={cn(
            "relative overflow-hidden",
            open ? undefined : "max-h-40 @[47.5rem]/guide:max-h-[18rem]",
          )}
        >
          <p className="mb-5 max-w-[62rem] text-[0.90625rem] leading-[1.7] text-v2-fg">{text(guide.lead(facts))}</p>
          <div className="grid grid-cols-1 gap-x-10 @[47.5rem]/guide:grid-cols-2 @[47.5rem]/guide:items-start">
            {column(1)}
            {column(2)}
          </div>
          <p className="mt-1 rounded-lg bg-v2-inset px-3.5 py-3 text-[0.84375rem] leading-[1.6] text-v2-fg-secondary">
            {text(guide.pointer)}
          </p>
          {open ? null : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-transparent to-v2-surface @[47.5rem]/guide:h-16"
            />
          )}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
          className={cn(
            "mx-auto mt-2 flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-v2-divider bg-v2-surface px-3.5 text-[0.8125rem] text-v2-fg-secondary hover:bg-v2-filled-hover v2-interaction-transition",
            v2FocusRing,
          )}
        >
          <span>{open ? guide.collapse : guide.expand}</span>
          <ChevronDownIcon
            className={cn("size-4 motion-safe:transition-transform motion-safe:duration-v2-base", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </div>
    </CardGameSection>
  );
}
