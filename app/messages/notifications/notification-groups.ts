// Written by scripts/build-messages.mjs from "notificationGroups" in messages/*/notifications.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    gameContent: "게임 컨텐츠 알림",
    mollulog: "몰루로그 알림",
    timing: "알림 시점",
    timingHint: "알림은 기준 시점부터 수 분 정도 걸릴 수 있어요",
    hoursBefore: ({ hours }: { hours: number }) => `${hours}시간 전`,
    rows: {
      eventStartEnabled: {
        title: "이벤트 시작",
        description: "새로운 이벤트 시작 알림",
      },
      eventEndEnabled: {
        title: "이벤트 종료",
        description: "이벤트 플레이 종료 시점 알림",
      },
      rewardExchangeEndEnabled: {
        title: "이벤트 보상 교환 종료",
        description: "상점, 미션 등 이벤트 보상 획득 종료 시점 알림",
      },
      recruitmentStartEnabled: {
        title: "학생 모집 시작",
        description: "관심 학생의 모집 시작 시점 알림",
      },
      shopResetEnabled: {
        title: "상점 초기화 알림",
        description: "매월 1일 상점 초기화 알림",
      },
      couponExpiryEnabled: {
        title: "쿠폰 만료",
        description: "사용 완료로 기록하지 않은 쿠폰의 만료 시점 알림",
      },
      feedbackReplyEnabled: {
        title: "제안/문의 답글",
        description: "제안/문의에 답변이 작성되면 알림",
      },
      eventOpinionReplyEnabled: {
        title: "이벤트 의견 답글",
        description: "내 이벤트 의견에 답글이 작성되면 알림",
      },
    },
  },
  en: {
    gameContent: "Game Content Notifications",
    mollulog: "MolluLog Notifications",
    timing: "Notification Timing",
    timingHint: "A notification can take a few minutes to arrive after that time.",
    hoursBefore: ({ hours }: { hours: number }) => `${hours} ${pluralForm("en", hours) === "one" ? `hour` : `hours`} before`,
    rows: {
      eventStartEnabled: {
        title: "Event Start",
        description: "When a new event starts",
      },
      eventEndEnabled: {
        title: "Event End",
        description: "When an event's play period ends",
      },
      rewardExchangeEndEnabled: {
        title: "Event Reward Exchange End",
        description: "When the time to claim event rewards, such as from the shop and missions, ends",
      },
      recruitmentStartEnabled: {
        title: "Student Recruitment Start",
        description: "When recruitment of a favorite student starts",
      },
      shopResetEnabled: {
        title: "Shop Reset",
        description: "On the 1st of every month, when the shop resets",
      },
      couponExpiryEnabled: {
        title: "Coupon Expiry",
        description: "When a coupon you haven't marked as used expires",
      },
      feedbackReplyEnabled: {
        title: "Feedback Replies",
        description: "When your feedback or inquiry gets a reply",
      },
      eventOpinionReplyEnabled: {
        title: "Event Opinion Replies",
        description: "When someone replies to your event opinion",
      },
    },
  },
  ja: {
    gameContent: "ゲームコンテンツの通知",
    mollulog: "MolluLogの通知",
    timing: "通知のタイミング",
    timingHint: "通知が届くまで、基準の時刻から数分かかることがあります",
    hoursBefore: ({ hours }: { hours: number }) => `${hours}時間前`,
    rows: {
      eventStartEnabled: {
        title: "イベント開始",
        description: "新しいイベントの開始をお知らせ",
      },
      eventEndEnabled: {
        title: "イベント終了",
        description: "イベントのプレイ期間が終了するときにお知らせ",
      },
      rewardExchangeEndEnabled: {
        title: "イベント報酬交換の終了",
        description: "ショップやミッションなど、イベント報酬を獲得できる期間が終了するときにお知らせ",
      },
      recruitmentStartEnabled: {
        title: "生徒の募集開始",
        description: "お気に入り生徒の募集が始まるときにお知らせ",
      },
      shopResetEnabled: {
        title: "ショップ更新の通知",
        description: "毎月1日のショップ更新をお知らせ",
      },
      couponExpiryEnabled: {
        title: "シリアルコードの期限切れ",
        description: "使用済みとして記録していないシリアルコードの期限が切れるときにお知らせ",
      },
      feedbackReplyEnabled: {
        title: "お問い合わせへの返信",
        description: "ご意見・お問い合わせに回答が投稿されたらお知らせ",
      },
      eventOpinionReplyEnabled: {
        title: "イベント意見への返信",
        description: "自分のイベント意見に返信が投稿されたらお知らせ",
      },
    },
  },
});
