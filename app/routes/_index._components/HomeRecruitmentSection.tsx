import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import BlurhashPlaceholder from "~/components/media/BlurhashPlaceholder";
import HaloModeNotice from "~/components/media/HaloModeNotice";
import { ContentName, ContentNameWithIcon } from "~/components/v2/features/futures/ContentName";
import { RecruitmentStudentCard } from "~/components/v2/features/students/RecruitmentStudentCard";
import { RecruitmentStudentCardRail } from "~/components/v2/features/students/RecruitmentStudentCardRail";
import StudentPortrait from "~/components/v2/features/students/StudentPortrait";
import { useHaloMode } from "~/contexts/HaloModeContext";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getHomeOngoingChip, getHomeRecruitmentKindLabel, getHomeUpcomingChip } from "~/domain/home-portal";
import { formatInstant, formatInstantDateKey, type UtcIsoString } from "~/lib/date-time";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { uploadedImageProps } from "~/models/assets";
import type { HomeRecruitmentGroup, HomeSourceResult } from "~/views/home";
import {
  HomeEmpty,
  HomeFailure,
  HomeFailureBlock,
  HomeSection,
  HomeTileLabelRow,
  homeCompactTileName,
} from "./HomePrimitives";
import type { HomeViewerState } from "./home-viewer-state";

const messages = defineMessages({
  ko: {
    recruitment: "학생 모집",
    failed: "일정을 불러오지 못했어요",
    viewerFailed: "관심 학생과 모집 기록을 불러오지 못했어요",
    none: "모집 중인 학생이 없어요",
    next: (date: string) => `다음 모집 · ${date} 시작`,
  },
  en: {
    recruitment: "Student Recruitment",
    failed: "Couldn't load the schedule",
    viewerFailed: "Couldn't load your favorite students and recruitment records",
    none: "No students are being recruited right now",
    next: (date: string) => `Next recruitment · Starts ${date}`,
  },
});

// The kind label of a group. The group carries it in Korean; English is worked out from the same recruitments.
function groupKindLabel(group: HomeRecruitmentGroup, language: SiteLanguage): string {
  return language === "ko" ? group.kindLabel : getHomeRecruitmentKindLabel(group.recruitments, language);
}

function groupChip(group: HomeRecruitmentGroup, now: UtcIsoString, timeZone: string) {
  return new Date(group.since) > new Date(now)
    ? getHomeUpcomingChip(group.since, now, timeZone)
    : getHomeOngoingChip(group.until, now, timeZone);
}

// A group without students shows its event banner in their place. The group header already names the event.
function GroupBanner({ group }: { group: HomeRecruitmentGroup }) {
  const { haloMode } = useHaloMode();
  if (!group.eventImageUrl) {
    return null;
  }
  return (
    <div className="relative aspect-[16/9] w-32 shrink-0 overflow-hidden rounded-md bg-v2-inset">
      {haloMode ? (
        <>
          <BlurhashPlaceholder blurhash={group.eventImageBlurhash} />
          <HaloModeNotice />
        </>
      ) : (
        <img
          {...uploadedImageProps(group.eventImageUrl, "128px")}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      )}
    </div>
  );
}

