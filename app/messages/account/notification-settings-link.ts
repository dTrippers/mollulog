// Written by scripts/build-messages.mjs from "notificationSettingsLink" in messages/*/account.json. Do not edit.
import { defineMessages } from "~/lib/messages";

export const messages = defineMessages({
  ko: {
    title: "알림 설정",
    status: ({ status }: { status: string | number }) => `Discord ${status}`,
  },
  en: {
    title: "Notification Settings",
    status: ({ status }: { status: string | number }) => `Discord: ${status}`,
  },
  ja: {
    title: "通知設定",
    status: ({ status }: { status: string | number }) => `Discord：${status}`,
  },
});
