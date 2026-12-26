import { describe, expect, it } from "@jest/globals";
import {
  type ChatAnswerFeedback,
  type ChatFeedbackReason,
  chatAnswerFeedbackEquals,
  chatAnswerFeedbackHasDetail,
  parseChatAnswerFeedback,
  withChatFeedback,
} from "~/domain/chat-feedback";

describe("parseChatAnswerFeedback", () => {
  it("reads a good rating and ignores anything sent with it", () => {
    expect(parseChatAnswerFeedback({ rating: "good", reasons: ["bogus"], comment: 4 })).toEqual({ rating: "good" });
  });

  it("reads each reason code once in a fixed order and trims the comment", () => {
    expect(
      parseChatAnswerFeedback({ rating: "bad", reasons: ["unclear", "off_topic", "unclear"], comment: " 말해요 \n" }),
    ).toEqual({ rating: "bad", reasons: ["off_topic", "unclear"], comment: "말해요" });
  });

  it("makes an empty or missing comment null and missing reasons empty", () => {
    expect(parseChatAnswerFeedback({ rating: "bad", comment: "  " })).toEqual({
      rating: "bad",
      reasons: [],
      comment: null,
    });
    expect(parseChatAnswerFeedback({ rating: "bad", reasons: [], comment: null })).toEqual({
      rating: "bad",
      reasons: [],
      comment: null,
    });
  });

  it.each([
    null,
    undefined,
    "bad",
    [],
    {},
    { rating: "meh" },
    { rating: "bad", reasons: "incorrect" },
    { rating: "bad", reasons: ["wrong"] },
    { rating: "bad", reasons: [null] },
    { rating: "bad", comment: 1 },
  ])("refuses %j", (value) => {
    expect(parseChatAnswerFeedback(value)).toBeUndefined();
  });
});

describe("chat answer feedback helpers", () => {
  const bad = (reasons: ChatFeedbackReason[], comment: string | null): ChatAnswerFeedback => ({
    rating: "bad",
    reasons,
    comment,
  });

  it("compares by value", () => {
    expect(chatAnswerFeedbackEquals(null, null)).toBe(true);
    expect(chatAnswerFeedbackEquals(null, { rating: "good" })).toBe(false);
    expect(chatAnswerFeedbackEquals({ rating: "good" }, { rating: "good" })).toBe(true);
    expect(chatAnswerFeedbackEquals({ rating: "good" }, bad([], null))).toBe(false);
    expect(chatAnswerFeedbackEquals(bad(["incorrect"], "a"), bad(["incorrect"], "a"))).toBe(true);
    expect(chatAnswerFeedbackEquals(bad(["incorrect"], "a"), bad(["incorrect"], null))).toBe(false);
    expect(chatAnswerFeedbackEquals(bad(["incorrect"], null), bad(["unclear"], null))).toBe(false);
  });

  it("says a bad rating has detail only with a reason or a comment", () => {
    expect(chatAnswerFeedbackHasDetail(null)).toBe(false);
    expect(chatAnswerFeedbackHasDetail({ rating: "good" })).toBe(false);
    expect(chatAnswerFeedbackHasDetail(bad([], null))).toBe(false);
    expect(chatAnswerFeedbackHasDetail(bad(["unclear"], null))).toBe(true);
    expect(chatAnswerFeedbackHasDetail(bad([], "글"))).toBe(true);
  });

  it("puts ratings on the messages they belong to and leaves the others alone", () => {
    const messages = [{ uid: "m1" }, { uid: "m2" }, { uid: "m3" }];
    const rated = withChatFeedback(messages, new Map<string, ChatAnswerFeedback>([["m2", { rating: "good" }]]));
    expect(rated).toEqual([{ uid: "m1" }, { uid: "m2", feedback: { rating: "good" } }, { uid: "m3" }]);
    expect(rated[0]).not.toHaveProperty("feedback");
  });
});
