import { ClockIcon } from "@heroicons/react/24/solid";
import { useEffect, useRef, useState } from "react";
import { WalkthroughBossSelect } from "~/components/v2/features/walkthroughs/WalkthroughBossSelect";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type Boss, type Difficulty, normalizeBossUid, scoreToDifficultyAndTime } from "~/domain/raid-score";
import { trackGoogleAnalyticsEventOncePerPage } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { gameTerms } from "~/locales";
import {
  CalculationError,
  CalculationResult,
  CalculatorField,
  CalculatorForm,
  CalculatorTextInput,
  type RaidScoreBossOption,
} from "./CalculatorParts";

export const STORAGE_KEY_SCORE_TO_TIME = "raid-score-util-scoreToTime";

const messages = defineMessages({
  ko: {
    boss: "대상 보스",
    score: "점수",
    scorePlaceholder: "점수를 입력하세요",
    result: "계산 결과",
    unknownError: "알 수 없는 오류가 발생했어요",
  },
  en: {
    boss: "Boss",
    score: "Score",
    scorePlaceholder: "Enter a score",
    result: "Result",
    unknownError: "Something went wrong.",
  },
});

export function ScoreToTimeCalculator({ bossOptions }: { bossOptions: RaidScoreBossOption[] }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [boss, setBoss] = useState<Boss | null>(null);
  const [scoreString, setScoreString] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [calculatedDifficulty, setCalculatedDifficulty] = useState<Difficulty | null>(null);
  const [calculatedTimeString, setCalculatedTimeString] = useState<string | null>(null);

  const isFirstRender = useRef(true);

  // Load saved values from localStorage on client side only (after hydration)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SCORE_TO_TIME);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.boss) {
          const savedBoss = normalizeBossUid(parsed.boss);
          if (savedBoss) setBoss(savedBoss);
        }
        if (parsed.scoreString) setScoreString(parsed.scoreString);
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
      localStorage.setItem(STORAGE_KEY_SCORE_TO_TIME, JSON.stringify({ boss, scoreString }));
    } catch (_error) {
      // Ignore localStorage errors
    }
  }, [boss, scoreString]);

  useEffect(() => {
    // An emptied or unreadable input has no result, so nothing of the previous one stays on screen.
    const score = Number.parseInt((scoreString ?? "").replace(/,/g, ""), 10);
    if (!boss || Number.isNaN(score)) {
      setCalculatedDifficulty(null);
      setCalculatedTimeString(null);
      setError(null);
      return;
    }

    try {
      const { difficulty, clearTimeMillisec } = scoreToDifficultyAndTime(boss, score, language);
      trackGoogleAnalyticsEventOncePerPage("calculator_used", { tool: "raidscore" });

      const minute = Math.floor(clearTimeMillisec / 60000);
      const second = Math.floor((clearTimeMillisec % 60000) / 1000);
      const millisecond = clearTimeMillisec % 1000;
      setCalculatedDifficulty(difficulty);
      setCalculatedTimeString(
        `${minute.toString().padStart(2, "0")}:${second.toString().padStart(2, "0")}.${millisecond.toString().padStart(3, "0")}`,
      );

      setError(null);
    } catch (error) {
      setCalculatedDifficulty(null);
      setCalculatedTimeString(null);
      setError(error instanceof Error ? error.message : t.unknownError);
    }
  }, [boss, scoreString, language, t]);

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
        <CalculatorField label={t.score} htmlFor="raidscore-score" wide>
          <CalculatorTextInput
            id="raidscore-score"
            name="score"
            placeholder={t.scorePlaceholder}
            value={scoreString ?? ""}
            onChange={setScoreString}
          />
        </CalculatorField>
      </CalculatorForm>

      {calculatedDifficulty && calculatedTimeString && (
        <CalculationResult
          Icon={ClockIcon}
          label={t.result}
          value={`${gameTerms[language].difficulty[calculatedDifficulty]} / ${calculatedTimeString}`}
        />
      )}
      {error && <CalculationError message={error} />}
    </div>
  );
}
