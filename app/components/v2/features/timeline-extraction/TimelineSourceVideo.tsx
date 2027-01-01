import { PlayIcon } from "@heroicons/react/24/solid";
import { useId, useState } from "react";
import { extractionEmbedUrl, extractionThumbnailUrl, type TimelineExtractionVideo } from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";

// The YouTube player of a video, from one second before `videoSec`.
export function ExtractionVideoPlayer({ youtubeId, videoSec = 0 }: { youtubeId: string; videoSec?: number }) {
  return (
    <iframe
      src={extractionEmbedUrl(youtubeId, videoSec)}
      title="원본 영상"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      // YouTube refuses to play an embed that does not tell it the page's origin.
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      className="size-full"
    />
  );
}

function VideoRow({ video }: { video: TimelineExtractionVideo }) {
  return (
    <span className="flex min-w-0 items-start gap-3">
      <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-v2-inset">
        <img src={extractionThumbnailUrl(video.youtubeId)} alt="" loading="lazy" className="size-full object-cover" />
      </span>
      <span className="min-w-0 flex-1">
        {video.title ? (
          <span className="line-clamp-2 text-sm leading-5 break-words text-v2-fg">{video.title}</span>
        ) : null}
        {video.channelTitle ? (
          <span className="mt-0.5 block truncate text-xs text-v2-fg-tertiary">{video.channelTitle}</span>
        ) : null}
      </span>
    </span>
  );
}

// The video a timeline was extracted from, under its own heading. With `playable`, pressing it plays the video in place.
export function TimelineSourceVideoSection({
  video,
  playable = false,
}: {
  video: TimelineExtractionVideo;
  playable?: boolean;
}) {
  const headingId = useId();
  const [playing, setPlaying] = useState(false);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-base font-semibold text-v2-fg">
        원본 영상
      </h2>
      {playing ? (
        <div className="aspect-video overflow-hidden rounded-lg bg-v2-inset">
          <ExtractionVideoPlayer youtubeId={video.youtubeId} />
        </div>
      ) : playable ? (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className={cn(
            "group flex min-w-0 cursor-pointer items-center gap-3 rounded-lg bg-v2-surface p-3 text-left hover:bg-v2-inset v2-interaction-transition",
            v2FocusRing,
          )}
        >
          <span className="min-w-0 flex-1">
            <VideoRow video={video} />
          </span>
          <PlayIcon className="size-5 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
          <span className="sr-only">재생</span>
        </button>
      ) : (
        <div className="rounded-lg bg-v2-surface p-3">
          <VideoRow video={video} />
        </div>
      )}
    </section>
  );
}
