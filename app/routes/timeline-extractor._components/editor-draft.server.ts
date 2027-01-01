// What the timeline editor opens with when it is reached from a finished extraction.
import { nanoid } from "nanoid/non-secure";
import { redirect } from "react-router";
import { resolveTimelineRaid, type TimelineRaidAnswers } from "~/domain/timeline-extraction";
import { timelineDraftFromExtraction } from "~/domain/timeline-extraction-draft";
import type { WalkthroughTimelineDocument } from "~/domain/walkthrough-timeline";
import { getSenseiTimelineExtractorAccess } from "~/models/sensei";
import { readExtraction } from "~/models/timeline-extraction.server";
import { extractionPagePath } from "./extraction-view";
import { extractionNotFound, extractionWithOfferedBoss } from "./route-data.server";

type EditorBoss = Parameters<typeof resolveTimelineRaid>[2][number] & {
  partySize: WalkthroughTimelineDocument["partySize"];
};

export async function loadExtractionEditorDraft(
  env: Env,
  ctx: ExecutionContext,
  {
    senseiId,
    extractionUid,
    searchParams,
    bosses,
    students,
  }: {
    senseiId: number;
    extractionUid: string;
    searchParams: URLSearchParams;
    bosses: readonly EditorBoss[];
    students: readonly { uid: string }[];
  },
) {
  if (!(await getSenseiTimelineExtractorAccess(env, senseiId, { ctx }))) throw extractionNotFound();
  const stored = await readExtraction(env, { senseiId, uid: extractionUid }, { ctx });
  if (!stored) throw extractionNotFound();

  const extraction = extractionWithOfferedBoss(stored, bosses);
  // The answers to what the video does not tell. A known fact of the video wins over them.
  const answers = Object.fromEntries(
    ["bossUid", "terrain", "defenseType", "difficulty"].flatMap((key) => {
      const value = searchParams.get(key);
      return value === null ? [] : [[key, value]];
    }),
  ) as TimelineRaidAnswers;
  const { context } = resolveTimelineRaid(extraction.raid, answers, bosses);
  const boss = bosses.find((candidate) => candidate.uid === context?.bossUid);
  // An unfinished extraction or a missing raid condition is settled on the extraction's page.
  if (extraction.status !== "done" || !extraction.result || !context || !boss) {
    throw redirect(extractionPagePath(extraction.uid));
  }
  return {
    initialValue: timelineDraftFromExtraction({
      videoTitle: extraction.video.title,
      result: extraction.result,
      context,
      partySize: boss.partySize,
      knownStudentUids: new Set(students.map((student) => student.uid)),
      createUid: () => nanoid(8),
    }),
    // A draft of its own, so another timeline's draft is neither shown nor overwritten. Accounts that asked for the same
    // video share its extraction, so the key names the account too.
    draftStorageKey: `walkthrough-timeline:draft:extraction:${senseiId}:${extraction.uid}`,
    sourceVideo: extraction.video,
  };
}
