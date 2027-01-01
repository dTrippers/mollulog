import { BookOpenIcon, CalendarIcon } from "@heroicons/react/24/outline";
import { Suspense, use } from "react";
import type {
  ClientLoaderFunctionArgs,
  LoaderFunctionArgs,
  MetaFunction,
  ShouldRevalidateFunction,
} from "react-router";
import { useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type MainStoryView, parseMainStoryView } from "~/domain/story";
import { nowUtcIso, type UtcIsoString } from "~/lib/date-time";
import type { GameText } from "~/lib/game-text";
import { captureClientError } from "~/lib/observability.client";
import { captureServerError, getLogger } from "~/lib/observability.server";
import { isTranslatedLanguage, parseSiteAddress } from "~/lib/site-language";
import { messages as storyMessages } from "~/messages/story/story";
import type { MainStoryVolume } from "~/models/main-story";
import { getTranslatedNamedKoreanMainStories, getKoreanMainStories } from "~/models/main-story.server";
import { MainStoryReleaseOrder, MainStoryReleaseOrderSkeleton } from "./story._components/MainStoryReleaseOrder";
import { MainStoryStoryOrder, MainStoryStoryOrderSkeleton } from "./story._components/MainStoryStoryOrder";
import { StoryEmptyState, StoryListReveal, StoryLoadFailure } from "./story._components/StoryParts";
import { storyScreenMeta } from "./story._components/story-screens";

export const meta: MetaFunction = (args) => storyScreenMeta("main", args);

export type MainStoryLoaderData =
  | { status: "loaded"; mainStories: MainStoryVolume<GameText | null>[]; now: UtcIsoString }
  | { status: "failed"; now: UtcIsoString };

export const loader = async ({ context, request }: LoaderFunctionArgs): Promise<MainStoryLoaderData> => {
  const { env, ctx } = context.cloudflare;
  const now = nowUtcIso();
  try {
    const { language } = parseSiteAddress(new URL(request.url).pathname);
    const mainStories = isTranslatedLanguage(language)
      ? await getTranslatedNamedKoreanMainStories(env, language, { ctx })
      : await getKoreanMainStories(env, { ctx });
    return { status: "loaded", mainStories, now };
  } catch (error) {
    const errorContext = { route: "story.main.loader", operation: "main_stories" };
    getLogger(env, ctx, errorContext).error("Failed to load main stories", error, errorContext);
    captureServerError(error, errorContext);
    return { status: "failed", now };
  }
};

// The server result, handed over un-awaited, so a client navigation shows the screen's skeleton at once. The first
// server render keeps the plain data (clientLoader.hydrate stays unset).
type PendingMainStories = { pending: Promise<MainStoryLoaderData> };
type MainStoryRouteData = MainStoryLoaderData | PendingMainStories;

export const clientLoader = ({ serverLoader }: ClientLoaderFunctionArgs): PendingMainStories => ({
  pending: (serverLoader() as Promise<MainStoryLoaderData>).catch((error: unknown) => {
    captureClientError(error, { source: "story.main.client_loader" });
    return { status: "failed", now: nowUtcIso() };
  }),
});

// Switching the view changes only `?view`, which the loaded list already serves. Any other revalidation, such as
// "다시 시도" on the same URL, loads the list again.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) => {
  const viewChanged = currentUrl.searchParams.get("view") !== nextUrl.searchParams.get("view");
  if (viewChanged && currentUrl.pathname === nextUrl.pathname) {
    const current = new URLSearchParams(currentUrl.search);
    const next = new URLSearchParams(nextUrl.search);
    current.delete("view");
    next.delete("view");
    if (current.toString() === next.toString()) return false;
  }
  return defaultShouldRevalidate;
};

const VIEW_ICONS = {
  story: <BookOpenIcon className="size-4" aria-hidden="true" />,
  release: <CalendarIcon className="size-4" aria-hidden="true" />,
};

export default function MainStoryScreen() {
  const data = useLoaderData() as MainStoryRouteData;
  const t = storyMessages[useSiteLanguage()];
  const tabs = [
    { id: "story", label: t.storyOrder, icon: VIEW_ICONS.story },
    { id: "release", label: t.releaseOrder, icon: VIEW_ICONS.release },
  ];
  const [searchParams, setSearchParams] = useSearchParams();
  const view = parseMainStoryView(searchParams.get("view"));
  const setView = (next: string) => {
    setSearchParams(
      (params) => {
        const updated = new URLSearchParams(params);
        if (next === "release") updated.set("view", "release");
        else updated.delete("view");
        return updated;
      },
      { preventScrollReset: true },
    );
  };
  return (
    <div className="@container min-w-0">
      {/* SectionTabs carries 0.5rem above and below; the padding makes the gap to the list 1rem. */}
      <div className="pb-2">
        <SectionTabs label={t.sortLabel} items={tabs} selectedId={view} onChange={setView} />
      </div>
      <Suspense fallback={<MainStorySkeleton view={view} />}>
        <StoryListReveal animate={"pending" in data}>
          <MainStoryResolved data={data} view={view} />
        </StoryListReveal>
      </Suspense>
    </div>
  );
}

function MainStoryResolved({ data, view }: { data: MainStoryRouteData; view: MainStoryView }) {
  const resolved = "pending" in data ? use(data.pending) : data;
  const revalidator = useRevalidator();
  const t = storyMessages[useSiteLanguage()];
  if (resolved.status === "failed") {
    return <StoryLoadFailure title={t.main.failed} onRetry={() => revalidator.revalidate()} />;
  }
  if (resolved.mainStories.length === 0) {
    return <StoryEmptyState>{t.main.empty}</StoryEmptyState>;
  }
  return view === "release" ? (
    <MainStoryReleaseOrder volumes={resolved.mainStories} now={resolved.now} />
  ) : (
    <MainStoryStoryOrder volumes={resolved.mainStories} now={resolved.now} />
  );
}

function MainStorySkeleton({ view }: { view: MainStoryView }) {
  return view === "release" ? <MainStoryReleaseOrderSkeleton /> : <MainStoryStoryOrderSkeleton />;
}
