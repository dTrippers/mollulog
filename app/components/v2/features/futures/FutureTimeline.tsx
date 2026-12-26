import {
  CheckCircleIcon as CheckCircleSolidIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeSlashIcon,
  InformationCircleIcon,
  MapIcon,
  PencilSquareIcon,
  RectangleStackIcon,
  Squares2X2Icon,
  StarIcon,
} from "@heroicons/react/16/solid";
import { ClockIcon } from "@heroicons/react/24/outline";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { FutureContentGroup } from "~/domain/futures/content-timeline-grouping";
import {
  type FutureSpecialCase,
  formatContentPeriod,
  getCautionText,
  getDayDividerParts,
  getFutureSpecialCases,
  getRemainingTime,
  groupRecruitmentsByPeriod,
  isOngoingFutureContent,
  selectFutureMediaSource,
} from "~/domain/futures/futures-view-model";
import {
  getFreeRecruitmentNotice,
  getPickupUnavailableNotice,
  isPickupUnavailableRecruitment,
  RECRUITMENT_STACK_GUIDE_ANCHOR,
  RECRUITMENT_STACK_GUIDE_EVENT_UID,
} from "~/domain/recruitment-notice";
import { formatInstant, formatInstantDateKey, isInstantAfter, type UtcIsoString } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { attackTypeColor, defenseTypeColor } from "~/locales/ko";
import { messages as futuresMessages } from "~/messages/futures/futures";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { v2FocusRing } from "../../layout/styles";
import { Button } from "../../primitives/Button";
import { HintChip } from "../../primitives/HintChip";
import { hasVariantName, recruitmentSlotWidth, StudentSlot } from "../students/StudentSlot";
import { StudentThumbList } from "../students/StudentThumbList";
import { ContentMedia } from "./ContentMedia";
import { ContentName, ContentNameWithIcon } from "./ContentName";
import { FeatureBanner } from "./FeatureBanner";
import { ContentHighlightOverlay } from "./FeaturedContentBanner";
import { getFutureMediaTypeLabel } from "./labels";
import { OpinionRow } from "./OpinionRow";
import { RemainingLabel } from "./RemainingLabel";
import type { FutureBannerId, FutureViewContent } from "./types";

export type FutureTimelineProps = {
  groups: FutureContentGroup<FutureViewContent>[];
  now: UtcIsoString;
  timeZone: string;
  signedIn: boolean;
  revealedSpoilers: ReadonlySet<string>;
  // Null until the saved dismissals are read. No hint shows before then, so the page does not flash or shift.
  dismissedBanners: ReadonlySet<FutureBannerId> | null;
  onRevealSpoiler: (contentUid: string) => void;
  onHideSpoiler: (contentUid: string) => void;
  onDismissBanner: (bannerId: FutureBannerId) => void;
  onOpenOpinion: (contentUid: string) => void;
  onOpenContent: (contentUid: string) => void;
  highlightedContentUid?: string | null;
  highlightAnimationKey?: number;
};

