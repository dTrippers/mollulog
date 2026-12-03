import { HeartIcon } from "@heroicons/react/16/solid";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import {
  getRelationshipStoryUnlockState,
  type RelationshipStoryUnlockState,
  type StudentRelationshipStory,
} from "~/domain/student-relationship-stories";
import { ResourceTypeEnum } from "~/graphql/graphql";

/** BAQL Currency 3, the free pyroxene a relationship story gives. */
const PYROXENE_CURRENCY_UID = "3";

const unlockStateClassNames: Record<RelationshipStoryUnlockState, string> = {
  neutral: "text-v2-fg-secondary",
  met: "font-medium text-v2-success",
  unmet: "text-v2-fg-tertiary",
};

const unlockStateSuffixes: Record<RelationshipStoryUnlockState, string> = {
  neutral: "",
  met: " 달성",
  unmet: " 필요",
};

/** The accessible name of an episode's requirement; the visible face is the relationship heart, the rank and the suffix. */
export function getRelationshipStoryUnlockLabel(favorRank: number, state: RelationshipStoryUnlockState): string {
  return `인연 랭크 ${favorRank}${unlockStateSuffixes[state]}`;
}

/**
 * The 인연 스토리 section of the student page: its episodes, or a notice when they could not be read. Hidden when the
 * student has no episodes. `stories` is null when the read failed.
 */
export function StudentRelationshipStorySection({
  stories,
  status,
  bond,
}: {
  stories: StudentRelationshipStory[] | null;
  status: "available" | "failed";
  bond: number | null;
}) {
  const failed = status === "failed" || stories === null;
  if (!failed && stories.length === 0) return null;
  return (
    <section className="mt-6" aria-labelledby="relationship-stories-title">
      <div className="mb-2 flex min-h-7 items-center">
        <h2 id="relationship-stories-title" className="text-base leading-[1.4] font-semibold text-v2-fg">
          인연 스토리
        </h2>
      </div>
      {failed ? (
        <StatusNotice className="[&>div:first-of-type]:leading-[1.43]" tone="danger">
          인연 스토리를 불러오지 못했어요.
        </StatusNotice>
      ) : (
        <StudentRelationshipStoryList stories={stories} bond={bond} />
      )}
    </section>
  );
}

/**
 * The episodes on one grid, so the unlock and reward cells keep their positions in every row. On mobile a row is its
 * title line over the three value cells; from `md` the episode, title and values share one line.
 */
export default function StudentRelationshipStoryList({
  stories,
  bond,
}: {
  stories: StudentRelationshipStory[];
  bond: number | null;
}) {
  return (
    <ul className="grid grid-cols-[max-content_max-content_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-lg bg-v2-surface p-v2-block-p text-[13px] leading-[1.43] md:grid-cols-[max-content_minmax(0,1fr)_max-content_max-content_max-content] md:gap-x-4">
      {stories.map((story) => {
        const unlockState = getRelationshipStoryUnlockState(story, bond);
        return (
          <li key={story.uid} className="col-span-full grid grid-cols-subgrid items-center gap-y-0.5">
            <div className="col-span-full flex min-w-0 items-baseline gap-2 md:contents">
              <span className="shrink-0 text-xs text-v2-fg-tertiary tabular-nums md:text-[13px]">{story.episode}화</span>
              <span className="min-w-0 text-sm font-semibold text-v2-fg">{story.title}</span>
            </div>
            <span className={`inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums ${unlockStateClassNames[unlockState]}`}>
              <span className="sr-only">{getRelationshipStoryUnlockLabel(story.favorRank, unlockState)}</span>
              <span aria-hidden="true" className="inline-flex items-center gap-0.5">
                <HeartIcon className="size-3.5 shrink-0 text-v2-relationship" />
                {`${story.favorRank}${unlockStateSuffixes[unlockState]}`}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-v2-fg-secondary tabular-nums">
              {story.pyroxeneAmount > 0 ? (
                <>
                  <ResourceThumb
                    resourceType={ResourceTypeEnum.Currency}
                    itemUid={PYROXENE_CURRENCY_UID}
                    name="청휘석"
                    size="sm"
                    bare
                    tooltip
                  />
                  {story.pyroxeneAmount.toLocaleString("ko-KR")}
                </>
              ) : null}
            </span>
            <span className="whitespace-nowrap text-v2-fg-secondary">{story.memoryLobby ? "메모리얼 로비" : null}</span>
          </li>
        );
      })}
    </ul>
  );
}
