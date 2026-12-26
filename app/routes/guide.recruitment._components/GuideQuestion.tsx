import { ChevronRightIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { cn } from "~/lib/utils";
import type { GuideCardAction } from "../guide._components/guide-content";

// A question of the topic: its heading (which takes focus when something jumps to it) and its answer. The scroll margin
// keeps the heading below the mobile header, as the stages on /guide do, and below 60rem also under the pinned question
// row.
export function GuideQuestion({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const headingId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-[calc(var(--mobile-header-height)_+_4rem)] lg:scroll-mt-16 @min-[60rem]/page-available:scroll-mt-[calc(var(--mobile-header-height)_+_1rem)] lg:@min-[60rem]/page-available:scroll-mt-6"
    >
      <h2
        id={headingId}
        tabIndex={-1}
        data-guide-question-heading=""
        className="text-lg leading-snug font-semibold break-keep text-v2-fg outline-none"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

// A panel that stands apart from the text around it: the pictures and the cards of the next features. From 40rem the page
// sits in one surface container, so the panel takes the canvas tone: `inset` would swallow the segmented control's track
// and the stack tints. On a phone the page has no container and the panel is the surface.
export const guidePanelClassName = "rounded-lg bg-v2-surface @min-[40rem]/page-available:bg-v2-canvas";

export const guideProseClassName = "mt-2 max-w-prose text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary";

const featureLinkClassName = cn(
  "mt-4 flex items-center justify-between gap-3 rounded-lg bg-v2-accent-subtle px-3.5 py-2.5 text-left text-sm text-v2-fg hover:bg-v2-filled-hover v2-interaction-transition",
  v2FocusRing,
);

function FeatureLinkContent({ prompt, name, signIn }: { prompt: string; name: string; signIn: boolean }) {
  return (
    <>
      <span className="min-w-0 break-keep">{prompt}</span>
      <span className="flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap text-v2-accent">
        {signIn ? <LockClosedIcon aria-hidden="true" className="size-3" /> : null}
        {name}
        <ChevronRightIcon aria-hidden="true" className="size-3.5" />
      </span>
    </>
  );
}

// The question's one link to the feature that calculates what it explains. A feature that needs a sign-in opens the
// sign-in dialog for a signed-out visitor, as the stage cards on /guide do.
export function GuideFeatureLink({
  prompt,
  name,
  action,
  onSignIn,
}: {
  prompt: string;
  name: string;
  action: GuideCardAction;
  onSignIn: () => void;
}) {
  if (action.kind === "sign-in") {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        className={cn(featureLinkClassName, "w-full cursor-pointer")}
        onClick={onSignIn}
      >
        <FeatureLinkContent prompt={prompt} name={name} signIn />
      </button>
    );
  }
  return (
    <Link to={action.to} className={featureLinkClassName}>
      <FeatureLinkContent prompt={prompt} name={name} signIn={false} />
    </Link>
  );
}

// Moves to a question with a smooth scroll (an instant jump under reduced motion), keeps the hash in the address, and
// moves focus to the question's heading so keyboard and screen reader users continue from there.
export function jumpToGuideQuestion(event: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  window.history.replaceState(window.history.state, "", `#${id}`);
  target.querySelector<HTMLElement>("[data-guide-question-heading]")?.focus({ preventScroll: true });
}
