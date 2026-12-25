import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  XMarkIcon,
} from "@heroicons/react/16/solid";
import { EyeSlashIcon } from "@heroicons/react/24/outline";
import { type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import YouTube from "react-youtube";
import BlurhashPlaceholder from "~/components/media/BlurhashPlaceholder";
import { ContentName } from "~/components/v2/features/futures/ContentName";
import { useHaloMode } from "~/contexts/HaloModeContext";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ContentNameSegments } from "~/domain/english-content-name";
import type { TimelineContentVideo } from "~/domain/timeline-content";
import { gameTextLang } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { uploadedImageProps } from "~/models/assets";

type YouTubePlayer = {
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  stopVideo: () => void;
};

type YouTubeEvent = { target: YouTubePlayer };

const messages = defineMessages({
  ko: {
    haloOn: "헤일로 모드를 사용 중이에요",
    changeSetting: "설정에서 바꾸기",
    previousVideo: "이전 영상",
    nextVideo: "다음 영상",
    soundOff: "소리 꺼짐",
    soundOn: "소리 켜짐",
    artwork: "일러스트로",
    videosBefore: "이벤트 영상 ",
    videosAfter: (_count: number) => "개",
  },
  en: {
    haloOn: "Halo mode is on",
    changeSetting: "Change in settings",
    previousVideo: "Previous video",
    nextVideo: "Next video",
    soundOff: "Sound off",
    soundOn: "Sound on",
    artwork: "Show artwork",
    videosBefore: "",
    videosAfter: (count: number) => ` event ${count === 1 ? "video" : "videos"}`,
  },
});

// Video titles are typed by operators, mostly in Korean, and stay as written on the English site.
function videoTitleLang(title: string | undefined, language: string): "ko" | undefined {
  return language !== "ko" && /[가-힣]/.test(title ?? "") ? "ko" : undefined;
}

const mediaButton =
  "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-v2-on-media hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition";

export type EventOverviewHeroPeriod = {
  runType: string | null;
  period: string;
  status: { kind: "ended" | "upcoming" | "ongoing"; text: string };
};

