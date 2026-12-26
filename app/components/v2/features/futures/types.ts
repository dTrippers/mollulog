import type { ContentNameSegments } from "~/domain/english-content-name";
import type { EventImage } from "~/domain/event-image";
import type { RecruitmentPeriod } from "~/domain/recruitment-period-notice";
import type { Attack, Defense, Terrain } from "~/graphql/graphql";
import type { UtcIsoString } from "~/lib/date-time";
import type { ContentCommentSummary } from "~/models/content";
import type { EventType, RaidType } from "~/models/content.d";
import type { FutureStudentEntry } from "../students/types";

export type FutureBannerId = "student-analysis" | "pending-student-favorite";

export type FutureRaidView = {
  raidType: RaidType;
  seasonIndex?: number;
  boss: string;
  /** The boss's Korean name, else its Japanese one; null with neither. The English site takes the English name. */
  name: string | null;
  terrain: Terrain;
  attackType: Attack | null;
  defenseTypes: { defenseType: Defense; difficulty: string | null }[];
};

export type FutureOpinionState = {
  // Undefined while the summary loads. Null when it could not be loaded.
  summary: ContentCommentSummary | null | undefined;
};

// One content as the 2.0 views render it. The route builds it from the loader data and the viewer's local state.
export type FutureViewContent = {
  uid: string;
  name: string;
  /** The runs of `name` on the English site, each with its own language. Korean titles have none. */
  nameSegments?: ContentNameSegments;
  contentType: EventType | RaidType;
  runType: "first" | "rerun" | "permanent";
  since: UtcIsoString;
  until: UtcIsoString | null;
  endless: boolean;
  confirmed: boolean;
  isSpoiler: boolean;
  tags: string[];
  minigameType: string | null;
  // The BAQL event image (`timelineContentEventImage`). Raids use the boss image instead.
  eventImage: EventImage | null;
  raid: FutureRaidView | null;
  link: string;
  linkable: boolean;
  navigationState: unknown;
  recruitmentGroupUid: string | null;
  recruitmentPeriod: RecruitmentPeriod | null;
  students: FutureStudentEntry[];
  // Null when the content has no recruitment and is not an opinion-enabled type.
  opinion: FutureOpinionState | null;
  // Recruitment group result edit link for a content with completed students. Null otherwise.
  resultEditLink: string | null;
  studentAnalysisFavoriteKey: string | null;
  pendingFavoriteKey: string | null;
};
