import { CalculatorIcon } from "@heroicons/react/24/solid";
import { useEffect, useRef, useState } from "react";
import { WalkthroughBossSelect } from "~/components/v2/features/walkthroughs/WalkthroughBossSelect";
import { Select } from "~/components/v2/primitives/Select";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type Boss, type Difficulty, normalizeBossUid, timeToScore } from "~/domain/raid-score";
import { trackGoogleAnalyticsEventOncePerPage } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import {
  CalculationError,
  CalculationResult,
  CalculatorField,
  CalculatorForm,
  CalculatorTextInput,
  type RaidScoreBossOption,
} from "./CalculatorParts";

export const STORAGE_KEY_TIME_TO_SCORE = "raid-score-util-timeToScore";

const DIFFICULTIES: Difficulty[] = [
  "lunatic",
  "torment",
  "insane",
  "extreme",
  "hardcore",
  "very_hard",
  "hard",
  "normal",
];

// Nothing chosen yet. The list shows it as its first entry, and choosing it changes nothing.
const NO_DIFFICULTY = "";

const messages = defineMessages({
  ko: {
    boss: "대상 보스",
    difficulty: "난이도",
    chooseDifficulty: "난이도를 선택하세요",
    clearTime: "소요 시간",
    clearTimePlaceholder: "예) 01:39.000",
    calculatedScore: "계산된 점수",
    unknownError: "알 수 없는 오류가 발생했어요",
  },
  en: {
    boss: "Boss",
    difficulty: "Difficulty",
    chooseDifficulty: "Select a difficulty",
    clearTime: "Clear Time",
    clearTimePlaceholder: "e.g. 01:39.000",
    calculatedScore: "Calculated Score",
    unknownError: "Something went wrong.",
  },
});

export function TimeToScoreCalculator({ bossOptions }: { bossOptions: RaidScoreBossOption[] }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const difficultyOptions = [
    { label: t.chooseDifficulty, value: NO_DIFFICULTY },
    ...DIFFICULTIES.map((difficulty) => ({ label: gameTerms[language].difficulty[difficulty], value: difficulty })),
  ];
  const [boss, setBoss] = useState<Boss | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [timeString, setTimeString] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [calculatedScore, setCalculatedScore] = useState<number | null>(null);

  const isFirstRender = useRef(true);

  // Load saved values from localStorage on client side only (after hydration)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TIME_TO_SCORE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.boss) {
          const savedBoss = normalizeBossUid(parsed.boss);
          if (savedBoss) setBoss(savedBoss);
        }
        if (parsed.difficulty) setDifficulty(parsed.difficulty);
        if (parsed.timeString) setTimeString(parsed.timeString);
      }
    } catch (_error) {
      // Ignore localStorage errors
    }
  }, []);

  // Save values to localStorage when they change (skip first render to avoid overwriting with nulls)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY_TIME_TO_SCORE, JSON.stringify({ boss, difficulty, timeString }));
    } catch (_error) {
      // Ignore localStorage errors
    }
  }, [boss, difficulty, timeString]);

  useEffect(() => {
    // An emptied or unfinished input has no result, so nothing of the previous one stays on screen.
    const time = timeString?.match(/^(\d{1,2}):(\d{2})(\.\d{3})?$/);
    if (!boss || !difficulty || !time) {
      setCalculatedScore(null);
      setError(null);
      return;
    }

    const minutes = Number.parseInt(time[1], 10);
    const seconds = Number.parseInt(time[2], 10);
    const milliseconds = time[3] ? Number.parseInt(time[3].slice(1), 10) : 0;
    try {
      const score = timeToScore(boss, difficulty, minutes * 60000 + seconds * 1000 + milliseconds, language);
      trackGoogleAnalyticsEventOncePerPage("calculator_used", { tool: "raidscore" });
      setCalculatedScore(score);
      setError(null);
    } catch (error) {
      setCalculatedScore(null);
      setError(error instanceof Error ? error.message : t.unknownError);
    }
  }, [boss, difficulty, timeString, language, t]);

  return (
    <div className="flex flex-col gap-v2-group-gap">
      <CalculatorForm>
        <CalculatorField label={t.boss} htmlFor="raidscore-boss" wide>
          <WalkthroughBossSelect
            id="raidscore-boss"
            value={boss ?? ""}
            options={bossOptions}
            onChange={(selectedBoss) => setBoss(selectedBoss as Boss)}
          />
        </CalculatorField>
        <CalculatorField label={t.difficulty}>
          <Select
            label={t.difficulty}
            value={difficulty ?? NO_DIFFICULTY}
            options={difficultyOptions}
            onChange={(selectedDifficulty) => {
              if (selectedDifficulty !== NO_DIFFICULTY) setDifficulty(selectedDifficulty as Difficulty);
            }}
            className={cn("w-full [&>select]:w-full [&>select]:py-1", !difficulty && "[&>select]:text-v2-fg-tertiary")}
          />
        </CalculatorField>
        <CalculatorField label={t.clearTime} htmlFor="raidscore-time">
          <CalculatorTextInput
            id="raidscore-time"
            name="time"
            placeholder={t.clearTimePlaceholder}
            value={timeString ?? ""}
            onChange={setTimeString}
          />
        </CalculatorField>
      </CalculatorForm>

      {calculatedScore && (
        <CalculationResult
          Icon={CalculatorIcon}
          label={t.calculatedScore}
          value={calculatedScore.toLocaleString(language === "en" ? "en-US" : undefined)}
        />
      )}
      {error && <CalculationError message={error} />}
    </div>
  );
}
