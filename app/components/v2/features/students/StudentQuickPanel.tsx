import { ChevronRightIcon } from "@heroicons/react/16/solid";
import {
  CheckCircleIcon,
  IdentificationIcon,
  HeartIcon as OutlineHeartIcon,
  PencilSquareIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { HeartIcon as SolidHeartIcon } from "@heroicons/react/24/solid";
import type { ReactNode, RefObject } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatThousands } from "~/domain/futures/futures-view-model";
import type { Attack, Defense } from "~/graphql/graphql";
import type { GameTextLanguage } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages as quickPanelMessages } from "~/messages/students/quick-panel";
import type { Role } from "~/models/content.d";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { useV2Page } from "../../layout/V2Page";
import { Popover } from "../../primitives/Popover";
import { Sheet } from "../../primitives/Sheet";
import { AronaGradientMark } from "../ai/AronaMark";
import { AttributeStripes } from "./AttributeStripes";
import type { FutureStudentEntry } from "./types";

export const studentQuickPanelRowClassName = cn(
  "flex min-h-v2-row-min w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm text-v2-fg hover:bg-v2-hover disabled:cursor-not-allowed disabled:text-v2-fg-disabled v2-interaction-transition",
  v2FocusRing,
);

type StudentQuickPanelFrameProps = {
  name: string;
  variant?: string | null;
  // The language of the name and variant, when it is not the language of the page.
  nameLanguage?: GameTextLanguage;
  attackType?: Attack | null;
  defenseType?: Defense | null;
  role?: Role | null;
  detailHref: string | null;
  statusNote?: string | null;
  leadingRows?: ReactNode;
  footer?: ReactNode;
  showHeader: boolean;
  onNavigate?: () => void;
  children?: ReactNode;
};

// Shared body layout for every student quick panel: name and attributes in the header (omitted in Sheet, which renders
// them in its own header), optional leading rows, the student detail link, a divider when extra actions follow, and the
// action rows.
function StudentQuickPanelFrame({
  name,
  variant = null,
  nameLanguage,
  attackType,
  defenseType,
  role,
  detailHref,
  statusNote,
  leadingRows,
  footer,
  showHeader,
  onNavigate,
  children,
}: StudentQuickPanelFrameProps) {
  const t = quickPanelMessages[useSiteLanguage()];
  const fullName = variant ? t.fullName({ name, variant }) : name;
  const hasHeader = showHeader || Boolean(statusNote);
  return (
    <div className="space-y-2">
      {hasHeader ? (
        <div>
          {showHeader ? (
            <p className="text-sm font-semibold text-v2-fg" lang={nameLanguage}>
              {fullName}
            </p>
          ) : null}
          {statusNote ? <p className="text-xs text-v2-fg-tertiary">{statusNote}</p> : null}
          {showHeader ? (
            <AttributeStripes className="mt-1" attackType={attackType} defenseType={defenseType} role={role} />
          ) : null}
        </div>
      ) : null}
      <div className="-mx-2 space-y-0.5">
        {leadingRows}
        {detailHref ? (
          <Link
            to={detailHref}
            prefetch="intent"
            className={studentQuickPanelRowClassName}
            {...getV2LinkTransitionProps("forward", onNavigate)}
          >
            <IdentificationIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
            <span className="min-w-0 flex-1 [&:lang(en)]:text-balance">{t.profile}</span>
            <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          </Link>
        ) : null}
        {detailHref && children ? (
          <div aria-hidden="true" className="mx-2 my-1 border-t border-v2-popover-divider" />
        ) : null}
        {children}
      </div>
      {footer}
    </div>
  );
}

// Responsive quick panel for a student thumbnail: a w-72 popover on side-by-side layouts and a bottom sheet on stacked
// layouts, matching /futures across every screen that opens a student quick panel.
export function StudentQuickPanel({
  open,
  onClose,
  returnFocusRef,
  anchorRef,
  name,
  variant = null,
  nameLanguage,
  attackType,
  defenseType,
  role,
  detailHref,
  statusNote,
  leadingRows,
  footer,
  onSheetExited,
  children,
}: Omit<StudentQuickPanelFrameProps, "showHeader" | "onNavigate"> & {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  anchorRef?: RefObject<HTMLElement | null>;
  onSheetExited?: () => void;
}) {
  const t = quickPanelMessages[useSiteLanguage()];
  const { stacked } = useV2Page();
  const fullName = variant ? t.fullName({ name, variant }) : name;
  const hasAttributes = Boolean(attackType || defenseType || role);
  const panelOpen = open && !stacked;
  const sheetOpen = open && stacked;

  return (
    <>
      <Popover
        open={panelOpen}
        label={t.panelLabel({ name })}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
        anchorRef={anchorRef}
        className="w-72"
      >
        <StudentQuickPanelFrame
          name={name}
          variant={variant}
          nameLanguage={nameLanguage}
          attackType={attackType}
          defenseType={defenseType}
          role={role}
          detailHref={detailHref}
          statusNote={statusNote}
          leadingRows={leadingRows}
          footer={footer}
          showHeader
          onNavigate={onClose}
        >
          {children}
        </StudentQuickPanelFrame>
      </Popover>
      <Sheet
        open={sheetOpen}
        title={nameLanguage ? <span lang={nameLanguage}>{fullName}</span> : fullName}
        description={
          hasAttributes ? (
            <AttributeStripes className="mt-1" attackType={attackType} defenseType={defenseType} role={role} />
          ) : undefined
        }
        onClose={onClose}
        onExited={onSheetExited}
      >
        <StudentQuickPanelFrame
          name={name}
          variant={variant}
          attackType={attackType}
          defenseType={defenseType}
          role={role}
          detailHref={detailHref}
          statusNote={statusNote}
          leadingRows={leadingRows}
          footer={footer}
          showHeader={false}
          onNavigate={onClose}
        >
          {children}
        </StudentQuickPanelFrame>
      </Sheet>
    </>
  );
}

