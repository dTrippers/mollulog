import type { Attack, Defense, RecruitmentTypeEnum } from "~/graphql/graphql";
import type { UtcIsoString } from "~/lib/date-time";
import type { GameTextLanguage } from "~/lib/game-text";
import type { Role } from "~/models/content.d";
import type { RecruitmentCompletionMeta } from "~/models/recruitment-result";

// One recruited student in one recruitment group, with the viewer's state for the quick panel.
export type FutureStudentEntry = {
  // The student's uid, or the provisional key of a student named only by name.
  favoriteKey: string;
  // The key that tells the entry apart in a list and opens its panel: the student's uid, or the name key of a student
  // named only by name. Never a favorite or record key.
  entryKey: string;
  studentUid: string | null;
  // Full recruitment name, including the variant in parentheses.
  studentName: string;
  // The language of the name, when it is not the language of the page: a student the game has no English name for.
  studentNameLanguage?: GameTextLanguage;
  attackType?: Attack;
  defenseType?: Defense;
  role?: Role;
  recruitmentLabel: string;
  recruitmentType: RecruitmentTypeEnum;
  pickup: boolean;
  rerun: boolean;
  since: UtcIsoString;
  until: UtcIsoString | null;
  // Null when the public count is unknown (the count source failed). The label then shows no count, and the quick panel
  // hides its count line. The viewer's own state still shows.
  favoritedCount: number | null;
  favorited: boolean;
  completed: boolean;
  canComplete: boolean;
  // True while the viewer's own state (favorites, results) is still loading. Own-state labels and actions wait for it.
  viewerPending: boolean;
  // True when the viewer's own state failed to load. Own-state icons stay neutral and own-state actions stay off.
  viewerUnavailable: boolean;
  completionMeta: RecruitmentCompletionMeta;
  // Result edit link of this recruitment group. Null when the viewer has no result for it.
  resultEditLink: string | null;
  // True when the Sensei's recruit recommendation goal recommends this pickup student. 미래시 sets it; other screens leave
  // it out.
  aiRecommended?: boolean;
  onToggleFavorite: (favorited: boolean) => void;
  onToggleComplete: (completed: boolean) => void;
};
