import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { writtenTextLang } from "~/components/v2/features/raids/raid-text";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getRaidVideoParties, type RaidVideoItem, raidVideoScoreLabel } from "~/models/raid-videos";
import type { RaidPortalStudent } from "~/views/raid-portal";

// A party has four strikers and two specials; the two groups sit apart by a narrow gap.
const STRIKER_SLOTS = 4;

const messages = defineMessages({
  ko: {
    finalRank: (rank: number) => `최종 ${rank.toLocaleString("ko-KR")}위`,
    bestRank: (rank: number) => `최고 ${rank.toLocaleString("ko-KR")}위`,
    watch: (title: string) => `${title} 영상 보기`,
    parties: (count: number) => `${count}파티`,
    fullName: (name: string, variant: string) => `${name}(${variant})`,
  },
  en: {
    finalRank: (rank: number) => `Final #${rank.toLocaleString("en-US")}`,
    bestRank: (rank: number) => `Best #${rank.toLocaleString("en-US")}`,
    watch: (title: string) => `Watch video: ${title}`,
    parties: (count: number) => (count === 1 ? "1 team" : `${count} teams`),
    fullName: (name: string, variant: string) => `${name} (${variant})`,
  },
});

export function videoRankLabel(
  video: Pick<RaidVideoItem, "rankMatch" | "rankHint">,
  language: SiteLanguage = "ko",
): string | null {
  const t = messages[language];
  if (video.rankMatch && video.rankMatch.finalRank > 0) return t.finalRank(video.rankMatch.finalRank);
  if (video.rankHint && video.rankHint.rank > 0) return t.bestRank(video.rankHint.rank);
  return null;
}

function VideoThumbnail({ src, rankLabel }: { src: string; rankLabel: string | null }) {
  const image = useImageFailure(src);
  return (
    <span className="relative block aspect-video overflow-hidden rounded-md bg-v2-inset">
      {image.failed ? null : (
        <img
          ref={image.ref}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={image.onError}
          className="size-full object-cover group-hover:opacity-85 v2-interaction-transition"
        />
      )}
      {rankLabel ? (
        <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-v2-scrim px-1.5 text-[0.6875rem] leading-4 font-semibold text-v2-on-media tabular-nums">
          {rankLabel}
        </span>
      ) : null}
    </span>
  );
}

// A recent video of the season: its thumbnail with the rank, the score, and the first party's six students.
export default function RaidPortalVideoCard({
  video,
  students,
  raidType,
}: {
  video: RaidVideoItem;
  students: Record<string, RaidPortalStudent>;
  raidType: string;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const parties = getRaidVideoParties(video);
  const slots = [...(parties[0]?.slots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex);
  const scoreLabel = raidVideoScoreLabel(video, language);
  const rankLabel = videoRankLabel(video, language);

  return (
    <a
      href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackGoogleAnalyticsEventIfAllowed("raid_video_opened", { raid_type: raidType })}
      aria-label={t.watch(video.title)}
      className="group flex min-w-0 snap-start flex-col gap-1.5 rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
    >
      <VideoThumbnail src={video.thumbnailUrl} rankLabel={rankLabel} />
      <span className="flex items-baseline justify-between gap-1.5">
        <span
          lang={scoreLabel ? undefined : writtenTextLang(video.title, language)}
          className="truncate text-[0.8125rem] font-semibold text-v2-fg tabular-nums"
        >
          {scoreLabel ?? video.title}
        </span>
        {parties.length > 1 ? (
          <span className="shrink-0 text-[0.6875rem] text-v2-fg-tertiary tabular-nums">
            {t.parties(parties.length)}
          </span>
        ) : null}
      </span>
      {slots.length > 0 ? (
        <ul className="grid max-w-56 grid-cols-[repeat(4,minmax(0,1fr))_0.125rem_repeat(2,minmax(0,1fr))] gap-0.75">
          {slots.map((slot, index) => {
            const student = slot.studentUid ? students[slot.studentUid] : undefined;
            const { name, variant } = splitVisibleStudentName(student?.name ?? "");
            return (
              <li key={slot.slotIndex} className={cn("min-w-0", index === STRIKER_SLOTS && "col-start-6")}>
                {slot.studentUid ? (
                  <>
                    <StudentThumb
                      studentUid={slot.studentUid}
                      name={name}
                      variant={variant}
                      nameLanguage={student?.nameLanguage}
                      showCaption={false}
                      fluid
                    />
                    <span className="sr-only" lang={student?.nameLanguage}>
                      {variant ? t.fullName(name, variant) : name}
                    </span>
                  </>
                ) : (
                  <span aria-hidden="true" className="block aspect-[5/6] rounded-sm bg-v2-inset" />
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </a>
  );
}
