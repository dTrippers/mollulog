import { useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  flattenTimelineParties,
  useWakeLock,
  WalkthroughTimelineViewer,
} from "~/components/features/walkthrough-timeline";
import { getPostgresWalkthroughTimeline } from "~/db/postgres/walkthrough-timelines";
import { DEMO_WALKTHROUGH_TIMELINE, isDemoWalkthroughTimelineUid } from "~/domain/walkthrough-timeline-demo";
import { routeError } from "~/lib/http-errors";
import { hideOnOwnerOnlyTimeline, type PageShareHandle } from "~/lib/page-share";
import { socialMeta } from "~/lib/seo";
import { getSenseiById, isSenseiProfileVisibleTo } from "~/models/sensei";
import { getAllStudentsMap } from "~/models/student";

export const meta: MetaFunction<typeof loader> = ({ data, location }) => {
  const title = `${data?.title ?? "타임라인"} 실전 뷰어`;
  return [
    { title: `${title} | 몰루로그` },
    { name: "robots", content: "noindex,nofollow" },
    ...socialMeta({ title, pathname: location.pathname }),
  ];
};

// Only the author can open a private timeline, or any timeline of a private profile.
export const handle = { pageShare: hideOnOwnerOnlyTimeline } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const demo = isDemoWalkthroughTimelineUid(params.uid);
  const [storedTimeline, currentUser] = await Promise.all([
    params.uid && !demo ? getPostgresWalkthroughTimeline(env, params.uid, { ctx }) : null,
    getActiveSensei(env, request, ctx),
  ]);
  const timeline = demo ? DEMO_WALKTHROUGH_TIMELINE : storedTimeline;
  if (!timeline || (storedTimeline?.visibility === "private" && storedTimeline.userId !== currentUser?.id)) {
    throw routeError(404, "timeline.not_found", "공략/타임라인을 찾을 수 없어요.");
  }
  const author = storedTimeline ? await getSenseiById(env, storedTimeline.userId, { ctx }) : null;
  if (storedTimeline && (!author || !isSenseiProfileVisibleTo(author, currentUser?.id))) {
    throw routeError(404, "timeline.not_found", "공략/타임라인을 찾을 수 없어요.");
  }
  const students = await getAllStudentsMap(env, true);
  return {
    uid: timeline.uid,
    title: timeline.title,
    // For the share button rule; a private value only reaches the author, the one viewer who can open this page.
    timelineVisibility: timeline.visibility,
    authorProfileVisibility: author?.profileVisibility ?? null,
    parties: timeline.document.parties,
    studentsByUid: Object.fromEntries(Object.entries(students).map(([uid, student]) => [uid, { name: student.name }])),
  };
};

export default function WalkthroughTimelineViewerPage() {
  const { uid, parties, studentsByUid } = useLoaderData<typeof loader>();
  const [currentIndex, setCurrentIndex] = useState(0);
  useWakeLock(true);
  const items = flattenTimelineParties(parties);

  return (
    <main className="fixed inset-0 z-layer-modal overflow-y-auto bg-background">
      <WalkthroughTimelineViewer
        items={items}
        studentsByUid={studentsByUid}
        currentIndex={currentIndex}
        onCurrentIndexChange={setCurrentIndex}
        allowFullscreen
        detailHref={`/timelines/${uid}`}
      />
    </main>
  );
}
