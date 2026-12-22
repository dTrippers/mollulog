import type { ChatScreenPhase } from "./chat-ui-state";

// The page light behind the chat: three soft lights whose place and strength follow the screen's phase. It lives in
// the route, outside the chat that remounts per conversation, so its drift and its move between phases never restart.
// It is fixed under the navigation, clips itself and takes no pointer events (`.v2-chat-aurora` in tailwind.css).
export function ChatAurora({ phase }: { phase: ChatScreenPhase }) {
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
