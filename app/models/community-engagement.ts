import type { LikeChangedActionResult } from "~/domain/like";
import type { NestedCommunityComment } from "./community";

export type CommunityPostCommentsChangedActionResult = {
  kind: "communityPostCommentsChanged";
  postUid: string;
  comments: NestedCommunityComment[];
};

// The server could not save a like or a comment. The action answers with this instead of throwing, so the screen can say
// so next to the control instead of the whole page turning into an error page.
export type CommunityEngagementFailedActionResult = {
  kind: "communityEngagementFailed";
  targetUid: string;
};

export type CommunityEngagementActionResult =
  | CommunityPostCommentsChangedActionResult
  | LikeChangedActionResult
  | CommunityEngagementFailedActionResult;

export function isCommunityEngagementActionResult(value: unknown): value is CommunityEngagementActionResult {
  if (!value || typeof value !== "object" || !("kind" in value)) {
    return false;
  }

  if (value.kind === "communityPostCommentsChanged") {
    return (
      "postUid" in value && typeof value.postUid === "string" && "comments" in value && Array.isArray(value.comments)
    );
  }

  if (value.kind === "communityEngagementFailed") {
    return "targetUid" in value && typeof value.targetUid === "string";
  }

  if (value.kind === "likeChanged") {
    return (
      "targetUid" in value &&
      typeof value.targetUid === "string" &&
      "likeCount" in value &&
      typeof value.likeCount === "number" &&
      "liked" in value &&
      typeof value.liked === "boolean"
    );
  }

  return false;
}
