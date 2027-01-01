/**
 * @jest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { scrollAnswerEndAboveComposer } from "~/routes/chat._components/scroll-answer-end";

// The composer's top edge is at 300. `bottom` is where the answer ends on the screen.
function setUp(bottom: number) {
  const state = { bottom };
  const answer = document.createElement("div");
  answer.getBoundingClientRect = () => ({ bottom: state.bottom }) as DOMRect;
  const scroll = jest.fn();
  answer.scrollIntoView = scroll;
  const composer = document.createElement("div");
  composer.getBoundingClientRect = () => ({ top: 300 }) as DOMRect;
  return { state, answer, composer, scroll };
}

describe("scrollAnswerEndAboveComposer", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("does not move an answer that already ends above the composer", () => {
    const { answer, composer, scroll } = setUp(280);
    scrollAnswerEndAboveComposer(answer, composer);
    jest.advanceTimersByTime(3000);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("starts again when the scroll stands still before the end, and ends once the answer is clear", () => {
    const { state, answer, composer, scroll } = setUp(900);
    scrollAnswerEndAboveComposer(answer, composer);
    expect(scroll).toHaveBeenCalledTimes(1);
    state.bottom = 500;
    jest.advanceTimersByTime(150);
    expect(scroll).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(150);
    expect(scroll).toHaveBeenCalledTimes(2);
    state.bottom = 280;
    jest.advanceTimersByTime(3000);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("leaves the page to a visitor who scrolls", () => {
    const { answer, composer, scroll } = setUp(900);
    scrollAnswerEndAboveComposer(answer, composer);
    window.dispatchEvent(new Event("touchstart"));
    jest.advanceTimersByTime(3000);
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
