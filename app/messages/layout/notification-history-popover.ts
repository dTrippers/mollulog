// Written by scripts/build-messages.mjs from "notificationHistoryPopover" in messages/*/layout.json. Do not edit.
import { pluralForm } from "~/lib/message-format";
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "알림",
    settings: "알림 설정",
    loadFailed: "알림을 불러오지 못했어요",
    readFailed: "읽음 처리하지 못했어요",
    openLabel: ({ unreadCount }: { unreadCount: string | number }) => `알림, 읽지 않은 알림 ${unreadCount}개, 열기`,
    closeLabel: ({ unreadCount }: { unreadCount: string | number }) => `알림, 읽지 않은 알림 ${unreadCount}개, 닫기`,
    retry: "다시 시도",
    empty: "도착한 알림이 없어요",
    list: "최근 알림",
    loadedCount: ({ count }: { count: number }) => `최근 알림 ${count}개를 불러왔어요`,
    loading: "알림 불러오는 중",
    unread: "읽지 않음",
  },
  en: {
    title: "Notifications",
    settings: "Notification Settings",
    loadFailed: "Couldn't load notifications",
    readFailed: "Couldn't mark notifications as read",
    openLabel: ({ unreadCount }: { unreadCount: string | number }) => `Open notifications (${unreadCount} unread)`,
    closeLabel: ({ unreadCount }: { unreadCount: string | number }) => `Close notifications (${unreadCount} unread)`,
    retry: "Try again",
    empty: "No notifications yet",
    list: "Recent notifications",
    loadedCount: ({ count }: { count: number }) => `${pluralForm("en", count) === "one" ? `Loaded 1 notification` : `Loaded ${count} notifications`}`,
    loading: "Loading notifications",
    unread: "Unread",
  },
  ja: {
    title: "通知",
    settings: "通知設定",
    loadFailed: "通知を読み込めませんでした",
    readFailed: "既読にできませんでした",
    openLabel: ({ unreadCount }: { unreadCount: string | number }) => `通知（未読${unreadCount}件）を開く`,
    closeLabel: ({ unreadCount }: { unreadCount: string | number }) => `通知（未読${unreadCount}件）を閉じる`,
    retry: "もう一度試す",
    empty: "通知はありません",
    list: "最近の通知",
    loadedCount: ({ count }: { count: number }) => `最近の通知を${count}件読み込みました`,
    loading: "通知を読み込み中",
    unread: "未読",
  },
});
