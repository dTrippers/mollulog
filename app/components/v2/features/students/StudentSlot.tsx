import { useRef } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getFavoriteLabelState, isNewRecruitment } from "~/domain/futures/futures-view-model";
import { messages as quickPanelMessages } from "~/messages/students/quick-panel";
import { useV2Page } from "../../layout/V2Page";
import { Popover } from "../../primitives/Popover";
import { Sheet } from "../../primitives/Sheet";
import { AttributeStripes } from "./AttributeStripes";
import { StudentQuickPanelBody } from "./StudentQuickPanel";
import { StudentThumb } from "./StudentThumb";
import { splitVisibleStudentName } from "./split-student-name";
import type { FutureStudentEntry } from "./types";

// Whether any student in one list shows a variant, so the students without one keep the variant line and their AI marks
// line up.
export function hasVariantName(entries: FutureStudentEntry[]): boolean {
  return entries.some((entry) => splitVisibleStudentName(entry.studentName).variant !== null);
}

// The whole wrapping list shares one width. Recollection needs 72px everywhere,
// Fest Rerun needs it only below sm, where a normal slot is 56px.
export function recruitmentSlotWidth(entries: FutureStudentEntry[]) {
  if (entries.some(({ recruitmentType }) => recruitmentType === "recollect")) {
    return "[&:lang(en)]:[--recruitment-slot:4.5rem]";
  }
  if (entries.some(({ recruitmentType, rerun }) => recruitmentType === "fes" && rerun)) {
    return "max-sm:[&:lang(en)]:[--recruitment-slot:4.5rem]";
  }
  return undefined;
}

// One student thumbnail with its quick panel. On side-by-side it opens a popover anchored to the thumbnail. On stacked
// it opens a sheet.
export function StudentSlot({
  entry,
  signedIn,
  open,
  onOpenChange,
  large = false,
  reserveVariantLine = false,
}: {
  entry: FutureStudentEntry;
  signedIn: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // The home's larger portrait. The default keeps the 1.x-sized thumbnail used by /futures.
  large?: boolean;
  // Another student in the same list shows a variant.
  reserveVariantLine?: boolean;
}) {
  const { stacked } = useV2Page();
  const language = useSiteLanguage();
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The whole slot, thumbnail and name, is the popover's anchor. The trigger alone is kept for focus return.
  const slotRef = useRef<HTMLDivElement>(null);
  // Set when a sheet closes for the sign-in prompt, so its exit leaves focus with the prompt.
  const skipSheetFocusReturnRef = useRef(false);
  const { name, variant } = splitVisibleStudentName(entry.studentName);
  const fullName = variant ? quickPanelMessages[language].fullName({ name, variant }) : name;
  // Own state is not read while it is pending, so the label shows the public count alone.
  const ownStateKnown = signedIn && !entry.viewerPending && !entry.viewerUnavailable;
  const favorite = getFavoriteLabelState({
    count: entry.favoritedCount,
    favorited: entry.favorited && ownStateKnown,
    completed: entry.completed && ownStateKnown,
    signedIn: ownStateKnown,
    language,
  });
  const panelOpen = open && !stacked;
  const sheetOpen = open && stacked;
  const detailHref = entry.studentUid ? `/students/${entry.studentUid}` : null;
  // The sheet shows the attributes under its title, so they stay outside the scrolling body.
  const hasAttributes = Boolean(entry.attackType || entry.defenseType || entry.role);
  // A guest's favorite or completion opens the sign-in prompt. The panel closes first, so the prompt is not shown beside an
  // open panel. A popover does not return focus on a plain close, and a sheet's exit skips the focus return to the thumbnail.
  const closeForSignIn = () => {
    if (stacked) {
      skipSheetFocusReturnRef.current = true;
    }
    onOpenChange(false);
  };
  const panelEntry: FutureStudentEntry = signedIn
    ? entry
    : {
        ...entry,
        onToggleFavorite: (favorited) => {
          closeForSignIn();
          entry.onToggleFavorite(favorited);
        },
        onToggleComplete: (completed) => {
          closeForSignIn();
          entry.onToggleComplete(completed);
        },
      };

  return (
    <div ref={slotRef} className="relative">
      <StudentThumb
        ref={triggerRef}
        studentUid={entry.studentUid}
        name={name}
        variant={variant}
        nameLanguage={entry.studentNameLanguage}
        recruitmentLabel={entry.recruitmentLabel}
        isNew={isNewRecruitment({ recruitmentType: entry.recruitmentType, rerun: entry.rerun })}
        favorite={favorite}
        personalStatePending={entry.viewerPending}
        aiRecommended={entry.aiRecommended}
        reserveVariantLine={reserveVariantLine}
        expanded={panelOpen}
        large={large}
        onOpen={() => onOpenChange(true)}
      />
      <Popover
        open={panelOpen}
        label={quickPanelMessages[language].panelLabel({ name })}
        onClose={() => onOpenChange(false)}
        returnFocusRef={triggerRef}
        anchorRef={slotRef}
        className={language === "en" ? "w-80" : "w-72"}
      >
        <StudentQuickPanelBody
          entry={panelEntry}
          name={name}
          variant={variant}
          signedIn={signedIn}
          detailHref={detailHref}
          showHeader
        />
      </Popover>
      <Sheet
        open={sheetOpen}
        title={entry.studentNameLanguage ? <span lang={entry.studentNameLanguage}>{fullName}</span> : fullName}
        description={
          hasAttributes ? (
            <AttributeStripes
              className="mt-1"
              attackType={entry.attackType}
              defenseType={entry.defenseType}
              role={entry.role}
            />
          ) : undefined
        }
        onClose={() => onOpenChange(false)}
        onExited={() => {
          const trigger = triggerRef.current;
          if (!skipSheetFocusReturnRef.current) {
            trigger?.focus({ preventScroll: true });
            return;
          }
          skipSheetFocusReturnRef.current = false;
          // The dialog restores focus to the thumbnail while it unmounts. Blur it after that, so the prompt keeps focus.
          setTimeout(() => {
            if (trigger && document.activeElement === trigger) {
              trigger.blur();
            }
          }, 0);
        }}
      >
        <StudentQuickPanelBody
          entry={panelEntry}
          name={name}
          variant={variant}
          signedIn={signedIn}
          detailHref={detailHref}
          showHeader={false}
        />
      </Sheet>
    </div>
  );
}
