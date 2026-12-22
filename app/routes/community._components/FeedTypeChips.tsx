import { useEffect, useRef } from "react";
import { useNavigate, useNavigation, useSearchParams } from "react-router";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { COMMUNITY_VISIBLE_POST_TYPES } from "~/views/community";
import {
  buildFeedTypeUrl,
  COMMUNITY_POST_TYPE_LABELS,
  type CommunityVisiblePostType,
  parseSelectedPostTypes,
  toggleSelectedPostType,
} from "./feed-type-filter";

// Brings the first selected button fully into view by moving only the row's own scroll position: the page does not
// scroll, no focus moves, and a button that is already visible leaves the row where it is.
function showFirstSelected(row: HTMLElement) {
  const chip = row.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!chip || row.scrollWidth <= row.clientWidth) {
    return;
  }
  const rowRect = row.getBoundingClientRect();
  const chipRect = chip.getBoundingClientRect();
  const style = getComputedStyle(row);
  const start = rowRect.left + (Number.parseFloat(style.paddingLeft) || 0);
  const end = rowRect.right - (Number.parseFloat(style.paddingRight) || 0);
  if (chipRect.left < start) {
    row.scrollLeft += chipRect.left - start;
  } else if (chipRect.right > end) {
    row.scrollLeft += chipRect.right - end;
  }
}

// The feed's kinds as buttons. "모든 컨텐츠" is on while nothing narrows the feed. Each press goes to the new address,
// which starts the list over from its first page. While that navigation is pending, the buttons already show (and the
// next press builds on) the address being loaded, so a quick second tap does not drop the first.
export function FeedTypeChips({ selected: loaded }: { selected: readonly CommunityVisiblePostType[] }) {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const rowRef = useRef<HTMLDivElement | null>(null);
  const pressedByVisitorRef = useRef(false);
  const pending =
    navigation.state !== "idle" && navigation.location?.pathname === "/community" ? navigation.location : null;
  const params = pending ? new URLSearchParams(pending.search) : searchParams;
  const selected = pending ? parseSelectedPostTypes(params) : loaded;
  const unfiltered = selected.length === 0;
  const selectionKey = selected.join(",");

  // The first selected button shows on the first draw and whenever the selection changes by other means than a press
  // (the back button): a button the visitor just pressed is under their finger and stays where it is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs for a new selection only
  useEffect(() => {
    if (pressedByVisitorRef.current) {
      pressedByVisitorRef.current = false;
      return;
    }
    if (rowRef.current) {
      showFirstSelected(rowRef.current);
    }
  }, [selectionKey]);

  const go = (next: readonly CommunityVisiblePostType[]) => {
    pressedByVisitorRef.current = true;
    navigate(buildFeedTypeUrl(params, next));
    trackGoogleAnalyticsEvent("filter_apply", { scope: "community", filter: "type" });
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> sizes itself to its content, which breaks the row's horizontal scroll on a phone.
    <div
      ref={rowRef}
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