// Feed of contents by date. Dates are dividers, not cards: the first group is the in-progress group. The items of one
// group join on the left media column, and the join breaks at the next divider.
export function FutureTimeline(props: FutureTimelineProps) {
  const t = futuresMessages[useSiteLanguage()];
  return (
    <div className="space-y-2">
      {props.groups.map((group) => {
        const dateKey = group.groupDate ? formatInstantDateKey(group.groupDate, props.timeZone) : "live";
        return (
          <section key={dateKey} aria-label={group.groupDate ? undefined : t.ongoing}>
            <DateDivider groupDate={group.groupDate} now={props.now} timeZone={props.timeZone} />
            <ol>
              {group.contents.map((content, index) => (
                <li key={content.uid}>
                  <TimelineItem content={content} connectsNext={index < group.contents.length - 1} {...props} />
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function DateDivider({
  groupDate,
  now,
  timeZone,
}: {
  groupDate: UtcIsoString | null;
  now: UtcIsoString;
  timeZone: string;
}) {
  const language = useSiteLanguage();
  if (groupDate === null) {
    return (
      <div className="flex items-center gap-3 pt-2 pb-3">
        <span className="shrink-0 text-xs font-semibold text-v2-live">{futuresMessages[language].ongoingMark}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-v2-inset" />
      </div>
    );
  }
  const parts = getDayDividerParts(groupDate, now, timeZone, language);
  return (
    <div className="flex items-center gap-3 pt-2 pb-3">
      <p className="flex shrink-0 items-baseline gap-2 text-xs text-v2-fg">
        <span className="font-semibold tabular-nums">{parts.dateText}</span>
        <span className="text-xs text-v2-fg-tertiary tabular-nums">{parts.relativeText}</span>
      </p>
      <span aria-hidden="true" className="h-px flex-1 bg-v2-inset" />
    </div>
  );
}

function TimelineItem({
  content,
  connectsNext,
  now,
  timeZone,
  signedIn,
  revealedSpoilers,
  dismissedBanners,
  onRevealSpoiler,
  onHideSpoiler,
  onDismissBanner,
  onOpenOpinion,
  onOpenContent,
  highlightedContentUid,
  highlightAnimationKey = 0,
}: { content: FutureViewContent; connectsNext: boolean } & FutureTimelineProps) {
  const [openStudentKey, setOpenStudentKey] = useState<string | null>(null);
  const language = useSiteLanguage();
  const t = futuresMessages[language];
  const revealed = revealedSpoilers.has(content.uid);
  const hidden = content.isSpoiler && !revealed;
  const isRaid = content.raid !== null;
  const linkable = content.linkable && !hidden;
  const ongoing = isOngoingFutureContent(content.since, content.until, now);
  const remaining =
    ongoing && content.until && !content.endless ? getRemainingTime(content.until, now, timeZone) : null;
  const specialCases = getFutureSpecialCases({
    contentType: content.contentType,
    tags: content.tags,
    recruitments: content.students,
    recruitmentPeriod: content.recruitmentPeriod,
    since: content.since,
    until: content.until,
    endless: content.endless,
    now,
    timeZone,
    language,
  });
  const typeLabel = getFutureMediaTypeLabel(content, language);
  const cautionText =
    specialCases
      .map((specialCase) => getCautionText(specialCase, language))
      .find((label): label is string => label !== null) ?? null;
  const mediaSource = selectFutureMediaSource({
    hidden,
    isRaid,
    boss: content.raid?.boss ?? null,
    eventImage: content.eventImage,
  });
  const studentAnalysisKey = content.studentAnalysisFavoriteKey;
  const pendingKey = content.pendingFavoriteKey;
  const bannerShown = (bannerId: FutureBannerId) => dismissedBanners !== null && !dismissedBanners.has(bannerId);
  const studentAnalysisBanner = !hidden && studentAnalysisKey && bannerShown("student-analysis");
  const pendingBanner = !hidden && pendingKey && bannerShown("pending-student-favorite");
  // The event overview explains this event's free recruits and stack while the free recruits can still be used.
  const stackGuideBanner =
    linkable &&
    content.uid === RECRUITMENT_STACK_GUIDE_EVENT_UID &&
    specialCases.some((specialCase) => specialCase.kind === "perk-free");

  const title = hidden ? null : linkable ? (
    <Link
      to={content.link}
      state={content.navigationState}
      prefetch="intent"
      className={cn(
        "group block text-base font-semibold whitespace-pre-line text-v2-fg underline decoration-transparent hover:decoration-current v2-interaction-transition",
        v2FocusRing,
      )}
      {...getV2LinkTransitionProps("forward", () => onOpenContent(content.uid))}
    >
      <ContentNameWithIcon name={content.name} segments={content.nameSegments}>
        <ChevronRightIcon aria-hidden="true" className="ml-1 inline-block size-4 align-middle text-v2-fg-tertiary" />
      </ContentNameWithIcon>
    </Link>
  ) : (
    <p className="text-base font-semibold whitespace-pre-line text-v2-fg">
      <ContentName name={content.name} segments={content.nameSegments} />
    </p>
  );

  return (
    <article
      data-futures-content-uid={content.uid}
      tabIndex={-1}
      className="v2-featured-target relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 pb-7 md:grid-cols-[2.75rem_minmax(0,1fr)] md:gap-x-4 lg:grid-cols-[3rem_minmax(0,1fr)]"
    >
      {connectsNext ? (
        <span
          aria-hidden="true"
          className="absolute top-12 -bottom-5 left-5 w-px bg-v2-divider md:left-[1.375rem] lg:left-6"
        />
      ) : null}
      <div className="relative z-10">
        <ContentMedia source={mediaSource} contentType={content.contentType} typeLabel={typeLabel} size="timeline" />
      </div>

      <div className="min-w-0 space-y-2">
        {hidden ? (
          <div className="space-y-1">
            <p className="text-base font-semibold text-v2-fg">{t.spoilerNotice}</p>
            <Button variant="secondary" onClick={() => onRevealSpoiler(content.uid)}>
              <EyeIcon className="size-4" aria-hidden="true" />
              {t.showContent}
            </Button>
          </div>
        ) : (
          title
        )}

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-v2-fg-secondary [&:lang(en)]:gap-x-4 [&:lang(en)]:overflow-clip">
          <span>{typeLabel}</span>
          <MetaSeparatorAnd>
            <span className="tabular-nums">
              {formatContentPeriod({
                since: content.since,
                until: content.until,
                endless: content.endless,
                contentType: content.contentType,
                timeZone,
                language,
              })}
            </span>
          </MetaSeparatorAnd>
          {remaining ? (
            <MetaSeparatorAnd>
              <RemainingLabel remaining={remaining} />
            </MetaSeparatorAnd>
          ) : null}
          {content.minigameType ? <MinigameMark minigameType={content.minigameType} /> : null}
          {content.confirmed && isInstantAfter(content.since, now) ? (
            <MetaSeparatorAnd>
              <span className="inline-flex items-center gap-1 font-semibold text-v2-success">
                <CheckCircleSolidIcon className="size-3.5" aria-hidden="true" />
                {t.confirmed}
              </span>
            </MetaSeparatorAnd>
          ) : null}
          {content.tags.includes("shop") ? <MetaSeparatorAnd>{t.eventShop}</MetaSeparatorAnd> : null}
          {specialCases.map((specialCase) => (
            <SpecialCaseChip key={specialCase.kind} specialCase={specialCase} />
          ))}
        </div>

        {isRaid && !hidden && content.raid ? <RaidSummary raid={content.raid} /> : null}

        {revealed && content.isSpoiler ? (
          <Button variant="text" size="sm" onClick={() => onHideSpoiler(content.uid)}>
            <EyeSlashIcon className="size-4" aria-hidden="true" />
            {t.hideAgain}
          </Button>
        ) : null}

        {hidden ? null : (
          <>
            {cautionText ? (
              <p className="inline-flex items-center gap-1 text-xs font-semibold text-v2-warning">
                <ClockIcon className="size-3.5" aria-hidden="true" />
                {cautionText}
              </p>
            ) : null}
            <FutureStudents
              content={content}
              timeZone={timeZone}
              signedIn={signedIn}
              openKey={openStudentKey}
              onOpenKeyChange={setOpenStudentKey}
            />
            {stackGuideBanner ? (
              <Link
                to={`${content.link}#${RECRUITMENT_STACK_GUIDE_ANCHOR}`}
                state={content.navigationState}
                prefetch="intent"
                className={cn(
                  "group flex w-fit max-w-[40rem] items-center gap-2 rounded-lg bg-v2-accent-subtle py-2 pr-2 pl-2.5 text-xs leading-4 text-v2-fg",
                  v2FocusRing,
                )}
                {...getV2LinkTransitionProps("forward", () => onOpenContent(content.uid))}
              >
                <InformationCircleIcon className="size-4 shrink-0 text-v2-accent" aria-hidden="true" />
                <span className="min-w-0 font-medium break-keep">{t.stackGuide}</span>
                <span className="inline-flex shrink-0 items-center font-semibold whitespace-nowrap text-v2-accent underline decoration-transparent group-hover:decoration-current v2-interaction-transition">
                  {t.openGuide}
                  <ChevronRightIcon className="size-3.5" aria-hidden="true" />
                </span>
              </Link>
            ) : null}
            {studentAnalysisBanner || pendingBanner ? (
              <div className="space-y-2">
                {studentAnalysisBanner ? (
                  <FeatureBanner
                    message={t.analysisHint}
                    actionLabel={t.check}
                    onAction={() => setOpenStudentKey(studentAnalysisKey)}
                    onDismiss={() => onDismissBanner("student-analysis")}
                  />
                ) : null}
                {pendingBanner ? (
                  <FeatureBanner
                    message={t.pendingHint}
                    actionLabel={t.check}
                    onAction={() => setOpenStudentKey(pendingKey)}
                    onDismiss={() => onDismissBanner("pending-student-favorite")}
                  />
                ) : null}
              </div>
            ) : null}
            {content.resultEditLink ? (
              <Link
                to={content.resultEditLink}
                prefetch="intent"
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg v2-interaction-transition",
                  v2FocusRing,
                )}
                {...getV2LinkTransitionProps("forward")}
              >
                <PencilSquareIcon className="size-4" aria-hidden="true" />
                {t.enterResult}
              </Link>
            ) : null}
          </>
        )}
        {content.opinion ? <OpinionRow opinion={content.opinion} onOpen={() => onOpenOpinion(content.uid)} /> : null}
      </div>
      {highlightedContentUid === content.uid && highlightAnimationKey > 0 ? (
        <ContentHighlightOverlay animationKey={highlightAnimationKey} />
      ) : null}
    </article>
  );
}

function MetaSeparatorAnd({ children }: { children: ReactNode }) {
  // Keep the dot in the gap before its item. The row clips it at a line break.
  if (useSiteLanguage() === "en") {
    return (
      <span className="relative inline-flex items-center">
        <span aria-hidden="true" className="absolute -left-2.5 text-v2-fg-disabled">
          ·
        </span>
        {children}
      </span>
    );
  }
  return (
    <>
      <span aria-hidden="true" className="text-v2-fg-disabled">
        ·
      </span>
      {children}
    </>
  );
}

function MinigameMark({ minigameType }: { minigameType: string }) {
  const label = gameTerms[useSiteLanguage()].minigameType[minigameType] ?? null;
  if (label === null) {
    return null;
  }
  const Icon =
    minigameType === "treasure_hunt" ? Squares2X2Icon : minigameType === "road_puzzle" ? MapIcon : RectangleStackIcon;
  return (
    <MetaSeparatorAnd>
      <span className="inline-flex items-center gap-1">
        <Icon className="size-3.5 text-v2-fg-tertiary" aria-hidden="true" />
        {label}
      </span>
    </MetaSeparatorAnd>
  );
}

function SpecialCaseChip({ specialCase }: { specialCase: FutureSpecialCase }) {
  const language = useSiteLanguage();
  if (specialCase.kind === "perk-free") {
    return (
      <MetaSeparatorAnd>
        <span className="inline-flex items-center gap-1 font-semibold text-v2-perk">
          <StarIcon className="size-3.5" aria-hidden="true" />
          {futuresMessages[language].freePulls({ count: specialCase.freePulls })}
        </span>
        <HintChip {...getFreeRecruitmentNotice(specialCase.freePulls, language)} />
      </MetaSeparatorAnd>
    );
  }
  // Caution notes are shown as their own row under the meta line.
  return null;
}

// Terrain, attack, and defense of a raid. The home raid tiles and the timeline share it. A null terrain (a joint firing
// drill whose terrain BAQL does not know yet) is left out.
export function RaidSummary({
  raid,
}: {
  raid: Pick<NonNullable<FutureViewContent["raid"]>, "attackType" | "defenseTypes"> & {
    terrain: NonNullable<FutureViewContent["raid"]>["terrain"] | null;
  };
}) {
  const terms = gameTerms[useSiteLanguage()];
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-v2-fg-secondary">
      {raid.terrain ? <span>{terms.terrain[raid.terrain]}</span> : null}
      {raid.attackType ? (
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-3 w-0.5 rounded-full bg-v2-attr-${attackTypeColor[raid.attackType]}`}
          />
          {terms.attackType[raid.attackType]}
        </span>
      ) : null}
      {raid.defenseTypes.map((defense) => (
        <span key={defense.defenseType} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-3 w-0.5 rounded-full bg-v2-attr-${defenseTypeColor[defense.defenseType]}`}
          />
          {terms.defenseType[defense.defenseType]}
          {defense.difficulty ? (
            <span className="text-v2-fg-tertiary">{terms.difficulty[defense.difficulty as keyof typeof terms.difficulty] ?? defense.difficulty}</span>
          ) : null}
        </span>
      ))}
    </p>
  );
}

function FutureStudents({
  content,
  timeZone,
  signedIn,
  openKey,
  onOpenKeyChange,
}: {
  content: FutureViewContent;
  timeZone: string;
  signedIn: boolean;
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
}) {
  const t = futuresMessages[useSiteLanguage()];
  const fesRestriction = content.contentType === "fes";
  return (
    <div className="space-y-3">
      {fesRestriction ? (
        <p className="inline-flex items-center gap-1 text-xs font-semibold text-v2-warning">
          <ClockIcon className="size-3.5" aria-hidden="true" />
          {t.fesRestriction}
        </p>
      ) : null}
      {!fesRestriction && content.students.length > 0 ? (
        <RecruitmentStudents
          entries={content.students}
          timeZone={timeZone}
          signedIn={signedIn}
          openKey={openKey}
          onOpenKeyChange={onOpenKeyChange}
        />
      ) : null}
    </div>
  );
}

function RecruitmentStudents({
  entries,
  timeZone,
  signedIn,
  openKey,
  onOpenKeyChange,
}: {
  entries: FutureViewContent["students"];
  timeZone: string;
  signedIn: boolean;
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
}) {
  const t = futuresMessages[useSiteLanguage()];
  const periodGroups = groupRecruitmentsByPeriod(entries, timeZone);
  const showPeriodHeaders = periodGroups.length >= 2;
  return (
    <div className="space-y-3">
      {periodGroups.map((periodGroup) => {
        const pickups = periodGroup.recruitments.filter((entry) => entry.pickup);
        const others = periodGroup.recruitments.filter((entry) => !entry.pickup);
        const sinceText = formatInstant(periodGroup.since, { timeZone, format: "MM/DD" });
        return (
          <div key={periodGroup.key} className="space-y-2">
            {showPeriodHeaders ? (
              <p className="text-xs font-semibold text-v2-fg-tertiary tabular-nums">
                {`${sinceText} ~ ${
                  periodGroup.until ? formatInstant(periodGroup.until, { timeZone, format: "MM/DD" }) : t.undecided
                }`}
              </p>
            ) : null}
            <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
              {pickups.length > 0 ? (
                <StudentBlock
                  label={others.length > 0 ? t.pickupTargets : null}
                  entries={pickups}
                  signedIn={signedIn}
                  openKey={openKey}
                  onOpenKeyChange={onOpenKeyChange}
                />
              ) : null}
              {others.length > 0 ? (
                <StudentBlock
                  label={pickups.length > 0 ? t.pickupOthers : null}
                  showPickupUnavailableNotice={others.some(isPickupUnavailableRecruitment)}
                  entries={others}
                  signedIn={signedIn}
                  openKey={openKey}
                  onOpenKeyChange={onOpenKeyChange}
                />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StudentBlock({
  label,
  showPickupUnavailableNotice = false,
  entries,
  signedIn,
  openKey,
  onOpenKeyChange,
}: {
  label: string | null;
  showPickupUnavailableNotice?: boolean;
  entries: FutureViewContent["students"];
  signedIn: boolean;
  openKey: string | null;
  onOpenKeyChange: (key: string | null) => void;
}) {
  const language = useSiteLanguage();
  const reserveVariantLine = hasVariantName(entries);
  return (
    <div className="space-y-2">
      {label || showPickupUnavailableNotice ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {label ? <p className="text-xs text-v2-fg-tertiary">{label}</p> : null}
          {showPickupUnavailableNotice ? <HintChip {...getPickupUnavailableNotice(language)} /> : null}
        </div>
      ) : null}
      <StudentThumbList className={recruitmentSlotWidth(entries)}>
        {entries.map((entry) => (
          <li key={entry.entryKey} className="shrink-0">
            <StudentSlot
              entry={entry}
              signedIn={signedIn}
              open={openKey === entry.entryKey}
              onOpenChange={(open) => onOpenKeyChange(open ? entry.entryKey : null)}
              reserveVariantLine={reserveVariantLine}
            />
          </li>
        ))}
      </StudentThumbList>
    </div>
  );
}
