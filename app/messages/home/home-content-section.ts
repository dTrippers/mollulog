// Written by scripts/build-messages.mjs from "homeContentSection" in messages/*/home.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    failed: "일정을 불러오지 못했어요",
    drill: "종합전술시험",
    noDrill: "예정된 시즌이 없어요",
    campaign: "캠페인",
    noCampaign: "예정된 캠페인이 없어요",
    campaignName: ({ category, multiplier }: { category: string | number; multiplier: string | number }) => `${category} ${multiplier}배`,
    mainStory: "메인 스토리",
    mainStoryFailed: "메인 스토리를 불러오지 못했어요",
    noMainStory: "공개된 메인 스토리가 없어요",
    otherContent: "그 외 컨텐츠",
  },
  en: {
    failed: "Couldn't load the schedule",
    drill: "Joint Firing Drill",
    noDrill: "No season is scheduled",
    campaign: "Campaigns",
    noCampaign: "No campaigns are scheduled",
    campaignName: ({ category, multiplier }: { category: string | number; multiplier: string | number }) => `${category}: ${multiplier}x Rewards`,
    mainStory: "Main Story",
    mainStoryFailed: "Couldn't load the main story",
    noMainStory: "No main story is out yet",
    otherContent: "Other Content",
  },
  ja: {
    failed: "日程を読み込めませんでした",
    drill: "合同火力演習",
    noDrill: "予定されているシーズンはありません",
    campaign: "キャンペーン",
    noCampaign: "予定されているキャンペーンはありません",
    campaignName: ({ category, multiplier }: { category: string | number; multiplier: string | number }) => `${category}${multiplier}倍`,
    mainStory: "メインストーリー",
    mainStoryFailed: "メインストーリーを読み込めませんでした",
    noMainStory: "公開中のメインストーリーはありません",
    otherContent: "その他のコンテンツ",
  },
});
