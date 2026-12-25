import { ChevronRightIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { GuideDiagram } from "./GuideDiagram";
import { type GuideCard, type GuideStage, guideStageAnchorId } from "./guide-content";

// Card layouts by the page-available width: below 40rem one column with the figure above the text, from 40rem rows
// with the figure on the left, from 60rem a three-column grid, and from 90rem a four-column grid beside the stage
// heading.
const cardClassName = cn(
  "flex h-full w-full min-w-0 flex-col gap-3 rounded-lg bg-v2-surface p-3 text-left hover:bg-v2-filled-hover v2-interaction-transition",
  "@min-[40rem]/page-available:flex-row @min-[40rem]/page-available:items-center @min-[40rem]/page-available:gap-4",
  "@min-[60rem]/page-available:flex-col @min-[60rem]/page-available:items-stretch @min-[60rem]/page-available:gap-3",
  v2FocusRing,
);

const messages = defineMessages({
  ko: { signInRequired: "로그인 필요" },
  en: { signInRequired: "Sign-in required" },
});

function GuideCardContent({ card, signInShown }: { card: GuideCard; signInShown: boolean }) {
  const t = messages[useSiteLanguage()];
  return (
    <>
      <GuideDiagram
        id={card.menuId}
        className="w-full shrink-0 @min-[40rem]/page-available:w-70 @min-[60rem]/page-available:w-full"
      />
      <span className="block min-w-0 flex-1 px-1 pb-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">
            {card.name}
            <ChevronRightIcon
              aria-hidden="true"
              className="ml-0.5 inline-block size-3.5 align-[-2px] text-v2-fg-tertiary"
            />
          </span>
          {signInShown ? (
            <span className="inline-flex items-center gap-0.75 text-xs whitespace-nowrap text-v2-fg-tertiary">
              <LockClosedIcon aria-hidden="true" className="size-3" />
              {t.signInRequired}
            </span>
          ) : null}
        </span>
        <span className="mt-1 block text-[0.8125rem] leading-normal break-keep text-v2-fg-secondary">
          {card.description}
        </span>
      </span>
    </>
  );
}

function GuideCardView({ card, onSignIn }: { card: GuideCard; onSignIn: () => void }) {
  if (card.action.kind === "sign-in") {
    return (
      <button type="button" aria-haspopup="dialog" className={cn(cardClassName, "cursor-pointer")} onClick={onSignIn}>
        <GuideCardContent card={card} signInShown />
      </button>
    );
  }
  return (
    <Link to={card.action.to} className={cardClassName}>
      <GuideCardContent card={card} signInShown={false} />
    </Link>
  );
}

export function GuideStageSection({ stage, onSignIn }: { stage: GuideStage; onSignIn: () => void }) {
  const anchorId = guideStageAnchorId(stage.id);
  const headingId = `${anchorId}-title`;
  return (
    <section
      id={anchorId}
      aria-labelledby={headingId}
      className="mt-12 scroll-mt-[calc(var(--mobile-header-height)_+_1rem)] lg:scroll-mt-6 @min-[90rem]/page-available:grid @min-[90rem]/page-available:grid-cols-[18.75rem_minmax(0,1fr)] @min-[90rem]/page-available:items-start @min-[90rem]/page-available:gap-x-8"
    >
      <div>
        <h2
          id={headingId}
          tabIndex={-1}
          data-guide-stage-heading=""
          className="flex items-baseline gap-2 text-lg leading-snug font-semibold text-v2-fg outline-none"
        >
          <span className="text-[0.9375rem] text-v2-accent tabular-nums">{stage.number}</span>
          <span className="break-keep">{stage.title}</span>
        </h2>
        <p className="mt-1.5 max-w-180 text-sm break-keep text-v2-fg-secondary @min-[90rem]/page-available:max-w-none">
          {stage.context}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-3 @min-[60rem]/page-available:grid-cols-3 @min-[90rem]/page-available:mt-0 @min-[90rem]/page-available:grid-cols-4">
        {stage.cards.map((card) => (
          <li key={card.menuId} className="min-w-0">
            <GuideCardView card={card} onSignIn={onSignIn} />
          </li>
        ))}
      </ul>
    </section>
  );
}
