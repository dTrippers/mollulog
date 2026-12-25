import { difficultyColor } from "~/components/v2/features/raids/DifficultyDot";
import { Switch } from "~/components/v2/primitives/Switch";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { Difficulty } from "~/domain/raid-score";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import type { VideoSort } from "~/models/raid-videos";
import { ChoiceStripe, FilterChoiceRow } from "./FilterChoiceRow";

const messages = defineMessages({
  ko: {
    difficulty: "난이도",
    all: "전체",
    sort: "정렬",
    byScore: "점수순",
    byDate: "최신순",
    onlyWithTeams: "편성 정보가 있는 영상만 보기",
    showUnrecruited: "미모집 학생 표시",
  },
  en: {
    difficulty: "Difficulty",
    all: "All",
    sort: "Sort",
    byScore: "Score",
    byDate: "Newest",
    onlyWithTeams: "Only videos with team details",
    showUnrecruited: "Mark students I haven't recruited",
  },
});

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
  const language = useSiteLanguage();
  const text = messages[language];
  return (
    <div className="flex flex-col gap-v2-block-gap">
      {filterableDifficulties.length > 1 ? (
        <FilterChoiceRow
          title={text.difficulty}
          choices={[
            { value: "all", label: text.all },
            ...filterableDifficulties.map((item) => ({
              value: item,
              label: gameTerms[language].difficulty[item] ?? item,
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
        title={text.sort}
        choices={[
          { value: "score_desc", label: text.byScore },
          { value: "published_at_desc", label: text.byDate },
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
          label={text.onlyWithTeams}
        />
        {canShowUnrecruitedStudents ? (
          <Switch
            id="raid-videos-show-unrecruited"
            size="sm"
            checked={showUnrecruitedStudents}
            onCheckedChange={onShowUnrecruitedStudentsChange}
            label={text.showUnrecruited}
          />
        ) : null}
      </div>
    </div>
  );
}
