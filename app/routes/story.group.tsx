import { Suspense, use } from "react";
import type { ClientLoaderFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { DirectoryViewerFailureNotice } from "~/components/v2/features/students/DirectoryViewerFailureNotice";
import { Button } from "~/components/v2/primitives/Button";
import { useSignIn } from "~/contexts/SignInProvider";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { captureClientError } from "~/lib/observability.client";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import { type GroupStoryListItem, type GroupStoryPersonalStatus, getGroupStoryList } from "~/views/stories.server";
import { GroupStoryBlock, GroupStorySkeleton } from "./story._components/GroupStoryBlock";
import { StoryEmptyState, StoryListReveal, StoryLoadFailure } from "./story._components/StoryParts";
import { storyMessages } from "./story._components/story-messages";
import { storyScreenMeta } from "./story._components/story-screens";

export const meta: MetaFunction = (args) => storyScreenMeta("group", args);

export type GroupStoryLoaderData =
  | { status: "loaded"; stories: GroupStoryListItem[]; personalStatus: GroupStoryPersonalStatus; now: UtcIsoString }
  | { status: "failed"; now: UtcIsoString };

export const loader = async ({ context, request }: LoaderFunctionArgs): Promise<GroupStoryLoaderData> => {
  const { env, ctx } = context.cloudflare;
  const now = nowUtcIso();
  const logger = getLogger(env, ctx, { route: "story.group.loader" });
  const reportFailure = (operation: string, error: unknown) => {
    const errorContext = { route: "story.group.loader", operation };
    logger.error("Failed to load group story data", error, errorContext);
    captureServerError(error, errorContext);
  };
  // A failed sign-in read leaves the stories readable; only the recruitment marks are missing, as on the student
  // directory.
  const sensei = await getActiveSensei(env, request, ctx).then(
    (user) => (user ? { id: user.id } : null),
    (error: unknown) => {
      reportFailure("auth", error);
      return "failed" as const;
    },
  );
  try {
    const { language } = parseSiteAddress(new URL(request.url).pathname);
    const list = await getGroupStoryList(env, sensei, undefined, language);
    if (list.personalError !== undefined) reportFailure("personal_records", list.personalError);
    return { status: "loaded", stories: list.stories, personalStatus: list.personalStatus, now };
  } catch (error) {
    reportFailure("group_stories", error);
    return { status: "failed", now };
  }
};

// The server result, handed over un-awaited, so a client navigation shows the screen's skeleton at once.
type PendingGroupStories = { pending: Promise<GroupStoryLoaderData> };
type GroupStoryRouteData = GroupStoryLoaderData | PendingGroupStories;

export const clientLoader = ({ serverLoader }: ClientLoaderFunctionArgs): PendingGroupStories => ({
  pending: (serverLoader() as Promise<GroupStoryLoaderData>).catch((error: unknown) => {
    captureClientError(error, { source: "story.group.client_loader" });
    return { status: "failed", now: nowUtcIso() };
  }),
});

export default function GroupStoryScreen() {
  const data = useLoaderData() as GroupStoryRouteData;
  return (
    <div className="@container min-w-0">
      <Suspense fallback={<GroupStorySkeleton />}>
        <StoryListReveal animate={"pending" in data}>
          <GroupStoryResolved data={data} />
        </StoryListReveal>
      </Suspense>
    </div>
  );
}

function GroupStoryResolved({ data }: { data: GroupStoryRouteData }) {
  const resolved = "pending" in data ? use(data.pending) : data;
  const revalidator = useRevalidator();
  const t = storyMessages[useSiteLanguage()];
  const { showSignIn } = useSignIn();
  if (resolved.status === "failed") {
    return <StoryLoadFailure title={t.group.failed} onRetry={() => revalidator.revalidate()} />;
  }
  if (resolved.stories.length === 0) {
    return <StoryEmptyState>{t.group.empty}</StoryEmptyState>;
  }
  return (
    <>
      {resolved.personalStatus === "signed-out" ? (
        <div className="mb-3 flex min-h-10 items-center gap-2 rounded-md bg-v2-inset py-1.5 pr-1.5 pl-3">
          <p className="min-w-0 flex-1 text-sm text-v2-fg-secondary">{t.signInPrompt}</p>
          <Button variant="primary" size="sm" onClick={showSignIn}>
            {t.signIn}
          </Button>
        </div>
      ) : null}
      {resolved.personalStatus === "failed" ? (
        <DirectoryViewerFailureNotice onRetry={() => revalidator.revalidate()} />
      ) : null}
      <div className="flex flex-col gap-2">
        {resolved.stories.map((story) => (
          <GroupStoryBlock
            key={story.uid}
            story={story}
            recordsLoaded={resolved.personalStatus === "loaded"}
            now={resolved.now}
          />
        ))}
      </div>
    </>
  );
}
