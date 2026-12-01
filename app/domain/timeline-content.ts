import type { TimelineContentNameI18n } from "~/domain/timeline-content-name-i18n";
import { selectTimelineContentName } from "~/domain/timeline-content-name-i18n";
import type { UtcIsoString } from "~/lib/date-time";

export type TimelineContentType =
  | "live"
  | "event"
  | "mini_event"
  | "pickup"
  | "main_story"
  | "mini_story"
  | "ko_voice"
  | "campaign"
  | "joint_firing_drill"
  | "raid"
  | "total_assault"
  | "elimination"
  | "unlimit"
  | "allied"; // 하위 호환

export type RunType = "first" | "rerun" | "permanent";

export type TimelineContentVideo = {
  title: string;
  youtube: string;
  start: number | null;
};

export type TimelineContent = {
  uid: string;
  name: string;
  nameI18n: TimelineContentNameI18n;
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
  endless: boolean;
  imageUrl: string | null;
  imageBlurhash: string | null;
  videos: TimelineContentVideo[];
  contentType: TimelineContentType;
  runType: RunType;
  occurrence: number | null;
  contentUid: string | null;
  shopContentUid: string | null;
  /**
   * The BAQL group of the content's confirmed `timeline_content_recruitment_groups` row (one with a
   * `recruitment_group_uid`), or null when it has none.
   */
  recruitmentGroupUid: string | null;
  /**
   * That row's `student_uids`: the group's students this content's page shows. Null shows every student of the group,
   * and a content without a confirmed row has null.
   */
  recruitmentGroupStudentUids: string[] | null;
  confirmed: boolean;
  isSpoiler: boolean;
  tags: string[];
  earnablePyroxene: number | null;
  featuredUntil: UtcIsoString | null;
};

export type RawTimelineContent = Omit<TimelineContent, "name">;

export function toTimelineContent(raw: RawTimelineContent): TimelineContent {
  const name = selectTimelineContentName(raw.nameI18n);
  if (!name) {
    throw new Error(
      `timeline content name is missing: uid=${raw.uid}, contentType=${raw.contentType}, contentUid=${raw.contentUid ?? "null"}`,
    );
  }

  return { ...raw, name };
}

/**
 * The BAQL event uid whose logo a non-raid timeline row shows: its `content_uid`, or, for a row without one, the event
 * whose shop it carries (`shop_content_uid`).
 */
export function timelineContentLogoUid(content: Pick<TimelineContent, "contentUid" | "shopContentUid">): string | null {
  return content.contentUid ?? content.shopContentUid;
}
