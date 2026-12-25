import { ArrowPathIcon, XCircleIcon } from "@heroicons/react/16/solid";
import { CalendarDaysIcon, ClockIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { Button } from "~/components/v2/primitives/Button";
import { LiveDot } from "~/components/v2/primitives/LiveDot";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { HomeTimeChip as HomeTimeChipValue } from "~/domain/home-portal";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { formatHomeTimeChip } from "./home-format";

const messages = defineMessages({ ko: { retry: "다시 시도" }, en: { retry: "Try again" } });

// From md up, a main column narrower than 720px writes the names inside banners and tiles one step smaller. The main
// column is the `home-main` container; section titles keep their size.
export const homeCompactTileName = "md:@max-[45rem]/home-main:text-sm md:@max-[45rem]/home-main:leading-5";

// The retry action of a failed block. It is the block's own action, so it is a secondary button.
export function HomeRetryButton({ onClick }: { onClick: () => void }) {
  const t = messages[useSiteLanguage()];
  return (
    <Button size="sm" onClick={onClick}>
      <ArrowPathIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {t.retry}
    </Button>
  );
}

// A failed block: the danger icon and one sentence, with the retry at the end of the same line. The retry moves to the
// next line only when the block is too narrow for both.
export function HomeFailure({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2", className)}>
      <p className="flex min-w-0 items-start gap-2 text-sm text-v2-fg">
        <XCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-v2-danger" />
        <span>{message}</span>
      </p>
      <HomeRetryButton onClick={onRetry} />
    </div>
  );
}

// A section's failure on its own surface, in place of the section's blocks.
export function HomeFailureBlock({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg bg-v2-surface p-v2-block-p", className)}>
      <HomeFailure message={message} onRetry={onRetry} />
    </div>
  );
}

// A section: the h2 title, an optional action on the right, then its blocks.
export function HomeSection({
  id,
  title,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-base leading-6 font-semibold text-v2-fg md:text-lg md:leading-7">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-v2-block-gap flex flex-col gap-2">{children}</div>
    </section>
  );
}

// The time chip of a tile or banner. Its state text is read by screen readers, and the live dot is never the only signal.
// Less than a day left shows a clock in the warning color. On a banner the chip sits on a blurred scrim.
export function HomeTimeChip({ chip, onMedia = false }: { chip: HomeTimeChipValue; onMedia?: boolean }) {
  const formatted = formatHomeTimeChip(chip, useSiteLanguage());
  const iconClassName = cn(
    "size-[0.8125rem] shrink-0",
    onMedia ? "text-v2-on-media" : formatted.urgent ? "text-v2-warning" : "text-v2-fg-tertiary",
  );
  return (
    <span
      className={cn(
        "inline-flex h-[1.375rem] shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap tabular-nums",
        onMedia ? "bg-v2-scrim backdrop-blur-md" : "bg-v2-inset",
        formatted.urgent && "font-semibold",
        onMedia
          ? "text-v2-on-media"
          : formatted.urgent
            ? "text-v2-warning"
            : formatted.live
              ? "text-v2-fg"
              : "text-v2-fg-secondary",
      )}
    >
      {formatted.urgent ? (
        <ClockIcon aria-hidden="true" className={iconClassName} />
      ) : formatted.live ? (
        <LiveDot />
      ) : (
        <CalendarDaysIcon aria-hidden="true" className={iconClassName} />
      )}
      {formatted.srPrefix ? <span className="sr-only">{formatted.srPrefix}</span> : null}
      {formatted.text}
    </span>
  );
}

// The label row of a tile: the kind label, then the chip at the right. When both do not fit on one line, the chip moves
// to the next line and the label stays whole.
export function HomeTileLabelRow({
  label,
  icon,
  chip,
}: {
  label: string;
  icon?: ReactNode;
  chip?: HomeTimeChipValue | null;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
      <p className="flex max-w-full shrink-0 items-center gap-1.5 text-xs leading-[1.375rem] text-v2-fg-tertiary">
        {icon}
        <span className="truncate">{label}</span>
      </p>
      {chip ? <HomeTimeChip chip={chip} /> : null}
    </div>
  );
}

// The shared tile shape: the label row, then the name and the detail line. A tile without content shows `status` (an
// empty line or a failure) in place of the name.
export function HomeTile({
  label,
  icon,
  chip,
  name,
  detail,
  status,
  className,
}: {
  label: string;
  icon?: ReactNode;
  chip?: HomeTimeChipValue | null;
  name?: ReactNode;
  detail?: ReactNode;
  status?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-lg bg-v2-surface p-v2-block-p", className)}>
      <HomeTileLabelRow label={label} icon={icon} chip={chip} />
      {status ?? (
        <div className={cn("text-base leading-6 font-semibold break-keep text-v2-fg", homeCompactTileName)}>{name}</div>
      )}
      {detail ? <div className="text-xs text-v2-fg-secondary">{detail}</div> : null}
    </div>
  );
}

// The empty line inside a tile.
export function HomeTileEmpty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-v2-fg-tertiary">{children}</p>;
}

// A successful empty result. Its copy is shown as given, and the screen never fills the gap with another item.
export function HomeEmpty({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("flex items-center rounded-lg bg-v2-surface p-v2-block-p text-sm text-v2-fg-tertiary", className)}
    >
      {children}
    </div>
  );
}
