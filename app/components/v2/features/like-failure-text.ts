import { defineMessages } from "~/lib/messages";

// Said next to a like button whose like the server could not save.
export const LIKE_FAILED_TEXT = "좋아요를 반영하지 못했어요.";

export const likeFailureMessages = defineMessages({
  ko: { likeFailed: LIKE_FAILED_TEXT },
  en: { likeFailed: "Couldn't save your like." },
});
