// Written by scripts/build-messages.mjs from "raidScoreHistogram" in messages/*/raid-season.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "점수 · 클리어 시간 분포",
    outOfRange: "범위 밖의 점수예요",
    outOfDifficulty: "선택한 난이도 밖의 점수예요",
    myScore: "내 점수",
    scorePlaceholder: "점수 입력",
    touchZoomHint: "막대를 가로로 드래그해 구간 확대",
    zoomHint: "막대를 드래그해 구간 확대",
    positionBasis: "일본 서버 기록 기준 위치예요",
    difficulty: "난이도",
    all: "전체",
  },
  en: {
    title: "Score and Clear Time Distribution",
    outOfRange: "This score is outside the range.",
    outOfDifficulty: "This score is outside the selected difficulty.",
    myScore: "My Score",
    scorePlaceholder: "Enter score",
    touchZoomHint: "Drag sideways across bars to zoom",
    zoomHint: "Drag across bars to zoom",
    positionBasis: "Position is based on Japanese server records.",
    difficulty: "Difficulty",
    all: "All",
  },
  ja: {
    title: "スコア・クリアタイム分布",
    outOfRange: "範囲外のスコアです",
    outOfDifficulty: "選択した難易度の範囲外のスコアです",
    myScore: "自分のスコア",
    scorePlaceholder: "スコアを入力",
    touchZoomHint: "バーを横にドラッグして範囲を拡大",
    zoomHint: "バーをドラッグして範囲を拡大",
    positionBasis: "日本版の記録を基準にした位置です",
    difficulty: "難易度",
    all: "すべて",
  },
});
