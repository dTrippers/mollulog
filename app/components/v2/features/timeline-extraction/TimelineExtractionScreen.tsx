import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  extractionWarnings,
  isFetchingVideo,
  resolveTimelineRaid,
  type TimelineExtraction,
  type TimelineExtractionBoss,
  type TimelineRaidAnswers,
  type TimelineRaidContext,
} from "~/domain/timeline-extraction";
import { cn } from "~/lib/utils";
import { PageMain } from "../../layout/PageMain";
import { getV2LinkTransitionProps } from "../../layout/screen-transition";
import { V2Page } from "../../layout/V2Page";
import { Button, v2ButtonClassName } from "../../primitives/Button";
import { StatusNotice } from "../../primitives/StatusNotice";
import { ChatAurora } from "../ai/ChatAurora";
import type { WalkthroughStudentsByUid } from "../walkthroughs/walkthrough-parts";
import { TimelineExtractionHeader } from "./TimelineExtractionHeader";
import { extractionCastAnchorId, TimelineExtractionParties } from "./TimelineExtractionParties";
import { TimelineExtractionStage } from "./TimelineExtractionStage";
import { TimelineExtractionStatus, TimelineExtractionWarningList } from "./TimelineExtractionStatus";
import { TimelineExtractionStrip } from "./TimelineExtractionStrip";
import { TimelineRaidFacts } from "./TimelineRaidFacts";
import { TimelineRaidQuestions } from "./TimelineRaidQuestions";

export type TimelineExtractionScreenProps = {
  // A failed extraction is shown by the start screen.
  extraction: TimelineExtraction;
  // Every student the casts and parties name.
  studentsByUid: WalkthroughStudentsByUid;
  bosses: readonly TimelineExtractionBoss[];
  raidAnswers: TimelineRaidAnswers;
  onRaidAnswersChange: (answers: TimelineRaidAnswers) => void;
  onSave: (raid: TimelineRaidContext) => void;
  // Where the timeline saved from this extraction is, once there is one.
  savedTimelinePath?: string | null;
  saving?: boolean;
  saveError?: string | null;
};

