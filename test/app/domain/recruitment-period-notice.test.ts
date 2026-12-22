import { describe, expect, it } from "@jest/globals";
import {
  getRecruitmentPeriodNotice,
  type RecruitmentPeriod,
  type RecruitmentPeriodNoticeContent,
} from "~/domain/recruitment-period-notice";
import { RecruitmentTypeEnum } from "~/graphql/graphql";

const now = "2026-09-07T00:00:00.000Z";

function content(overrides: Partial<RecruitmentPeriodNoticeContent> = {}): RecruitmentPeriodNoticeContent {
  return {
    contentType: "event",
    startAt: "2026-09-10T00:00:00.000Z",
    endAt: "2026-09-20T00:00:00.000Z",
    endless: false,
    ...overrides,
  };
}

function period(overrides: Partial<RecruitmentPeriod> = {}): RecruitmentPeriod {
  return {
    startAt: "2026-09-10T00:00:00.000Z",
    endAt: "2026-09-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("getRecruitmentPeriodNotice", () => {
  it("shows the fixed PremiumDash rule for endless content using the content start time in Korea", () => {
    expect(
      getRecruitmentPeriodNotice(
        content({ startAt: "2026-10-13T02:00:00.000Z", endAt: null, endless: true }),
        period({ startAt: "2026-10-12T02:00:00.000Z", endAt: null, recruitmentType: RecruitmentTypeEnum.PremiumDash }),
        now,
      ),
    ).toBe("프리미엄 모집은 2026년 10월 13일 11:00 또는 블루 아카이브 최초 가입일 중 늦은 때부터 28일간 진행돼요.");
  });

  it("compares exact instants rather than timestamp formatting", () => {
    expect(
      getRecruitmentPeriodNotice(
        content({ startAt: "2026-09-10T09:00:00+09:00", endAt: "2026-09-20T09:00:00+09:00" }),
        period(),
        now,
      ),
    ).toBeNull();
  });

  it("notices a content start instant mismatch before recruitment ends", () => {
    expect(getRecruitmentPeriodNotice(content({ startAt: "2026-09-11T00:00:00.000Z" }), period(), now)).toBe(
      "이벤트 기간과 모집 개최 기간이 달라요",
    );
  });

  it("notices a page whose period comes from a forecast period or a group GL banners confirm, not from its column", () => {
    // The caller passes the page's main period (`pagePrimaryRecruitmentPeriod`); the content names no group.
    expect(getRecruitmentPeriodNotice(content({ startAt: "2026-09-11T00:00:00.000Z" }), period(), now)).toBe(
      "이벤트 기간과 모집 개최 기간이 달라요",
    );
  });

  it("uses the general wording for a non-event content end mismatch", () => {
    expect(
      getRecruitmentPeriodNotice(
        content({ contentType: "main_story", endAt: "2026-09-21T00:00:00.000Z" }),
        period(),
        now,
      ),
    ).toBe("컨텐츠 기간과 모집 개최 기간이 달라요");
  });

  it("uses the ended wording at and after a finite recruitment end", () => {
    const mismatched = content({ startAt: "2026-09-11T00:00:00.000Z" });

    expect(getRecruitmentPeriodNotice(mismatched, period(), "2026-09-20T00:00:00.000Z")).toBe(
      "학생 모집은 종료되었어요",
    );
    expect(getRecruitmentPeriodNotice(mismatched, period(), "2026-09-21T00:00:00.000Z")).toBe(
      "학생 모집은 종료되었어요",
    );
  });

  it.each([
    ["no recruitment period", content(), null],
    ["recruitment without an end", content({ startAt: "2026-09-11T00:00:00.000Z" }), period({ endAt: null })],
    ["content without an end", content({ endAt: null }), period({ endAt: null })],
    ["endless content", content({ endless: true }), period({ startAt: "2026-09-11T00:00:00.000Z" })],
    ["matching period", content(), period()],
  ])("does not notice %s", (_label, input, recruitmentPeriod) => {
    expect(getRecruitmentPeriodNotice(input, recruitmentPeriod, now)).toBeNull();
  });

  it.each([
    "pray-ball-rerun",
    "hyakuyori-izuru-ichirinnno-rerun",
    "pandemonium-cruise",
  ])("notices the approved future fixture %s", (_uid) => {
    expect(
      getRecruitmentPeriodNotice(
        content({ startAt: "2026-09-08T00:00:00.000Z" }),
        period({ startAt: "2026-09-09T00:00:00.000Z" }),
        now,
      ),
    ).toBe("이벤트 기간과 모집 개최 기간이 달라요");
  });

  it.each([
    "hatsune-miku",
    "code-box",
    "natsuzora-no-yakusoku",
    "art-for-someone",
  ])("uses the ended wording for the approved historical fixture %s", (_uid) => {
    expect(
      getRecruitmentPeriodNotice(
        content({ startAt: "2025-09-08T00:00:00.000Z", endAt: "2025-09-20T00:00:00.000Z" }),
        period({ startAt: "2025-09-09T00:00:00.000Z", endAt: "2025-09-19T00:00:00.000Z" }),
        now,
      ),
    ).toBe("학생 모집은 종료되었어요");
  });

  it("does not notice the approved endless archive fixture", () => {
    expect(
      getRecruitmentPeriodNotice(
        content({ endless: true, startAt: "2025-09-01T00:00:00.000Z", endAt: "2025-09-30T00:00:00.000Z" }),
        period({ startAt: "2025-09-02T00:00:00.000Z", endAt: null }),
        now,
      ),
    ).toBeNull();
  });
});
