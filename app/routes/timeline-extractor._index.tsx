import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { TimelineExtractionStartScreen } from "~/components/v2/features/timeline-extraction/TimelineExtractionStartScreen";
import { WalkthroughRouteError } from "~/components/v2/features/walkthroughs/WalkthroughRouteError";
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { parseYouTubeVideoId } from "~/domain/guide-body";
import {
  extractionFailureText,
  extractionInProgress,
  isExtractableRaidType,
  type TimelineExtractionErrorCode,
} from "~/domain/timeline-extraction";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { readRaidTypeOfVideo, requestExtraction } from "~/models/timeline-extraction.server";
import { extractionPagePath, TIMELINE_EXTRACTOR_PATH } from "./timeline-extractor._components/extraction-view";
import {
  loadExtractionBosses,
  loadRecentExtractions,
  requireExtractorSensei,
} from "./timeline-extractor._components/route-data.server";
import {
  lookUpYouTubeVideo,
  parseVideoParameter,
  youtubeVideoUrl,
} from "./timeline-extractor._components/submit.server";

// The address shipped copy of the guide editor asks for.
const INVALID_ADDRESS_MESSAGE = "유튜브 영상 주소를 넣어 주세요.";

type ActionData = {
  url: string;
  submitError?: string;
  failure?: TimelineExtractionErrorCode;
  // The video in progress the address was turned down for.
  inProgressUid?: string;
};

// The extractor answers 404 without access and lists only the signed-in person's own videos.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const meta: MetaFunction = (args) => [{ title: pageDocumentTitle("택틱 타임라인 추출기 | 몰루로그", args) }];
export const ErrorBoundary = WalkthroughRouteError;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireExtractorSensei(env, request, ctx);
  const now = new Date();
  const [recent, bosses] = await Promise.all([
    loadRecentExtractions(env, sensei.id, now, ctx),
    loadExtractionBosses(env),
  ]);
  // Opening an address with `?video=` only fills the field. The extraction is asked for by a POST.
  const video = new URL(request.url).searchParams.get("video") ?? "";
  const youtubeId = parseVideoParameter(video);
  return { recent, bosses, now: now.toISOString(), defaultUrl: youtubeId ? youtubeVideoUrl(youtubeId) : video };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireExtractorSensei(env, request, ctx);
  // The field's address, or the video of the entry button that posted to `?video=`.
  const field = (await request.formData()).get("url");
  const video = new URL(request.url).searchParams.get("video") ?? "";
  const url = typeof field === "string" ? field : video;
  const youtubeId = typeof field === "string" ? parseYouTubeVideoId(field) : parseVideoParameter(video);
  if (!youtubeId) return data<ActionData>({ url, submitError: INVALID_ADDRESS_MESSAGE }, { status: 400 });

  const inProgress = extractionInProgress(await loadRecentExtractions(env, sensei.id, new Date(), ctx), youtubeId);
  if (inProgress) {
    return data<ActionData>({ url: youtubeVideoUrl(youtubeId), inProgressUid: inProgress.uid }, { status: 409 });
  }
  if (!isExtractableRaidType(await readRaidTypeOfVideo(env, youtubeId, { ctx }))) {
    return data<ActionData>({ url: youtubeVideoUrl(youtubeId), failure: "unsupported" });
  }
  const found = await lookUpYouTubeVideo(youtubeId, env, ctx);
  if (!found) return data<ActionData>({ url: youtubeVideoUrl(youtubeId), failure: "video_unavailable" });
  try {
    const { uid } = await requestExtraction(env, { senseiId: sensei.id, video: found }, { ctx });
    return redirect(extractionPagePath(uid));
  } catch (error) {
    getLogger(env, ctx, { route: "timeline-extractor.action" }).error("Failed to request a timeline extraction", error);
    return data<ActionData>({ url, submitError: extractionFailureText("failed").title }, { status: 500 });
  }
};

export default function TimelineExtractorPage() {
  const { recent, bosses, now, defaultUrl } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const inProgressUid = actionData?.inProgressUid ?? extractionInProgress(recent)?.uid;
  return (
    <TimelineExtractionStartScreen
      recent={recent}
      bosses={bosses}
      now={now}
      extractionPath={extractionPagePath}
      defaultUrl={actionData?.url ?? defaultUrl}
      // Posted to the page's own path, so a turned down address does not leave React Router's `?index` in the address.
      onSubmit={(url) => submit({ url }, { method: "post", action: TIMELINE_EXTRACTOR_PATH })}
      submitting={navigation.state !== "idle" && navigation.formMethod === "POST"}
      submitError={actionData?.submitError}
      failure={actionData?.failure}
      inProgressPath={inProgressUid ? extractionPagePath(inProgressUid) : null}
      turnedDown={actionData?.inProgressUid !== undefined}
    />
  );
}