// The overview artwork. The overview hides the page header, so the artwork carries the type, name, and period.
// Videos load only after the viewer asks for one. They start muted, and the last video's next control wraps to the first.
export function EventOverviewHero({
  imageUrl,
  imageBlurhash = null,
  name,
  nameSegments,
  typeLabel,
  period,
  videos,
}: {
  imageUrl: string | null;
  imageBlurhash?: string | null;
  name: string;
  /** The runs of an English name, each marked with its own language. */
  nameSegments?: ContentNameSegments;
  typeLabel: string;
  period: EventOverviewHeroPeriod;
  videos: TimelineContentVideo[];
}) {
  const { haloMode } = useHaloMode();
  const language = useSiteLanguage();
  const text = messages[language];
  const [videoIndex, setVideoIndex] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const currentVideo = videoIndex === null ? null : (videos[videoIndex] ?? null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new video list closes the player that showed the old one.
  useEffect(() => {
    setVideoIndex(null);
    playerRef.current = null;
  }, [videos]);

  // Turning halo mode on stops a playing video, so the artwork does not stay on screen.
  useEffect(() => {
    if (!haloMode) return;
    playerRef.current?.stopVideo();
    playerRef.current = null;
    setVideoIndex(null);
  }, [haloMode]);

  useEffect(() => {
    if (!playerRef.current) return;
    if (muted) {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
      playerRef.current.setVolume(30);
    }
  }, [muted]);

  const closeVideo = () => {
    playerRef.current = null;
    setVideoIndex(null);
  };
  const step = (difference: -1 | 1) => {
    if (videoIndex === null) return;
    playerRef.current = null;
    setVideoIndex((videoIndex + difference + videos.length) % videos.length);
  };

  const titleLang = videoTitleLang(currentVideo?.title, language);
  const player = currentVideo ? (
    <YouTube
      key={currentVideo.youtube}
      videoId={currentVideo.youtube}
      title={currentVideo.title}
      className="absolute inset-0 size-full"
      iframeClassName="size-full"
      opts={{ playerVars: { autoplay: 1, mute: 1, controls: 0, rel: 0, start: currentVideo.start ?? 0 } }}
      onReady={(event: YouTubeEvent) => {
        playerRef.current = event.target;
        if (muted) {
          event.target.mute();
        } else {
          event.target.unMute();
          event.target.setVolume(30);
        }
      }}
      onEnd={closeVideo}
    />
  ) : null;

  return (
    <div
      data-region="overview-hero"
      className="relative aspect-video w-full max-w-3xl overflow-hidden rounded-lg bg-v2-inset"
    >
      {haloMode ? (
        <>
          {imageUrl ? <BlurhashPlaceholder blurhash={imageBlurhash} /> : null}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-v2-scrim/50 pb-16 text-v2-on-media">
            <EyeSlashIcon className="size-6" aria-hidden="true" />
            <p className="text-sm font-semibold">{text.haloOn}</p>
            <Link
              to="/more"
              className="text-xs font-medium underline underline-offset-2 hover:opacity-80 v2-interaction-transition"
            >
              {text.changeSetting}
            </Link>
          </div>
          <HeroCaption name={name} nameSegments={nameSegments} typeLabel={typeLabel} period={period} />
        </>
      ) : currentVideo ? (
        <div className="absolute inset-0 bg-v2-scrim">
          {imageUrl ? (
            <img
              {...uploadedImageProps(imageUrl, "(min-width: 768px) 640px, 100vw")}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-35"
            />
          ) : null}
          <Suspense>
            {titleLang ? (
              <div lang={titleLang} className="contents">
                {player}
              </div>
            ) : (
              player
            )}
          </Suspense>
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-linear-to-t from-v2-scrim to-transparent px-3 py-2.5 text-v2-on-media">
            <div className="flex items-center gap-2">
              {videos.length > 1 ? (
                <button
                  type="button"
                  aria-label={text.previousVideo}
                  onClick={() => step(-1)}
                  className={cn(mediaButton, "bg-v2-on-media/15 px-1.5")}
                >
                  <ChevronLeftIcon className="size-4" aria-hidden="true" />
                </button>
              ) : null}
              <span className="text-sm font-semibold tabular-nums" aria-live="polite">
                <span className="sr-only" lang={titleLang}>
                  {currentVideo.title} ·{" "}
                </span>
                {(videoIndex ?? 0) + 1} / {videos.length}
              </span>
              {videos.length > 1 ? (
                <button
                  type="button"
                  aria-label={text.nextVideo}
                  onClick={() => step(1)}
                  className={cn(mediaButton, "bg-v2-on-media/15 px-1.5")}
                >
                  <ChevronRightIcon className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={!muted}
                onClick={() => setMuted((value) => !value)}
                className={cn(mediaButton, "px-1.5")}
              >
                {muted ? (
                  <SpeakerXMarkIcon className="size-4" aria-hidden="true" />
                ) : (
                  <SpeakerWaveIcon className="size-4" aria-hidden="true" />
                )}
                {muted ? text.soundOff : text.soundOn}
              </button>
              <button type="button" onClick={closeVideo} className={cn(mediaButton, "bg-v2-on-media/15")}>
                <XMarkIcon className="size-4" aria-hidden="true" />
                {text.artwork}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {imageUrl ? (
            <img
              {...uploadedImageProps(imageUrl, "(min-width: 768px) 640px, 100vw")}
              alt={name}
              lang={nameSegments?.length === 1 ? gameTextLang(nameSegments[0]) : undefined}
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          <HeroCaption name={name} nameSegments={nameSegments} typeLabel={typeLabel} period={period} />
          {videos.length > 0 ? (
            <button
              type="button"
              onClick={() => setVideoIndex(0)}
              className={cn(mediaButton, "absolute top-3 right-3 bg-v2-scrim")}
            >
              <PlayIcon className="size-4" aria-hidden="true" />
              {text.videosBefore}
              {videos.length}
              {text.videosAfter(videos.length)}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

// The type, name, and period over the bottom of the artwork, on a scrim so they read on any illustration.
function HeroCaption({
  name,
  nameSegments,
  typeLabel,
  period,
}: {
  name: string;
  nameSegments?: ContentNameSegments;
  typeLabel: string;
  period: EventOverviewHeroPeriod;
}) {
  const language = useSiteLanguage();
  return (
    <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-v2-scrim via-v2-scrim/80 via-70% to-transparent px-4 pt-10 pb-4 text-v2-on-media md:px-5 md:pb-5">
      <p className="text-xs font-medium text-v2-on-media/80 md:text-sm">{typeLabel}</p>
      {/* English names run to three lines on a phone, and at the larger size they reach the video button. */}
      <h2 className={cn("mt-1 font-bold md:text-2xl", language === "ko" ? "text-xl" : "text-base/snug sm:text-xl")}>
        {nameSegments ? <ContentName name={name} segments={nameSegments} /> : name}
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs tabular-nums md:text-sm">
        <span className="mr-1 text-v2-on-media/85">{period.period}</span>
        {period.runType ? <HeroBadge>{period.runType}</HeroBadge> : null}
        <HeroBadge>
          {period.status.kind === "ongoing" ? (
            <span className="size-[7px] shrink-0 rounded-full bg-v2-success" aria-hidden="true" />
          ) : null}
          {period.status.text}
        </HeroBadge>
      </div>
    </div>
  );
}

function HeroBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-v2-on-media/20 bg-v2-scrim px-2.5 text-xs font-medium text-v2-on-media backdrop-blur-sm">
      {children}
    </span>
  );
}
