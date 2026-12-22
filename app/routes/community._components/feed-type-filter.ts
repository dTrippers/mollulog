import { COMMUNITY_VISIBLE_POST_TYPES } from "~/views/community";

export type CommunityVisiblePostType = (typeof COMMUNITY_VISIBLE_POST_TYPES)[number];

export const COMMUNITY_POST_TYPE_LABELS: Record<CommunityVisiblePostType, string> = {
  student_review: "학생 평가",
  event_opinion: "이벤트 의견",
  youtube_video: "영상 컨텐츠",
  recruitment_result: "모집 결과",
  walkthrough_timeline: "공략/타임라인",
};

export function isCommunityVisiblePostType(type: string): type is CommunityVisiblePostType {
  return COMMUNITY_VISIBLE_POST_TYPES.includes(type as CommunityVisiblePostType);
}

// The types the address asks for, once each and in the chips' order. Unknown values are ignored.
export function parseSelectedPostTypes(searchParams: URLSearchParams): CommunityVisiblePostType[] {
  const requested = new Set(searchParams.getAll("type").filter(isCommunityVisiblePostType));
  return COMMUNITY_VISIBLE_POST_TYPES.filter((type) => requested.has(type));
}

// The types that get a chip. Walkthroughs have too few posts for one, and recruitment results only have one for a viewer
// who can see them: for a guest, or with the setting that hides them, the chip would open an empty list. Both stay in the
// unfiltered feed. A type the address already selects keeps its chip, so the visitor sees it and can turn it off.
export function getFeedChipTypes(
  selected: readonly CommunityVisiblePostType[],
  { recruitmentResultsVisible }: { recruitmentResultsVisible: boolean },
): CommunityVisiblePostType[] {
  return COMMUNITY_VISIBLE_POST_TYPES.filter((type) => {
    if (selected.includes(type)) {
      return true;
    }
    return type === "recruitment_result" ? recruitmentResultsVisible : type !== "walkthrough_timeline";
  });
}

// What the loader asks the database for: the selected types, or every type when nothing narrows the feed, which is with
// no chip pressed and also with all of them pressed.
export function getFeedQueryPostTypes(
  selected: readonly CommunityVisiblePostType[],
  viewer: { recruitmentResultsVisible: boolean },
): CommunityVisiblePostType[] {
  const narrowed = selected.length > 0 && selected.length < getFeedChipTypes(selected, viewer).length;
  return narrowed ? [...selected] : [...COMMUNITY_VISIBLE_POST_TYPES];
}

// Pressing a type chip adds or removes the type.
export function toggleSelectedPostType(
  selected: readonly CommunityVisiblePostType[],
  type: CommunityVisiblePostType,
): CommunityVisiblePostType[] {
  const next = selected.includes(type) ? selected.filter((current) => current !== type) : [...selected, type];
  return COMMUNITY_VISIBLE_POST_TYPES.filter((current) => next.includes(current));
}

// The feed's address for a selection. Other parameters stay; the page starts over because the list is a different one.
export function buildFeedTypeUrl(searchParams: URLSearchParams, selected: readonly CommunityVisiblePostType[]): string {
  const next = new URLSearchParams(searchParams);
  next.delete("type");
  next.delete("page");
  for (const type of selected) {
    next.append("type", type);
  }
  const query = next.toString();
  return query ? `/community?${query}` : "/community";
}

// The address of one more page of the same list.
export function buildFeedPageUrl(searchParams: URLSearchParams, page: number): string {
  const next = new URLSearchParams(searchParams);
  next.set("page", String(page));
  return `/community?${next.toString()}`;
}

export function parseFeedPage(searchParams: URLSearchParams): number {
  const page = Number.parseInt(searchParams.get("page") ?? "1", 10);
  return Number.isNaN(page) || page < 1 ? 1 : page;
}
