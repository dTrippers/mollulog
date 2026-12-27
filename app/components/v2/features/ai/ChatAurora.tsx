// The phases of an Arona Intelligence screen that the light follows.
export type ChatAuroraPhase = "start" | "answering" | "answered" | "failed";

// The page light behind an Arona Intelligence screen: three soft lights whose place and strength follow the screen's
// phase. It sits directly in V2Page, outside whatever remounts, so its drift and its move between phases never restart.
// It is fixed under the navigation, clips itself and takes no pointer events (`.v2-chat-aurora` in tailwind.css).
export function ChatAurora({ phase }: { phase: ChatAuroraPhase }) {
  return (
    <div className="v2-chat-aurora" data-phase={phase} aria-hidden="true">
      <div className="v2-chat-aurora-layer">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
