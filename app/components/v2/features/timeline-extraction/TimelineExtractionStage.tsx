import { PlayIcon } from "@heroicons/react/24/solid";
import { extractionThumbnailUrl } from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import { v2FocusRing } from "../../layout/styles";
import { ExtractionVideoPlayer } from "./TimelineSourceVideo";

// The video's place: the frame being read, inside the turning ring, or the video's thumbnail with a play button, or the
// player at the chosen moment.
export function TimelineExtractionStage({
  youtubeId,
  frame,
  live,
  sweeping,
  playing,
  onPlay,
  className,
}: {
  youtubeId: string;
  frame: string | null;
  // The video is still waited for or read.
  live: boolean;
  // The frames are passing by, so the light sweeps across them.
  sweeping: boolean;
  playing: { videoSec: number; nonce: number } | null;
  // Absent while the video cannot be played from a cast yet.
  onPlay?: () => void;
  className?: string;
}) {
  return (
    <div className={cn(live && "rounded-lg p-0.5", className)}>
      {live ? (
        <>
          <span aria-hidden="true" className="v2-scan-halo" />
          <span aria-hidden="true" className="v2-scan-ringbox">
            <span className="v2-scan-ring" />
          </span>
        </>
      ) : null}
      <div className="relative aspect-video overflow-hidden rounded-md bg-v2-inset">
        {playing ? (
          <ExtractionVideoPlayer key={playing.nonce} youtubeId={youtubeId} videoSec={playing.videoSec} />
        ) : (
          <>
            <img src={frame ?? extractionThumbnailUrl(youtubeId)} alt="" className="size-full object-cover" />
            {sweeping ? <span aria-hidden="true" className="v2-scan-sweep" /> : null}
            {onPlay ? (
              <button
                type="button"
                onClick={onPlay}
                aria-label="영상 재생"
                className={cn("absolute inset-0 grid cursor-pointer place-items-center rounded-md", v2FocusRing)}
              >
                <span className="grid size-12 place-items-center rounded-full bg-v2-scrim text-v2-on-media">
                  <PlayIcon className="size-6" aria-hidden="true" />
                </span>
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
