// Written by scripts/build-messages.mjs from "videos" in messages/*/raid-season.json. Do not edit.
import { formatNumber, pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    filterAndSort: "필터 및 정렬",
    filter: "필터",
    title: "수집 영상",
    guides: "공략/택틱 영상 →",
    youtube: "YouTube 검색",
    classifiedNote: "편성 정보는 자동 분류되어 정확하지 않을 수 있어요.",
    exactMatch: ({ count }: { count: number }) => `${formatNumber(count)}개 파티가 모두 일치하는 영상`,
    clearExact: "정확한 편성 해제",
    noExactVideos: "이 편성의 공략 영상이 없어요",
    noTeamVideos: "편성 정보가 있는 공략 영상이 없어요",
  },
  en: {
    filterAndSort: "Filters and Sort",
    filter: "Filters",
    title: "Collected Videos",
    guides: "Strategies & Videos →",
    youtube: "Search YouTube",
    classifiedNote: "Team details are detected automatically and may be inaccurate.",
    exactMatch: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `Videos matching this team` : `Videos matching all ${count} teams`}`,
    clearExact: "Clear exact teams",
    noExactVideos: "There are no raid videos for this comp.",
    noTeamVideos: "There are no raid videos with team details.",
  },
});
