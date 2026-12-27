// Written by scripts/build-messages.mjs from "homeAside" in messages/*/home.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    channels: {
      kr: "한국 공식 채널",
      jp: "일본 공식 채널",
    },
    postTypes: {
      student_review: "학생 평가",
      event_opinion: "이벤트 의견",
      walkthrough_timeline: "공략/타임라인",
    },
    otherPostType: "공략",
    tags: {
      performance: "성능이 강해요",
      universal: "범용적으로 활약해요",
      growth: "저성급으로 충분해요",
      love: "애정해요",
    },
    studentInfo: ({ name }: { name: string | number }) => `${name} 정보`,
    pickupTargets: "픽업 대상",
    others: ({ count }: { count: string | number }) => `외 ${count}명`,
    usedStudents: ({ count }: { count: number }) => `학생 ${count}명`,
    profile: ({ username }: { username: string | number }) => `@${username} 프로필`,
    unknownAuthor: "알 수 없음",
    feed: "최근 피드",
    feedFailed: "최근 피드를 불러오지 못했어요",
    noFeed: "최근 피드가 없어요",
    more: "더 보기",
    videos: "공식 유튜브 최근 영상",
    videosFailed: "최근 영상을 불러오지 못했어요",
    noVideos: "최근 영상이 없어요",
    jpServer: "일본 서버",
    krServer: "한국 서버",
    newWindow: "새 창",
  },
  en: {
    channels: {
      kr: "Official Korean Channel",
      jp: "Official Japanese Channel",
    },
    postTypes: {
      student_review: "Student Review",
      event_opinion: "Event Opinion",
      walkthrough_timeline: "Strategy / Timeline",
    },
    otherPostType: "Strategy",
    tags: {
      performance: "Strong performer",
      universal: "Versatile",
      growth: "Good at low stars",
      love: "Love them",
    },
    studentInfo: ({ name }: { name: string | number }) => `About ${name}`,
    pickupTargets: "Pick-Up",
    others: ({ count }: { count: string | number }) => `+${count} more`,
    usedStudents: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `1 student` : `${count} students`}`,
    profile: ({ username }: { username: string | number }) => `@${username}'s profile`,
    unknownAuthor: "Unknown",
    feed: "Recent Feed",
    feedFailed: "Couldn't load the recent feed",
    noFeed: "There are no recent posts",
    more: "See more",
    videos: "Latest Official YouTube Videos",
    videosFailed: "Couldn't load the latest videos",
    noVideos: "There are no recent videos",
    jpServer: "Japanese channel",
    krServer: "Korean channel",
    newWindow: " (opens in a new window)",
  },
});
