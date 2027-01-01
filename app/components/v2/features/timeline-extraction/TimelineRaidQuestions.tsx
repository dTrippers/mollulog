import type {
  TimelineExtractionBoss,
  TimelineRaidAnswers,
  TimelineRaidField,
  TimelineRaidState,
} from "~/domain/timeline-extraction";
import { WALKTHROUGH_TIMELINE_DIFFICULTIES } from "~/domain/walkthrough-timeline";
import { defenseTypeLocale, difficultyLocale, terrainLocale } from "~/locales/ko";
import { ToggleChip } from "../../primitives/ToggleChip";
import { WalkthroughBossSelect } from "../walkthroughs/WalkthroughBossSelect";

const QUESTION: Record<TimelineRaidField, string> = {
  bossUid: "영상의 보스를 골라 주세요",
  terrain: "영상의 지형을 골라 주세요",
  defenseType: "영상의 방어 타입을 골라 주세요",
  difficulty: "영상의 난이도를 골라 주세요",
};

// The raid conditions the video does not tell, each asked once. An answer can be changed until the timeline is saved.
export function TimelineRaidQuestions({
  raid,
  bosses,
  answers,
  onAnswersChange,
}: {
  raid: TimelineRaidState;
  bosses: readonly TimelineExtractionBoss[];
  answers: TimelineRaidAnswers;
  onAnswersChange: (answers: TimelineRaidAnswers) => void;
}) {
  const choices = <Field extends "terrain" | "defenseType" | "difficulty">(
    field: Field,
    options: readonly NonNullable<TimelineRaidAnswers[Field]>[],
    labels: Record<string, string>,
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <ToggleChip
          key={option}
          pressed={raid.values[field] === option}
          onPressedChange={(pressed) => onAnswersChange({ ...answers, [field]: pressed ? option : undefined })}
          className="min-h-9 px-3 font-semibold"
        >
          {labels[option] ?? option}
        </ToggleChip>
      ))}
    </div>
  );
  return raid.asked.map((field) => (
    <fieldset key={field} className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-semibold text-v2-fg">{QUESTION[field]}</legend>
      {field === "bossUid" ? (
        <div className="max-w-xs">
          <WalkthroughBossSelect
            value={raid.values.bossUid ?? ""}
            options={bosses}
            onChange={(bossUid) => onAnswersChange({ ...answers, bossUid })}
          />
        </div>
      ) : field === "terrain" ? (
        choices("terrain", raid.terrainOptions, terrainLocale)
      ) : field === "defenseType" ? (
        choices("defenseType", raid.defenseTypeOptions, defenseTypeLocale)
      ) : (
        choices("difficulty", WALKTHROUGH_TIMELINE_DIFFICULTIES, difficultyLocale)
      )}
    </fieldset>
  ));
}
