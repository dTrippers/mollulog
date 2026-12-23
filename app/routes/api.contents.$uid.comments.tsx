import { type ActionFunctionArgs, type LoaderFunctionArgs, redirect } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { captureServerError, getLogger } from "~/lib/observability.server";
import type { NestedComment } from "~/models/content";
import {
  createComment,
  createSubcomment,
  deleteComment,
  getContentRecruitmentPeriod,
  getNestedContentComments,
  pinComment,
  unpinComment,
  updateComment,
} from "~/models/content.server";
import {
  classifyAndPersistRecruitmentOpinion,
  skipRecruitmentOpinionClassification,
} from "~/models/recruitment-opinion-classifier.server";
import { getHideRecruitmentOpinions } from "~/models/sensei";

export type CommentResponse = {
  comments: NestedComment[];
  unavailable: boolean;
};

async function getCommentsResponse(
  env: Env,
  contentUid: string,
  currentUser: Awaited<ReturnType<typeof getActiveSensei>>,
  ctx: ExecutionContext,
): Promise<CommentResponse> {
  const logger = getLogger(env, ctx, { route: "api.contents.comments", contentUid });
  try {
    const options = {
      hideRecruitmentOpinions: await getHideRecruitmentOpinions(env, currentUser, { ctx }),
      ctx,
    };
    return { comments: await getNestedContentComments(env, contentUid, currentUser, options), unavailable: false };
  } catch (error) {
    const errorContext = {
      route: "api.contents.comments",
      operation: "comments",
      contentUid,
      signedIn: currentUser !== null,
    };
    logger.error("Failed to load content comments", error, errorContext);
    captureServerError(error, errorContext);
    return { comments: [], unavailable: true };
  }
}

export const loader = async ({ request, params, context }: LoaderFunctionArgs) => {
  const contentUid = params.uid;
  if (!contentUid) {
    throw new Response("Content UID is required", { status: 400 });
  }

  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  return getCommentsResponse(env, contentUid, currentUser, ctx);
};

// Each classification is a paid model call, so each Sensei has a limit on them. A refused one still keeps the opinion.
// The key prefix keeps this count apart from the questions counted by the same limiter.
async function classifyWithinLimit(
  env: Env,
  userId: number,
  job: { postUid: string; body: string },
  ctx: ExecutionContext,
): Promise<void> {
  const { success } = await env.QUESTION_RATE_LIMITER.limit({ key: `opinion:${userId}` });
  if (success) await classifyAndPersistRecruitmentOpinion(env, job, ctx);
  else await skipRecruitmentOpinionClassification(env, job, ctx);
}

// The request body is only typed, not checked: a stored value that is not a string breaks every screen showing it.
function isBodyText(body: unknown): body is string {
  return typeof body === "string" && body.length > 0;
}

export type ActionData = {
  action: "create" | "createSubcomment" | "update" | "delete" | "pin" | "unpin";
  body?: string;
  visibility?: "private" | "public";
  parentCommentUid?: string;
  commentUid?: string;
};

export const action = async ({ request, params, context }: ActionFunctionArgs) => {
  const contentUid = params.uid;
  if (!contentUid) {
    throw new Response("Content UID is required", { status: 400 });
  }

  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  if (!currentUser) {
    return redirect("/unauthorized");
  }

  const actionData = await request.json<ActionData>();
  const recruitmentPeriod =
    actionData.action === "create" ? await getContentRecruitmentPeriod(env, contentUid, { ctx }) : null;
  const commentOptions = { recruitmentPeriodStartAt: recruitmentPeriod?.startAt ?? null, ctx };
  if (actionData.action === "create") {
    if (!isBodyText(actionData.body)) {
      throw new Response("Body is required", { status: 400 });
    }
    const commentUid = await createComment(
      env,
      currentUser.id,
      contentUid,
      actionData.body,
      actionData.visibility ?? "private",
      commentOptions,
    );
    if (recruitmentPeriod && Date.now() >= new Date(recruitmentPeriod.startAt).getTime()) {
      ctx.waitUntil(classifyWithinLimit(env, currentUser.id, { postUid: commentUid, body: actionData.body }, ctx));
    }
  } else if (actionData.action === "createSubcomment") {
    if (!isBodyText(actionData.body) || !actionData.parentCommentUid) {
      throw new Response("Body and parentCommentUid are required", { status: 400 });
    }
    await createSubcomment(
      env,
      currentUser.id,
      contentUid,
      actionData.parentCommentUid,
      actionData.body,
      actionData.visibility ?? "private",
      commentOptions,
    );
  } else if (actionData.action === "update") {
    if (!actionData.commentUid || !isBodyText(actionData.body)) {
      throw new Response("CommentUid and body are required", { status: 400 });
    }
    const classificationJob = await updateComment(
      env,
      currentUser.id,
      contentUid,
      actionData.commentUid,
      actionData.body,
      actionData.visibility ?? "private",
      { ctx },
    );
    if (classificationJob) {
      ctx.waitUntil(classifyWithinLimit(env, currentUser.id, classificationJob, ctx));
    }
  } else if (actionData.action === "delete") {
    if (!actionData.commentUid) {
      throw new Response("CommentUid is required", { status: 400 });
    }
    await deleteComment(env, currentUser.id, actionData.commentUid);
  } else if (actionData.action === "pin") {
    if (!actionData.commentUid) {
      throw new Response("CommentUid is required", { status: 400 });
    }
    await pinComment(env, currentUser.id, contentUid, actionData.commentUid);
  } else if (actionData.action === "unpin") {
    await unpinComment(env, currentUser.id, contentUid);
  } else {
    throw new Response("Invalid action", { status: 400 });
  }

  // Return updated comments
  return getCommentsResponse(env, contentUid, currentUser, ctx);
};
