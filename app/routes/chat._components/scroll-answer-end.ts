const CHECK_MS = 150;
const MAX_CHECKS = 14;
const USER_SCROLL_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

// Brings the end of an answer above the composer that lies over the page's bottom. An answer that already ends there does
// not move. WebKit sometimes drops a smooth scroll halfway, so the scroll starts again when it stands still too early,
// until the answer is clear, the visitor takes over, or about two seconds pass. Returns a function that stops it.
export function scrollAnswerEndAboveComposer(answer: Element, composer: Element): () => void {
  const covered = () => answer.getBoundingClientRect().bottom > composer.getBoundingClientRect().top;
  if (!covered()) return () => {};

  const scroll = () => answer.scrollIntoView({ behavior: "smooth", block: "end" });
  let checks = 0;
  let lastBottom = answer.getBoundingClientRect().bottom;
  const stop = () => {
    window.clearInterval(timer);
    for (const type of USER_SCROLL_EVENTS) window.removeEventListener(type, stop);
  };
  const timer = window.setInterval(() => {
    checks += 1;
    if (!covered() || checks > MAX_CHECKS) {
      stop();
      return;
    }
    const { bottom } = answer.getBoundingClientRect();
    if (Math.abs(bottom - lastBottom) < 1) scroll();
    lastBottom = bottom;
  }, CHECK_MS);
  for (const type of USER_SCROLL_EVENTS) window.addEventListener(type, stop, { passive: true });
  scroll();
  return stop;
}
