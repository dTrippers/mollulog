import { CheckIcon } from "@heroicons/react/16/solid";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  countRecruitedClubStudents,
  formatEpisodeCount,
  type GroupStoryListItem,
  getGroupStoryUnlockStatus,
} from "~/domain/story";
import type { UtcIsoString } from "~/lib/date-time";
import { gameTextLang, gameTextValue } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages as storyMessages } from "~/messages/story/story";

import { StoryDateCell, StoryGameName, StoryName } from "./StoryParts";

// One group story in its own surface block: the title and episodes with the date flush right, then the unlock condition
// and the club's students. On a wide row the condition sits in the name column; on a narrow row it takes the full width
// under the title and date.

const pillClassName =
  "inline-flex h-5 shrink-0 items-center gap-0.5 rounded-sm px-1.5 text-xs font-semibold whitespace-nowrap";

export function GroupStoryBlock({
  story,
  recordsLoaded,
  now,
}: {
  story: GroupStoryListItem;
  /** Whether the signed-in Sensei's recruitment records were read; without them no student is marked. */
  recordsLoaded: boolean;
  now: UtcIsoString;
}) {
  const language = useSiteLanguage();
  const t = storyMessages[language];
  const status = recordsLoaded
    ? getGroupStoryUnlockStatus(story.unlockStudentCount, countRecruitedClubStudents(story.students))
    : null;
  return (
    <div className="rounded-lg bg-v2-surface p-2">
      <div className="grid min-h-v2-row-min grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-md px-v2-row-x py-v2-row-y text-sm">
        <StoryName
          name={<StoryGameName name={story.title} className="font-semibold text-v2-fg" />}
          episodes={formatEpisodeCount(story.episodeCount, language)}
        />
        <StoryDateCell releasedAt={story.releasedAt} now={now} className="min-h-5 @min-[32rem]:pt-px" />
        <div className="col-span-2 @min-[32rem]:col-span-1 @min-[32rem]:mt-1">
          <div className="flex min-h-5 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-v2-fg-secondary">
            <span className="text-v2-fg-tertiary">{t.unlockCondition}</span>
            <span>{t.recruitAtLeast({ count: story.unlockStudentCount })}</span>
            {status?.kind === "met" ? (
              <span className={cn(pillClassName, "bg-v2-success-subtle text-v2-success")}>
                <CheckIcon className="size-3.5" aria-hidden="true" />
                {t.conditionMet}
              </span>
            ) : status?.kind === "short" ? (
              <span className={cn(pillClassName, "bg-v2-danger-subtle text-v2-danger")}>
                {t.missing({ count: status.missing })}
              </span>
            ) : null}
          </div>
          {story.students.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {story.students.map((student) => {
                const unrecruited = recordsLoaded && student.recruited === false;
                const name = student.name === null ? t.nameUnavailable : gameTextValue(student.name);
                return (
                  <RoundStudentImage
                    key={student.uid}
                    studentUid={student.uid}
                    size="sm"
                    alt={unrecruited ? t.unrecruited({ name }) : name}
                    altLang={gameTextLang(student.name)}
                    className={cn(unrecruited && "opacity-50 grayscale")}
                  />
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const SKELETON_STORIES = [
  { title: "52%", line: "64%", students: 4 },
  { title: "38%", line: "50%", students: 5 },
  { title: "64%", line: "76%", students: 6 },
  { title: "44%", line: "58%", students: 7 },
  { title: "56%", line: "70%", students: 4 },
];

export function GroupStorySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {SKELETON_STORIES.map((story, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
        <div key={index} className="rounded-lg bg-v2-surface p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 px-v2-row-x py-v2-row-y">
            <div>
              <div style={{ width: story.title }}>
                <Skeleton className="mt-0.75 h-3.5" />
              </div>
              <div style={{ width: story.line }}>
                <Skeleton className="mt-1.5 h-3" />
              </div>
              <div className="mt-2 flex gap-1">
                {Array.from({ length: story.students }, (_, studentIndex) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
                  <Skeleton key={studentIndex} className="size-6 rounded-full" />
                ))}
              </div>
            </div>
            <Skeleton className="mt-0.75 h-3.5 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
