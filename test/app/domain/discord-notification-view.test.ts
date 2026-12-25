import { describe, expect, it } from "@jest/globals";
import { discordConnectionStatusLabel, getDiscordNotificationNotice } from "~/domain/discord-notification-view";

const notice = (query: string, status: Parameters<typeof getDiscordNotificationNotice>[1]) =>
  getDiscordNotificationNotice(new URLSearchParams(query), status);

describe("Discord connection status labels", () => {
  it.each([
    [null, "연결되지 않음"],
    [undefined, "연결되지 않음"],
    ["pending", "연결 확인 중"],
    ["active", "연결됨"],
    ["failed", "연결 실패"],
  ] as const)("labels %s as %s", (status, label) => {
    expect(discordConnectionStatusLabel(status)).toBe(label);
  });
});

describe("notices of the Discord connect flow on the notification settings screen", () => {
  it.each([
    ["identity_in_use", "이미 다른 선생님 계정에 연결된 Discord 계정이에요."],
    ["signin_required", "로그인 후 다시 시도해주세요."],
    ["cancelled", "Discord 알림 연결을 취소했어요. 다시 시도해주세요."],
    ["failed", "Discord 알림 연결에 실패했어요. 다시 시도해주세요."],
  ])("shows %s as an error while nothing is connected", (code, text) => {
    expect(notice(`discord_notice=${code}`, null)).toEqual({ tone: "error", text });
    expect(notice(`discord_notice=${code}`, "failed")).toEqual({ tone: "error", text });
  });

  it("shows the unlink result as a success without a connection", () => {
    expect(notice("discord_notice=unlinked", null)).toEqual({
      tone: "success",
      text: "Discord 알림 연결을 해제했어요.",
    });
  });

  it("never shows the pending result, since the status says it", () => {
    for (const status of [null, "pending", "active", "failed"] as const) {
      expect(notice("discord_notice=pending", status)).toBeNull();
    }
  });

  it("drops a result that no longer fits the connection, though the parameter stays in the address", () => {
    expect(notice("discord_notice=unlinked", "pending")).toBeNull();
    expect(notice("discord_notice=unlinked", "active")).toBeNull();
    for (const code of ["identity_in_use", "signin_required", "cancelled", "failed"]) {
      expect(notice(`discord_notice=${code}`, "pending")).toBeNull();
      expect(notice(`discord_notice=${code}`, "active")).toBeNull();
    }
  });

  it("ignores missing and unknown values and inherited object keys", () => {
    expect(notice("", null)).toBeNull();
    expect(notice("discord_notice=unknown", null)).toBeNull();
    expect(notice("discord_notice=constructor", null)).toBeNull();
    expect(notice("discord_notice=toString", null)).toBeNull();
  });
});
