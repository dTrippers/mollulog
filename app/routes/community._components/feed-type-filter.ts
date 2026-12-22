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

// The types the address asks for, once each and in the chips' order. Unknown values are ignored. An address with none,
// or with all five, is the unfiltered feed and reads as an empty list.
export function parseSelectedPostTypes(searchParams: URLSearchParams): CommunityVisiblePostType[] {
  const requested = new Set(searchParams.getAll("type").filter(isCommunityVisiblePostType));
  const selected = COMMUNITY_VISIBLE_POST_TYPES.filter((type) => requested.has(type));
  return selected.length === COMMUNITY_VISIBLE_POST_TYPES.length ? [] : selected;
}

// What the loader asks the database for: the selected types, or all of them when nothing narrows the feed.
export function getFeedQueryPostTypes(selected: readonly CommunityVisiblePostType[]): CommunityVisiblePostType[] {
  return selected.length === 0 ? [...COMMUNITY_VISIBLE_POST_TYPES] : [...selected];
}

// Pressing a type chip. From the unfiltered feed it narrows to just that type, otherwise it adds or removes the type.
// Ending with none, or with all five, is the unfiltered feed again.
export function toggleSelectedPostType(
  selected: readonly CommunityVisiblePostType[],
  type: CommunityVisiblePostType,
): CommunityVisiblePostType[] {
  if (selected.length === 0) {
    return [type];
  }
  const next = selected.includes(type) ? selected.filter((current) => current !== type) : [...selected, type];
  const ordered = COMMUNITY_VISIBLE_POST_TYPES.filter((current) => next.includes(current));
  return ordered.length === COMMUNITY_VISIBLE_POST_TYPES.length ? [] : ordered;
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