// Quick panel content for one student on /futures. Rows: the 모집 추천 link of a recommended student, the detail link,
// favorite, completion, and the result edit link. The action rows wait for the viewer's own state. Guests get a sign-in
// note, and their actions open the sign-in flow.
export function StudentQuickPanelBody({
  entry,
  name,
  variant,
  signedIn,
  detailHref,
  showHeader,
}: {
  entry: FutureStudentEntry;
  name: string;
  variant: string | null;
  signedIn: boolean;
  detailHref: string | null;
  showHeader: boolean;
}) {
  const language = useSiteLanguage();
  const t = quickPanelMessages[language];
  // Own-state actions wait for the viewer's own state, and stay off when it failed to load.
  const pending = entry.viewerPending || entry.viewerUnavailable;
  const favoriteLabel = entry.favorited ? t.removeFavorite : t.addFavorite;
  const FavoriteIcon = entry.favorited ? SolidHeartIcon : OutlineHeartIcon;
  const completeLabel = entry.completed ? t.deleteRecord : t.markRecruited;
  return (
    <StudentQuickPanelFrame
      name={name}
      variant={variant}
      nameLanguage={entry.studentNameLanguage}
      attackType={entry.attackType}
      defenseType={entry.defenseType}
      role={entry.role}
      detailHref={detailHref}
      statusNote={entry.studentUid === null ? t.preparing : null}
      showHeader={showHeader}
      leadingRows={
        entry.aiRecommended ? (
          <Link
            to="/ai/recruit"
            prefetch="intent"
            className={cn(studentQuickPanelRowClassName, "items-start py-2")}
            {...getV2LinkTransitionProps("forward")}
          >
            <AronaGradientMark className="mt-0.5 size-4" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t.aiTitle}</span>
              <span className="mt-0.5 block text-xs break-keep text-v2-fg-tertiary">{t.aiDescription}</span>
            </span>
            <ChevronRightIcon className="mt-0.5 size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          </Link>
        ) : null
      }
      footer={!signedIn ? <p className="px-2 pt-1 text-xs text-v2-fg-tertiary">{t.signInNote}</p> : null}
    >
      <button
        type="button"
        className={studentQuickPanelRowClassName}
        disabled={pending}
        onClick={() => entry.onToggleFavorite(!entry.favorited)}
      >
        <FavoriteIcon
          className={cn("size-4 shrink-0", entry.favorited && !pending ? "text-v2-favorite" : "text-v2-fg-tertiary")}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">{favoriteLabel}</span>
        {entry.favoritedCount === null ? null : (
          <span className="shrink-0 text-xs text-v2-fg-secondary tabular-nums">
            {t.favoritedCount({ count: formatThousands(entry.favoritedCount), people: entry.favoritedCount })}
          </span>
        )}
      </button>
      {entry.canComplete && entry.studentUid ? (
        <button
          type="button"
          className={studentQuickPanelRowClassName}
          disabled={pending}
          onClick={() => entry.onToggleComplete(!entry.completed)}
        >
          {entry.completed && !pending ? (
            <XCircleIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          ) : (
            <CheckCircleIcon className="size-4 shrink-0 text-v2-success" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">{completeLabel}</span>
        </button>
      ) : null}
      {entry.resultEditLink ? (
        <Link
          to={entry.resultEditLink}
          prefetch="intent"
          className={studentQuickPanelRowClassName}
          {...getV2LinkTransitionProps("forward")}
        >
          <PencilSquareIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          <span className="min-w-0 flex-1">{t.enterResult}</span>
          <ChevronRightIcon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        </Link>
      ) : null}
    </StudentQuickPanelFrame>
  );
}
