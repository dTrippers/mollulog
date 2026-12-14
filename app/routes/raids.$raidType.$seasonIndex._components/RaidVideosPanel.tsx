import { difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { Switch } from "~/components/v2/primitives/Switch";
import type { Difficulty } from "~/domain/raid-score";
import { difficultyLocale } from "~/locales/ko";
import type { VideoSort } from "~/models/raid-videos";
import { ChoiceStripe, FilterChoiceRow } from "./FilterChoiceRow";

type RaidVideosPanelProps = {
  difficulty: Difficulty | null;
  filterableDifficulties: Difficulty[];
  onDifficultyChange: (difficulty: Difficulty | null) => void;
  sort: VideoSort;
  onSortChange: (sort: VideoSort) => void;
  onlyWithParty: boolean;
  onOnlyWithPartyChange: (value: boolean) => void;
  showUnrecruitedStudents: boolean;
  onShowUnrecruitedStudentsChange: (value: boolean) => void;
  canShowUnrecruitedStudents: boolean;
};

// The filter and sort controls of the collected videos, inside the screen's filter panel.
export default function RaidVideosPanel({
  difficulty,
  filterableDifficulties,
  onDifficultyChange,
  sort,
  onSortChange,
  onlyWithParty,
  onOnlyWithPartyChange,
  showUnrecruitedStudents,
  onShowUnrecruitedStudentsChange,
  canShowUnrecruitedStudents,
}: RaidVideosPanelProps) {
  return (
    <div className="flex flex-col gap-v2-block-gap">
      {filterableDifficulties.length > 1 ? (
        <FilterChoiceRow
          title="난이도"
          choices={[
            { value: "all", label: "전체" },
            ...filterableDifficulties.map((item) => ({
              value: item,
              label: difficultyLocale[item] ?? item,
              mark: <ChoiceStripe color={difficultyColor(item)} />,
            })),
          ]}
          value={difficulty ?? "all"}
          onChange={(value) =>
            onDifficultyChange(value === "all" ? null : (filterableDifficulties.find((item) => item === value) ?? null))
          }
        />
      ) : null}
      <FilterChoiceRow
        title="정렬"
        choices={[
          { value: "score_desc", label: "점수순" },
          { value: "published_at_desc", label: "최신순" },
        ]}
        value={sort}
        onChange={(value) => onSortChange(value === "published_at_desc" ? "published_at_desc" : "score_desc")}
      />
      <div className="flex flex-col gap-2">
        <Switch
          id="raid-videos-only-with-party"
          size="sm"
          checked={onlyWithParty}
          onCheckedChange={onOnlyWithPartyChange}
          label="편성 정보가 있는 영상만 보기"
        />
        {canShowUnrecruitedStudents ? (
          <Switch
            id="raid-videos-show-unrecruited"
            size="sm"
            checked={showUnrecruitedStudents}
            onCheckedChange={onShowUnrecruitedStudentsChange}
            label="미모집 학생 표시"
          />
        ) : null}
      </div>
    </div>
  );
}
