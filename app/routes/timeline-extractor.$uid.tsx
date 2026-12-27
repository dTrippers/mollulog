import { useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect, useLoaderData, useNavigate, useNavigation, useRevalidator, useSubmit } from "react-router";
import { TimelineExtractionScreen } from "~/components/v2/features/timeline-extraction/TimelineExtractionScreen";
import { TimelineExtractionStartScreen } from "~/components/v2/features/timeline-extraction/TimelineExtractionStartScreen";
import { WalkthroughRouteError } from "~/components/v2/features/walkthroughs/WalkthroughRouteError";
import type { WalkthroughStudent } from "~/components/v2/features/walkthroughs/walkthrough-parts";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { extractionInProgress, type TimelineRaidAnswers, type TimelineRaidContext } from "~/domain/timeline-extraction";
import { routeError } from "~/lib/http-errors";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { readExtraction, requestExtraction } from "~/models/timeline-extraction.server";
import {
  createTimelinePath,
  type ExtractionView,
  extractionPagePath,
  TIMELINE_EXTRACTOR_PATH,
} from "./timeline-extractor._components/extraction-view";
import {
  extractionNotFound,
  loadExtractionView,
  loadRecentExtractions,
  requireExtractorSensei,
} from "./timeline-extractor._components/route-data.server";
import { youtubeVideoUrl } from "./timeline-extractor._components/submit.server";
import { useExtractionView } from "./timeline-extractor._components/use-extraction-view";

// An extraction is shown only to the accounts that asked for it.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("택틱 타임라인 추출기 | 몰루로그", args) }];
export const ErrorBoundary = WalkthroughRouteError;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireExtractorSensei(env, request, ctx);
  const view = params.uid ? await loadExtractionView(env, sensei.id, params.uid, ctx) : null;
  if (!view) throw extractionNotFound();
  return { view, failedVideoUrl: youtubeVideoUrl(view.extraction.video.youtubeId) };
};

// "다시 시도": asks for the same video again.
export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireExtractorSensei(env, request, ctx);
  const extraction = params.uid ? await readExtraction(env, { senseiId: sensei.id, uid: params.uid }, { ctx }) : null;
  if (!extraction) throw extractionNotFound();
  if ((await request.formData()).get("intent") !== "retry") throw routeError(400, "timeline_extraction.invalid_action");
  const { video } = extraction;
  // The start page says that another video is still being read, with this one's address in the field.
  if (extractionInProgress(await loadRecentExtractions(env, sensei.id, new Date(), ctx), video.youtubeId)) {
    return redirect(createTimelinePath(video.youtubeId));
  }
  const { uid } = await requestExtraction(env, { senseiId: sensei.id, video }, { ctx });
  return redirect(extractionPagePath(uid));
};

function ExtractionPage({ loaded, failedVideoUrl }: { loaded: ExtractionView; failedVideoUrl: string }) {
  const revalidator = useRevalidator();
  // Loading the page again answers with its 404.
  const { extraction, students, bosses, recent, now } = useExtractionView(loaded, () => void revalidator.revalidate());
  const submit = useSubmit();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [raidAnswers, setRaidAnswers] = useState<TimelineRaidAnswers>({});
  const studentsByUid = useMemo(
    () => new Map<string, WalkthroughStudent>(students.map((student) => [student.uid, student])),
    [students],
  );

  if (extraction.status === "failed") {
    const inProgress = extractionInProgress(recent);
    return (
      <TimelineExtractionStartScreen
        recent={recent}
        bosses={bosses}
        now={now}
        extractionPath={extractionPagePath}
        defaultUrl={failedVideoUrl}
        failure={extraction.errorCode ?? "failed"}
        onRetry={() => submit({ intent: "retry" }, { method: "post" })}
        onSubmit={(url) => submit({ url }, { method: "post", action: TIMELINE_EXTRACTOR_PATH })}
        submitting={navigation.state !== "idle" && navigation.formMethod === "POST"}
        inProgressPath={inProgress ? extractionPagePath(inProgress.uid) : null}
      />
    );
  }

  const save = (raid: TimelineRaidContext) => {
    navigate(`/timelines/new?${new URLSearchParams({ extraction: extraction.uid, ...raid })}`);
  };
  return (
    <TimelineExtractionScreen
      key={extraction.uid}
      extraction={extraction}
      studentsByUid={studentsByUid}
      bosses={bosses}
      raidAnswers={raidAnswers}
      onRaidAnswersChange={setRaidAnswers}
      onSave={save}
      savedTimelinePath={extraction.savedTimelineUid ? `/timelines/${extraction.savedTimelineUid}` : null}
      saving={navigation.location?.pathname === "/timelines/new"}
    />
  );
}

export default function TimelineExtractionRoutePage() {
  const { view, failedVideoUrl } = useLoaderData<typeof loader>();
  return <ExtractionPage key={view.extraction.uid} loaded={view} failedVideoUrl={failedVideoUrl} />;
}
