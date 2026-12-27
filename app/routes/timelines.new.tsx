import { nanoid } from "nanoid/non-secure";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { WalkthroughEditorForm } from "~/components/v2/features/walkthroughs/WalkthroughEditorForm";
import { WalkthroughRouteError } from "~/components/v2/features/walkthroughs/WalkthroughRouteError";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { createPostgresWalkthroughTimelineWithCommunityPost } from "~/db/postgres/walkthrough-timelines";
import { WALKTHROUGH_TIMELINE_SCHEMA_VERSION } from "~/domain/walkthrough-timeline";
import { isActionValidationError } from "~/lib/action-errors";
import { routeError } from "~/lib/http-errors";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { getAllStudentsMap } from "~/models/student";
import {
  loadTimelineEditorOptions,
  parseWalkthroughFormData,
  validateWalkthroughExSkillLevels,
  walkthroughStudentNameLookup,
} from "./timelines._components/timeline-route-data.server";
import { loadExtractionEditorDraft } from "./timeline-extractor._components/editor-draft.server";
import { attachExtractionVideo } from "./timeline-extractor._components/source-video.server";

type ActionData = { error: string };

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("공략/타임라인 작성 | 몰루로그", args) }];
export const ErrorBoundary = WalkthroughRouteError;

// Writes a new timeline as the signed-in person.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) return redirect("/unauthorized");
  const options = await loadTimelineEditorOptions(env, currentUser.id);
  if (options.bosses.length === 0) throw routeError(503, "timeline.bosses_unavailable", "보스 정보를 찾을 수 없어요.");
  const url = new URL(request.url);
  const extractionUid = url.searchParams.get("extraction");
  if (extractionUid !== null) {
    const extraction = await loadExtractionEditorDraft(env, ctx, {
      senseiId: currentUser.id,
      extractionUid,
      searchParams: url.searchParams,
      bosses: options.bosses,
      students: options.students,
    });
    return { ...options, initialDocument: extraction.initialValue.document, extraction };
  }
  const requestedScheduleKey = `${url.searchParams.get("raidType")}:${Number.parseInt(url.searchParams.get("seasonIndex") ?? "", 10)}`;
  const requestedBoss = options.bosses.find((boss) =>
    boss.schedules.some((schedule) => schedule.key === requestedScheduleKey),
  );
  const boss = requestedBoss ?? options.bosses[0];
  const terrain =
    boss?.schedules.find((schedule) => schedule.key === requestedScheduleKey)?.terrain ?? boss?.terrains[0];
  const defenseType = boss?.defenseTypes[0];
  if (!boss || !terrain || !defenseType) {
    throw routeError(503, "timeline.bosses_unavailable", "보스의 공략 설정 정보를 찾을 수 없어요.");
  }
  return {
    ...options,
    initialDocument: {
      type: "walkthrough_timeline" as const,
      schemaVersion: WALKTHROUGH_TIMELINE_SCHEMA_VERSION,
      partySize: boss.partySize,
      context: { bossUid: boss.uid, terrain, defenseType, maxDifficulty: "extreme" as const },
      parties: [{ uid: nanoid(8), order: 0, startingSkillStudentUids: [], units: [], steps: [] }],
    },
    extraction: null,
  };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "timelines.new.action" });
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) return redirect("/unauthorized");
  try {
    const input = parseWalkthroughFormData(await request.formData());
    const students = await getAllStudentsMap(env, true);
    validateWalkthroughExSkillLevels(input.document, students);
    const timeline = await createPostgresWalkthroughTimelineWithCommunityPost(
      env,
      currentUser.id,
      input,
      walkthroughStudentNameLookup(students),
      { ctx },
    );
    // The video comes from the account's own extraction, never from the request's own video fields.
    const extractionUid = new URL(request.url).searchParams.get("extraction");
    if (extractionUid !== null) {
      await attachExtractionVideo(env, ctx, { senseiId: currentUser.id, timelineUid: timeline.uid, extractionUid });
    }
    return redirect(`/timelines/${timeline.uid}`);
  } catch (error) {
    if (isActionValidationError(error)) return data<ActionData>({ error: error.message }, { status: 400 });
    logger.error("Failed to create walkthrough timeline", error, { operation: "create", userId: currentUser.id });
    return data<ActionData>({ error: "타임라인을 저장하지 못했어요." }, { status: 500 });
  }
};

export default function NewWalkthroughTimelinePage() {
  const { students, bosses, recruitedSnapshots, initialDocument, extraction } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  return (
    <WalkthroughEditorForm
      pageTitle="공략/타임라인 작성"
      initialValue={
        extraction?.initialValue ?? {
          title: "",
          body: null,
          visibility: "private",
          isAuto: false,
          document: initialDocument,
        }
      }
      students={students}
      bosses={bosses}
      recruitedSnapshots={recruitedSnapshots}
      draftStorageKey={extraction?.draftStorageKey ?? "walkthrough-timeline:draft:new"}
      sourceVideo={extraction?.sourceVideo}
      actionError={actionData?.error ?? null}
    />
  );
}
