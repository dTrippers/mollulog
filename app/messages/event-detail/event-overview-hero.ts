// Written by scripts/build-messages.mjs from "eventOverviewHero" in messages/*/event-detail.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    haloOn: "헤일로 모드를 사용 중이에요",
    changeSetting: "설정에서 바꾸기",
    previousVideo: "이전 영상",
    nextVideo: "다음 영상",
    soundOff: "소리 꺼짐",
    soundOn: "소리 켜짐",
    artwork: "일러스트로",
    videosBefore: "이벤트 영상 ",
    videosAfter: (_: { count: number }) => `개`,
  },
  en: {
    haloOn: "Halo mode is on",
    changeSetting: "Change in settings",
    previousVideo: "Previous video",
    nextVideo: "Next video",
    soundOff: "Sound off",
    soundOn: "Sound on",
    artwork: "Show artwork",
    videosBefore: "",
    videosAfter: ({ count }: { count: number }) => ` event ${pluralForm("en", count) === "one" ? `video` : `videos`}`,
  },
  ja: {
    haloOn: "ヘイローモードを使用中です",
    changeSetting: "設定で変更",
    previousVideo: "前の動画",
    nextVideo: "次の動画",
    soundOff: "音声オフ",
    soundOn: "音声オン",
    artwork: "イラストへ",
    videosBefore: "イベント動画",
    videosAfter: (_: { count: number }) => `本`,
  },
});
