import { CheckIcon, HeartIcon } from "@heroicons/react/16/solid";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getRelationshipStoryUnlockState,
  type RelationshipStoryUnlockState,
  type StudentRelationshipStory,
} from "~/domain/student-relationship-stories";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";

/** BAQL Currency 3, the free pyroxene a relationship story gives. */
const PYROXENE_CURRENCY_UID = "3";

/** The rank's color: dimmed while the student's relationship rank is below it. Met is marked by a check instead. */
const unlockStateClassNames: Record<RelationshipStoryUnlockState, string> = {
  neutral: "text-v2-fg-secondary",
  met: "text-v2-fg-secondary",
  unmet: "text-v2-fg-tertiary",
};

const messages = defineMessages({
  ko: {
    unlock: {
      neutral: (rank: number) => `인연 랭크 ${rank}`,
      met: (rank: number) => `인연 랭크 ${rank} 달성`,
      unmet: (rank: number) => `인연 랭크 ${rank} 필요`,
    },
    title: "인연 스토리",
    failed: "인연 스토리를 불러오지 못했어요.",
    episode: (episode: number) => `${episode}화`,
    memoryLobby: "메모리얼 로비",
    pyroxene: "청휘석",
  },
  en: {
    unlock: {
      neutral: (rank: number) => `Relationship Rank ${rank}`,
      met: (rank: number) => `Relationship Rank ${rank}, reached`,
      unmet: (rank: number) => `Relationship Rank ${rank}, required`,
    },
    title: "Relationship Stories",
    failed: "Couldn't load the relationship stories.",
    episode: (episode: number) => `Ep. ${episode}`,
    memoryLobby: "Recollection Lobby",
    pyroxene: "Pyroxene",
  },
});

const NUMBER_LOCALES: Record<SiteLanguage, string> = { ko: "ko-KR", en: "en-US" };

/**
 * The accessible name of an episode's requirement. The visible face is the relationship heart and the rank, followed by
 * a check when the rank is met; the suffix is read by screen readers only.
 */
export function getRelationshipStoryUnlockLabel(
  favorRank: number,
  state: RelationshipStoryUnlockState,
  language: SiteLanguage = "ko",
): string {
  return messages[language].unlock[state](favorRank);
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
  const t = messages[useSiteLanguage()];
  const failed = status === "failed" || stories === null;
  if (!failed && stories.length === 0) return null;
  return (
    <section className="@container/relationship-stories" aria-labelledby="relationship-stories-title">
      <div className="mb-2 flex min-h-7 items-center">
        <h2 id="relationship-stories-title" className="text-base leading-[1.4] font-semibold text-v2-fg">
          {t.title}
        </h2>
      </div>
      {failed ? (
        <StatusNotice className="[&>div:first-of-type]:leading-[1.43]" tone="danger">
          {t.failed}
        </StatusNotice>
      ) : (
        <StudentRelationshipStoryList stories={stories} bond={bond} />
      )}
    </section>
  );
}

/**
 * The episodes on one grid, so the unlock and reward cells keep their positions in every row. In a column narrower than
 * 28rem (the section's own width, so the right column of the wide layout as well as mobile) a row is its title line over
 * the value cells; from 28rem the episode, title and values share one line. The 메모리얼 로비 reward, which only one
 * episode per student carries, follows the title instead of taking the row's outer edge, so every row ends at its
 * 청휘석 cell.
 */
export default function StudentRelationshipStoryList({
  stories,
  bond,
}: {
  stories: StudentRelationshipStory[];
  bond: number | null;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <ul className="grid grid-cols-[max-content_max-content_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-lg bg-v2-surface p-v2-block-p text-[13px] leading-[1.43] @min-[28rem]/relationship-stories:grid-cols-[max-content_minmax(0,1fr)_max-content_max-content] @min-[28rem]/relationship-stories:gap-x-4">
      {stories.map((story) => {
        const unlockState = getRelationshipStoryUnlockState(story, bond);
        return (
          <li key={story.uid} className="col-span-full grid grid-cols-subgrid items-center gap-y-0.5">
            <div className="col-span-full flex min-w-0 items-baseline gap-2 @min-[28rem]/relationship-stories:contents">
              <span className="shrink-0 text-xs text-v2-fg-tertiary tabular-nums @min-[28rem]/relationship-stories:text-[13px]">{t.episode(story.episode)}</span>
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span lang={story.titleLang} className="min-w-0 text-sm font-semibold text-v2-fg">{story.title}</span>
                {story.memoryLobby ? <span className="whitespace-nowrap text-v2-fg-secondary">{t.memoryLobby}</span> : null}
              </span>
            </div>
            <span className={`inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums ${unlockStateClassNames[unlockState]}`}>
              <span className="sr-only">{getRelationshipStoryUnlockLabel(story.favorRank, unlockState, language)}</span>
              <span aria-hidden="true" className="inline-flex items-center gap-0.5">
                <HeartIcon className="size-3.5 shrink-0 text-v2-relationship" />
                {story.favorRank}
                {unlockState === "met" ? <CheckIcon className="ml-1 size-3.5 shrink-0 text-v2-success" /> : null}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-v2-fg-secondary tabular-nums">
              {story.pyroxeneAmount > 0 ? (
                <>
                  <ResourceThumb
                    resourceType={ResourceTypeEnum.Currency}
                    itemUid={PYROXENE_CURRENCY_UID}
                    name={t.pyroxene}
                    size="sm"
                    bare
                    tooltip
                  />
                  {story.pyroxeneAmount.toLocaleString(NUMBER_LOCALES[language])}
                </>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
