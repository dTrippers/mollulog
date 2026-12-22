import {
  type ActionFunctionArgs,
  type ClientActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  redirect,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { answerNetworkFailureAsData } from "~/lib/engagement-network-failure";
import { getLogger } from "~/lib/observability.server";
import {
  createCommunityComment,
  deleteCommunityComment,
  getNestedCommunityComments,
  updateCommunityComment,
} from "~/models/community.server";
import type {
  CommunityEngagementFailedActionResult,
  CommunityPostCommentsChangedActionResult,
} from "~/models/community-engagement";

export const loader = async ({ request, params, context }: LoaderFunctionArgs) => {
  const postUid = params.uid;
  if (!postUid) {
    throw new Response("Post UID is required", { status: 400 });
  }

  const env = context.cloudflare.env;
  const currentUser = await getActiveSensei(env, request);
  return getNestedCommunityComments(env, postUid, currentUser?.id);
};

export type ActionData = {
  action: "create" | "createSubcomment" | "update" | "delete";
  body?: string;
  visibility?: "private" | "public";
  parentCommentUid?: string;
  commentUid?: string;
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
    if (actionData.action === "create") {
      if (!actionData.body) {
        throw new Response("Body is required", { status: 400 });
      }

      await createCommunityComment(env, currentUser.id, postUid, actionData.body, actionData.visibility ?? "public");
    } else if (actionData.action === "createSubcomment") {
      if (!actionData.body || !actionData.parentCommentUid) {
        throw new Response("Body and parentCommentUid are required", { status: 400 });
      }

      await createCommunityComment(
        env,
        currentUser.id,
        postUid,
        actionData.body,
        "public",
        actionData.parentCommentUid,
      );
    } else if (actionData.action === "update") {
      if (!actionData.commentUid || !actionData.body) {
        throw new Response("CommentUid and body are required", { status: 400 });
      }

      await updateCommunityComment(
        env,
        currentUser.id,
        actionData.commentUid,
        actionData.body,
        actionData.visibility ?? "public",
      );
    } else if (actionData.action === "delete") {
      if (!actionData.commentUid) {
        throw new Response("CommentUid is required", { status: 400 });
      }

      await deleteCommunityComment(env, currentUser.id, actionData.commentUid);
    } else {
      throw new Response("Invalid action", { status: 400 });
    }
  } catch (error) {
    // A malformed request is the caller's bug and stays a thrown response. A save that fails is answered as data, so the
    // screen keeps the typed text and says the comment was not saved.
    if (error instanceof Response) {
      throw error;
    }
    getLogger(env, ctx, { route: "api.community.posts.comments" }).error("Failed to save a community comment", error);
    return data(
      { kind: "communityEngagementFailed", targetUid: postUid } satisfies CommunityEngagementFailedActionResult,
      {
        status: 500,
      },
    );
  }

  // The write went through. Only the write may answer "not saved": a screen that is told so keeps the draft open and
  // offers it for sending again, which would post the comment twice. A failed read-back is an error page, as before.
  try {
    return {
      kind: "communityPostCommentsChanged",
      postUid,
      comments: await getNestedCommunityComments(env, postUid, currentUser.id),
    } satisfies CommunityPostCommentsChangedActionResult;
  } catch (error) {
    getLogger(env, ctx, { route: "api.community.posts.comments" }).error(
      "A community comment was saved but the thread could not be read back",
      error,
    );
    throw new Response("The comment was saved, but the comments could not be loaded", { status: 500 });
  }
};

// A request that gets no answer (no connection) is answered as the same failure data, so the screen can say so in place.
export const clientAction = ({ serverAction, params }: ClientActionFunctionArgs) =>
  answerNetworkFailureAsData(() => serverAction(), params.uid ?? "");
