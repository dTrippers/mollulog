import {
  type ActionFunctionArgs,
  type ClientActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  redirect,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import type { LikeChangedActionResult } from "~/domain/like";
import { answerNetworkFailureAsData } from "~/lib/engagement-network-failure";
import { getLogger } from "~/lib/observability.server";
import {
  getCommunityLikeCountsByPostUids,
  getLikedCommunityPostUids,
  setCommunityPostLike,
} from "~/models/community.server";
import type { CommunityEngagementFailedActionResult } from "~/models/community-engagement";

export const loader = async ({ request, params, context }: LoaderFunctionArgs) => {
  const postUid = params.uid;
  if (!postUid) {
    throw new Response("Post UID is required", { status: 400 });
  }

  const env = context.cloudflare.env;
  const currentUser = await getActiveSensei(env, request);
  const [counts, likedPostUids] = await Promise.all([
    getCommunityLikeCountsByPostUids(env, [postUid], currentUser?.id),
    currentUser ? getLikedCommunityPostUids(env, currentUser.id, [postUid]) : new Set<string>(),
  ]);

  return {
    likeCount: counts[postUid] ?? 0,
    liked: likedPostUids.has(postUid),
  };
};

type ActionData = {
  liked: boolean;
};

export const action = async ({ request, params, context }: ActionFunctionArgs) => {
  const postUid = params.uid;
  if (!postUid) {
    throw new Response("Post UID is required", { status: 400 });
  }

  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  try {
    const actionData = await request.json<ActionData>();
    await setCommunityPostLike(env, currentUser.id, postUid, actionData.liked);

    const [counts, likedPostUids] = await Promise.all([
      getCommunityLikeCountsByPostUids(env, [postUid], currentUser.id),
      getLikedCommunityPostUids(env, currentUser.id, [postUid]),
    ]);

    return {
      kind: "likeChanged",
      targetUid: postUid,
      likeCount: counts[postUid] ?? 0,
      liked: likedPostUids.has(postUid),
    } satisfies LikeChangedActionResult;
  } catch (error) {
    // A thrown response (not found, malformed request) stays a response, as in the comments and timelines routes.
    if (error instanceof Response) {
      throw error;
    }
    // The screen restores its count and says the like was not saved, so a failure is answered as data.
    getLogger(env, ctx, { route: "api.community.posts.likes" }).error("Failed to save a community post like", error);
    return data(
      { kind: "communityEngagementFailed", targetUid: postUid } satisfies CommunityEngagementFailedActionResult,
      {
        status: 500,
      },
    );
  }
};

// A request that gets no answer (no connection) is answered as the same failure data, so the screen can say so in place.
export const clientAction = ({ serverAction, params }: ClientActionFunctionArgs) =>
  answerNetworkFailureAsData(() => serverAction(), params.uid ?? "");