function NextRecruitmentPreview({ groups, timeZone }: { groups: HomeRecruitmentGroup[]; timeZone: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const firstGroup = groups[0];
  if (!firstGroup) return null;
  const nextDate = formatInstantDateKey(firstGroup.since, timeZone);
  const nextGroups = groups.filter((group) => formatInstantDateKey(group.since, timeZone) === nextDate);
  return (
    <Link
      to="/futures"
      className="flex min-w-0 items-center gap-3 rounded-lg bg-v2-surface px-3.5 py-3 hover:bg-v2-inset md:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-xs leading-4 text-v2-fg-tertiary tabular-nums">
          {t.next(formatInstant(firstGroup.since, { timeZone, format: "MM/DD" }))}
        </p>
        <ul className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-2">
          {nextGroups.map((group) => {
            // A featured student named only by name shows the unlisted portrait.
            const students = group.recruitments;
            return (
              <li key={group.groupUid} className="col-span-2 grid min-w-0 grid-cols-subgrid items-center">
                {students.length > 0 ? (
                  <div className="flex shrink-0 items-center gap-1">
                    {students.map((recruitment) => (
                      <StudentPortrait
                        key={recruitment.entryKey}
                        uid={recruitment.student?.uid ?? "unlisted"}
                        alt={recruitment.studentName}
                        lang={recruitment.studentNameLanguage}
                        className="size-8 rounded-full object-cover"
                      />
                    ))}
                  </div>
                ) : (
                  <span aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 text-sm break-keep whitespace-pre-line text-v2-fg-secondary">
                  {group.eventName ? (
                    <ContentName name={group.eventName} segments={group.eventNameSegments} />
                  ) : (
                    groupKindLabel(group, language)
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-v2-fg-tertiary" />
    </Link>
  );
}

export function HomeRecruitmentSection({
  groups,
  upcomingGroups,
  viewer,
  now,
  timeZone,
  onRetry,
}: {
  groups: HomeSourceResult<HomeRecruitmentGroup[]>;
  upcomingGroups: HomeRecruitmentGroup[];
  viewer: HomeViewerState;
  now: UtcIsoString;
  timeZone: string;
  onRetry: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  // The counts are not part of this block's failure: the students show without their counts.
  if (groups.status === "error") {
    return (
      <HomeSection id="home-recruitment" title={t.recruitment}>
        <HomeFailureBlock message={t.failed} onRetry={onRetry} />
      </HomeSection>
    );
  }

  return (
    <HomeSection id="home-recruitment" title={t.recruitment}>
      {viewer.status === "failed" ? (
        <HomeFailure
          message={t.viewerFailed}
          onRetry={onRetry}
          className="rounded-lg bg-v2-danger-subtle py-2 pr-2 pl-3"
        />
      ) : null}
      {groups.data.length === 0 ? (
        <HomeEmpty>{t.none}</HomeEmpty>
      ) : (
        // Each group is its own surface, and spacing separates the groups.
        groups.data.map((group) => {
          // A featured student named only by name shows without a student page or attributes.
          const students = group.recruitments;
          return (
            <div key={group.groupUid} className="flex flex-col gap-2.5 rounded-lg bg-v2-surface p-v2-block-p md:gap-3">
              {/* The kind label shares the first row with the chip, and the event name takes the full width below. */}
              <div className="flex min-w-0 flex-col gap-0.5">
                <HomeTileLabelRow label={groupKindLabel(group, language)} chip={groupChip(group, now, timeZone)} />
                {group.eventName ? (
                  <p
                    className={cn(
                      "text-base leading-6 font-semibold break-keep whitespace-pre-line text-v2-fg",
                      homeCompactTileName,
                    )}
                  >
                    {group.eventUid ? (
                      <Link
                        to={`/events/${group.eventUid}`}
                        className="-mx-1 rounded-md px-1 hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
                      >
                        <ContentNameWithIcon name={group.eventName} segments={group.eventNameSegments}>
                          <ChevronRightIcon
                            aria-hidden="true"
                            className="ml-0.5 inline-block size-4 align-middle text-v2-fg-tertiary"
                          />
                        </ContentNameWithIcon>
                      </Link>
                    ) : (
                      <ContentName name={group.eventName} segments={group.eventNameSegments} />
                    )}
                  </p>
                ) : null}
              </div>
              {students.length === 0 ? (
                <GroupBanner group={group} />
              ) : (
                <RecruitmentStudentCardRail fadeFrom="surface" listClassName="gap-x-3 gap-y-4">
                  {students.map((recruitment) => {
                    const key = `${group.groupUid}:${recruitment.entryKey}`;
                    return (
                      <li key={key} className="list-none">
                        <RecruitmentStudentCard
                          studentUid={recruitment.student?.uid ?? null}
                          favoriteKey={recruitment.favoriteKey}
                          studentName={recruitment.studentName}
                          nameLanguage={recruitment.studentNameLanguage}
                          label={gameTerms[language].recruitmentLabel({
                            recruitmentType: recruitment.recruitmentType,
                            rerun: recruitment.rerun,
                          })}
                          attackType={recruitment.student?.attackType}
                          defenseType={recruitment.student?.defenseType}
                          role={recruitment.student?.role}
                          tone="raised"
                          favorited={
                            viewer.status === "ready" &&
                            viewer.isFavorited(recruitment.contentUid, recruitment.favoriteKey)
                          }
                          favoritedCount={viewer.favoriteCount(recruitment.contentUid, recruitment.favoriteKey)}
                          signedIn={viewer.signedIn}
                          favoriteDisabled={viewer.signedIn && viewer.status !== "ready"}
                          onToggleFavorite={(favoriteKey, favorited) =>
                            viewer.toggleFavorite(recruitment.contentUid, favoriteKey, favorited)
                          }
                        />
                      </li>
                    );
                  })}
                </RecruitmentStudentCardRail>
              )}
            </div>
          );
        })
      )}
      {upcomingGroups.length > 0 ? <NextRecruitmentPreview groups={upcomingGroups} timeZone={timeZone} /> : null}
    </HomeSection>
  );
}
