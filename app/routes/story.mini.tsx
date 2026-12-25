import { Suspense, use } from "react";
import type { ClientLoaderFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData, useRevalidator } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { formatEpisodeCount } from "~/domain/story";
import { nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import { captureClientError } from "~/lib/observability.client";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { parseSiteAddress } from "~/lib/site-language";
import { messages as storyMessages } from "~/messages/story/story";
import { getMiniStoryList, type MiniStoryListItem } from "~/views/stories.server";
import {
  StoryDateCell,
  StoryEmptyState,
  StoryGameName,
  StoryListBlock,
  StoryListReveal,
  StoryLoadFailure,
  StoryName,
  StoryRowSkeleton,
  storyRowClassName,
} from "./story._components/StoryParts";
import { storyScreenMeta } from "./story._components/story-screens";

export const meta: MetaFunction = (args) => storyScreenMeta("mini", args);

export type MiniStoryLoaderData =
  | { status: "loaded"; stories: MiniStoryListItem[]; now: UtcIsoString }
  | { status: "failed"; now: UtcIsoString };

export const loader = async ({ context, request }: LoaderFunctionArgs): Promise<MiniStoryLoaderData> => {
  const { env, ctx } = context.cloudflare;
  const now = nowUtcIso();
  try {
    const { language } = parseSiteAddress(new URL(request.url).pathname);
    const stories = await getMiniStoryList(env, { ctx, language });
    return { status: "loaded", stories, now };
  } catch (error) {
    const errorContext = { route: "story.mini.loader", operation: "mini_stories" };
    getLogger(env, ctx, errorContext).error("Failed to load mini stories", error, errorContext);
    captureServerError(error, errorContext);
    return { status: "failed", now };
  }
};

// The server result, handed over un-awaited, so a client navigation shows the screen's skeleton at once.
type PendingMiniStories = { pending: Promise<MiniStoryLoaderData> };
type MiniStoryRouteData = MiniStoryLoaderData | PendingMiniStories;

export const clientLoader = ({ serverLoader }: ClientLoaderFunctionArgs): PendingMiniStories => ({
  pending: (serverLoader() as Promise<MiniStoryLoaderData>).catch((error: unknown) => {
    captureClientError(error, { source: "story.mini.client_loader" });
    return { status: "failed", now: nowUtcIso() };
  }),
});

export default function MiniStoryScreen() {
  const data = useLoaderData() as MiniStoryRouteData;
  return (
    <div className="@container min-w-0">
      <Suspense fallback={<MiniStorySkeleton />}>
        <StoryListReveal animate={"pending" in data}>
          <MiniStoryResolved data={data} />
        </StoryListReveal>
      </Suspense>
    </div>
  );
}

function MiniStoryResolved({ data }: { data: MiniStoryRouteData }) {
  const language = useSiteLanguage();
  const resolved = "pending" in data ? use(data.pending) : data;
  const revalidator = useRevalidator();
  const t = storyMessages[useSiteLanguage()];
  if (resolved.status === "failed") {
    return <StoryLoadFailure title={t.mini.failed} onRetry={() => revalidator.revalidate()} />;
  }
  if (resolved.stories.length === 0) {
    return <StoryEmptyState>{t.mini.empty}</StoryEmptyState>;
  }
  return (
    <StoryListBlock>
      {resolved.stories.map((story) => (
        <div key={story.uid} className={storyRowClassName}>
          <StoryName
            name={<StoryGameName name={story.title} className="text-v2-fg" />}
            episodes={formatEpisodeCount(story.episodeCount, language)}
          />
          <StoryDateCell releasedAt={story.releasedAt} now={resolved.now} />
        </div>
      ))}
    </StoryListBlock>
  );
}

const SKELETON_ROWS = ["52%", "38%", "64%", "44%", "56%", "40%"];

function MiniStorySkeleton() {
  return (
    <div aria-hidden="true">
      <StoryListBlock>
        {SKELETON_ROWS.map((width, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed skeleton
          <StoryRowSkeleton key={index} width={width} />
        ))}
      </StoryListBlock>
    </div>
  );
}
