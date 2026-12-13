import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { cn } from "~/lib/utils";
import { getRaidVideoParties, type RaidVideoItem, raidVideoScoreLabel } from "~/models/raid-videos";
import type { RaidPortalStudent } from "~/views/raid-portal";

// A party has four strikers and two specials; the two groups sit apart by a narrow gap.
const STRIKER_SLOTS = 4;

export function videoRankLabel(video: Pick<RaidVideoItem, "rankMatch" | "rankHint">): string | null {
  if (video.rankMatch && video.rankMatch.finalRank > 0)
    return `최종 ${video.rankMatch.finalRank.toLocaleString("ko-KR")}위`;
  if (video.rankHint && video.rankHint.rank > 0) return `최고 ${video.rankHint.rank.toLocaleString("ko-KR")}위`;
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
  const parties = getRaidVideoParties(video);
  const slots = [...(parties[0]?.slots ?? [])].sort((a, b) => a.slotIndex - b.slotIndex);
  const scoreLabel = raidVideoScoreLabel(video);
  const rankLabel = videoRankLabel(video);

  return (
    <a
      href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackGoogleAnalyticsEventIfAllowed("raid_video_opened", { raid_type: raidType })}
      aria-label={`${video.title} 영상 보기`}
      className="group flex min-w-0 snap-start flex-col gap-1.5 rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
    >
      <VideoThumbnail src={video.thumbnailUrl} rankLabel={rankLabel} />
      <span className="flex items-baseline justify-between gap-1.5">
        <span className="truncate text-[0.8125rem] font-semibold text-v2-fg tabular-nums">
          {scoreLabel ?? video.title}
        </span>
        {parties.length > 1 ? (
          <span className="shrink-0 text-[0.6875rem] text-v2-fg-tertiary tabular-nums">{parties.length}파티</span>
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
                      showCaption={false}
                      fluid
                    />
                    <span className="sr-only">{variant ? `${name}(${variant})` : name}</span>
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
