import { describe, expect, it, jest } from "@jest/globals";
import type { MetaDescriptor } from "react-router";
import { meta as dataExportMeta } from "~/routes/connect.export._index";
import { meta as dataImportMeta } from "~/routes/connect.import._index";
import { meta as draftReviewMeta } from "~/routes/connect.import.$draftUid";
import { meta as contactMeta } from "~/routes/contact._index";
import { meta as contactDetailMeta } from "~/routes/contact.$uid";
import { meta as dataHistoryMeta } from "~/routes/data-history";
import { meta as profileMeta } from "~/routes/edit._index";
import { meta as connectedAppsMeta } from "~/routes/edit.connected-apps";
import { meta as leaveMeta } from "~/routes/edit.leave";
import { meta as passkeyMeta } from "~/routes/edit.passkey";
import { meta as notificationsMeta } from "~/routes/notifications";
import { meta as registerMeta } from "~/routes/register";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

const HANGUL = /[가-힣]/;

function metaArgs(pathname: string, language: "ko" | "en", data?: unknown) {
  return {
    data,
    location: { pathname: language === "en" ? `/en${pathname}` : pathname },
    matches: [{ id: "root", loaderData: { language } }],
  } as never;
}

// The account screens are private or unindexed: each has a title, and only the contact screen has a description.
const SCREENS: [string, (args: never) => unknown, string, string][] = [
  ["/register", registerMeta as never, "선생님 등록", "Sensei Registration"],
  ["/edit", profileMeta as never, "프로필 관리", "Edit Profile"],
  ["/edit/connected-apps", connectedAppsMeta as never, "연결된 애플리케이션", "Connected Applications"],
  ["/edit/passkey", passkeyMeta as never, "Passkey 관리", "Manage Passkeys"],
  ["/edit/leave", leaveMeta as never, "회원 탈퇴", "Delete Account"],
  ["/notifications", notificationsMeta as never, "알림 설정", "Notification Settings"],
  ["/connect/import", dataImportMeta as never, "데이터 가져오기", "Import Data"],
  ["/connect/import/draft", draftReviewMeta as never, "가져온 데이터 검토", "Review Imported Data"],
  ["/connect/export", dataExportMeta as never, "데이터 내보내기", "Export Data"],
  ["/data-history", dataHistoryMeta as never, "데이터 변경 이력", "Data Change History"],
];

describe("the account screens", () => {
  it.each(SCREENS)("titles %s in each language", (pathname, meta, korean, translation) => {
    expect(meta(metaArgs(pathname, "ko"))).toEqual([{ title: `${korean} | 몰루로그` }]);
    expect(meta(metaArgs(pathname, "en"))).toEqual([{ title: `${translation} | MolluLog` }]);
  });

  it("describes the contact screen in each language", () => {
    const korean = contactMeta(metaArgs("/contact", "ko")) as MetaDescriptor[];
    const translation = contactMeta(metaArgs("/contact", "en")) as MetaDescriptor[];

    expect(korean).toContainEqual({ title: "제안/문의 | 몰루로그" });
    expect(translation).toContainEqual({ title: "Feedback & Contact | MolluLog" });
    expect(JSON.stringify(translation)).not.toMatch(HANGUL);
  });

  it("keeps a ticket title in another language out of the English document title", () => {
    const meta = (title: string, language: "ko" | "en") =>
      contactDetailMeta(metaArgs("/contact/ticket", language, { ticket: { title } })) as MetaDescriptor[];

    expect(meta("Missing event", "en")).toContainEqual({ title: "Missing event | Feedback & Contact | MolluLog" });
    expect(meta("이벤트 누락", "en")).toContainEqual({ title: "Inquiry | MolluLog" });
    expect(JSON.stringify(meta("이벤트 누락", "en"))).not.toMatch(HANGUL);
    expect(meta("이벤트 누락", "ko")).toContainEqual({ title: "이벤트 누락 | 제안/문의 | 몰루로그" });
  });
});