// A video being read, and then its result: the video beside the parties and their timelines. The state is the chosen
// cast and the player, so give the screen a key of the extraction's uid.
export function TimelineExtractionScreen({
  extraction,
  studentsByUid,
  bosses,
  raidAnswers,
  onRaidAnswersChange,
  onSave,
  savedTimelinePath,
  saving = false,
  saveError,
}: TimelineExtractionScreenProps) {
  const { status, video, progress, result, frame } = extraction;
  const done = status === "done";
  const source = done ? result : progress;
  const casts = source?.casts ?? [];
  const parties = source?.parties ?? [];
  const durationSec = source?.durationSec ?? null;
  const scannedSec = !done && progress ? (progress.stage === "ex" ? progress.scannedSec : progress.durationSec) : null;
  const waiting = status === "queued" || isFetchingVideo(extraction);
  const warnings = useMemo(() => (done && result ? extractionWarnings(result) : null), [done, result]);
  const checkIndexes = useMemo(() => new Set(warnings?.targetCheckCastIndexes), [warnings]);
  const raid = resolveTimelineRaid(extraction.raid, raidAnswers, bosses);
  const asking = !savedTimelinePath && raid.asked.length > 0;

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState<{ videoSec: number; nonce: number } | null>(null);
  const play = (videoSec: number) => setPlaying((current) => ({ videoSec, nonce: (current?.nonce ?? 0) + 1 }));
  const playCast = (index: number) => {
    const cast = casts[index];
    if (!cast) return;
    setSelectedIndex(index);
    play(cast.videoSec);
  };
  // Picking a cast elsewhere than on its row brings the row into view; an open player moves along with it.
  const showCast = (index: number) => {
    setSelectedIndex(index);
    const cast = casts[index];
    if (cast && playing) play(cast.videoSec);
    document.getElementById(extractionCastAnchorId(index))?.scrollIntoView({ block: "center" });
  };

  const raidFacts = {
    ...extraction.raid,
    ...raid.values,
  };

  return (
    <V2Page width="wide">
      <TimelineExtractionHeader />
      <PageMain>
        <div className="@container/extraction flex min-w-0 flex-col gap-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            {video.title ? <p className="truncate text-sm font-semibold text-v2-fg">{video.title}</p> : null}
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {waiting ? null : <TimelineRaidFacts raid={raidFacts} bosses={bosses} />}
              {video.channelTitle ? <span className="text-xs text-v2-fg-tertiary">{video.channelTitle}</span> : null}
            </div>
          </div>
          {/* One column: the video stays on top while the page scrolls. Two columns: the video side stays beside the list;
              while it also asks questions it can be taller than the window, so only the video and the strip stay. */}
          <div className="flex min-w-0 flex-col gap-4 @min-[56rem]/extraction:grid @min-[56rem]/extraction:grid-cols-[minmax(0,1fr)_minmax(27rem,32rem)] @min-[56rem]/extraction:gap-7">
            <div
              className={cn(
                "contents @min-[56rem]/extraction:flex @min-[56rem]/extraction:min-w-0 @min-[56rem]/extraction:flex-col @min-[56rem]/extraction:gap-3",
                !asking &&
                  "@min-[56rem]/extraction:sticky @min-[56rem]/extraction:top-4 @min-[56rem]/extraction:self-start",
              )}
            >
              <div
                className={cn(
                  "contents @min-[56rem]/extraction:flex @min-[56rem]/extraction:flex-col @min-[56rem]/extraction:gap-3",
                  asking && "@min-[56rem]/extraction:sticky @min-[56rem]/extraction:top-4 @min-[56rem]/extraction:z-20",
                )}
              >
                <TimelineExtractionStage
                  youtubeId={video.youtubeId}
                  frame={done ? null : frame}
                  live={!done}
                  sweeping={status === "running" && progress?.stage === "ex"}
                  playing={playing}
                  onPlay={done && casts.length > 0 ? () => playCast(selectedIndex ?? 0) : undefined}
                  className="sticky top-0 z-20 @min-[56rem]/extraction:relative"
                />
                {!waiting && durationSec ? (
                  <TimelineExtractionStrip
                    durationSec={durationSec}
                    scannedSec={scannedSec}
                    casts={casts}
                    parties={parties}
                    selectedIndex={done ? selectedIndex : null}
                    checkIndexes={checkIndexes}
                    onSelect={done ? showCast : undefined}
                    onPlay={done ? playCast : undefined}
                  />
                ) : null}
              </div>
              <TimelineExtractionStatus extraction={extraction} castCount={casts.length} partyCount={parties.length}>
                {done || asking ? (
                  <div className="mt-4 flex flex-col gap-4">
                    {/* Asked while the video is still being read, so the answers are ready when it is done. */}
                    {asking ? (
                      <TimelineRaidQuestions
                        raid={raid}
                        bosses={bosses}
                        answers={raidAnswers}
                        onAnswersChange={onRaidAnswersChange}
                      />
                    ) : null}
                    {saveError ? <StatusNotice tone="danger">{saveError}</StatusNotice> : null}
                    {done ? (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        {savedTimelinePath ? (
                          <Link
                            to={savedTimelinePath}
                            {...getV2LinkTransitionProps("forward")}
                            className={v2ButtonClassName({
                              variant: "primary",
                              className: "min-h-9 px-4 font-semibold",
                            })}
                          >
                            저장한 타임라인 보기
                          </Link>
                        ) : (
                          <Button
                            variant="primary"
                            disabled={!raid.context || saving}
                            onClick={() => {
                              if (raid.context) onSave(raid.context);
                            }}
                            className="min-h-9 px-4 font-semibold"
                          >
                            {saving ? "저장 중…" : "타임라인으로 저장"}
                          </Button>
                        )}
                        {warnings ? (
                          <TimelineExtractionWarningList warnings={warnings} onCheckTarget={showCast} />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </TimelineExtractionStatus>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <TimelineExtractionParties
                casts={casts}
                parties={parties}
                studentsByUid={studentsByUid}
                reading={!done}
                tierRead={done || progress?.stage === "target"}
                selectedIndex={selectedIndex}
                onPlayCast={playCast}
              />
            </div>
          </div>
        </div>
      </PageMain>
      <ChatAurora phase={done ? "answered" : "answering"} />
    </V2Page>
  );
}
