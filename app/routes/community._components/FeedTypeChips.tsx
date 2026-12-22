import { useNavigate, useSearchParams } from "react-router";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { COMMUNITY_VISIBLE_POST_TYPES } from "~/views/community";
import {
  buildFeedTypeUrl,
  COMMUNITY_POST_TYPE_LABELS,
  type CommunityVisiblePostType,
  toggleSelectedPostType,
} from "./feed-type-filter";

// The feed's kinds as buttons. "모든 컨텐츠" is on while nothing narrows the feed. Each press goes to the new address,
// which starts the list over from its first page.
export function FeedTypeChips({ selected }: { selected: readonly CommunityVisiblePostType[] }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const unfiltered = selected.length === 0;

  const go = (next: readonly CommunityVisiblePostType[]) => {
    navigate(buildFeedTypeUrl(searchParams, next));
    trackGoogleAnalyticsEvent("filter_apply", { scope: "community", filter: "type" });
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> sizes itself to its content, which breaks the row's horizontal scroll on a phone.
    <div
      role="group"
      aria-label="컨텐츠 종류"
      className="relative flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] @max-[48rem]/page-available:px-(--v2-gutter) [&::-webkit-scrollbar]:hidden"
    >
      <ToggleChip
        pressed={unfiltered}
        onPressedChange={() => {
          if (!unfiltered) {
            go([]);
          }
        }}
        className="shrink-0 px-3"
      >
        모든 컨텐츠
      </ToggleChip>
      {COMMUNITY_VISIBLE_POST_TYPES.map((type) => (
        <ToggleChip
          key={type}
          pressed={selected.includes(type)}
          onPressedChange={() => go(toggleSelectedPostType(selected, type))}
          className="shrink-0 px-3"
        >
          {COMMUNITY_POST_TYPE_LABELS[type]}
        </ToggleChip>
      ))}
    </div>
  );
}
