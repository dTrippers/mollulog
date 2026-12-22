import { describe, expect, it } from "@jest/globals";
import {
  getProvisionalRecruitmentStudentKey,
  getRecruitmentFavoriteKey,
  isProvisionalRecruitmentStudentKey,
} from "~/domain/recruitment-identity";
import { getStudentPortraitPresentation } from "~/models/student-image-policy";

describe("favorite key of a student named only by name", () => {
  it("is the stored form, which Yuuka's 「즐겨찾기 이전」 computes too", () => {
    expect(getProvisionalRecruitmentStudentKey("시미코(매지컬)")).toBe("provisional:s2hbca");
    expect(getProvisionalRecruitmentStudentKey("  시미코（매지컬） ")).toBe("provisional:s2hbca");
  });

  it("is used only while the student has no uid", () => {
    expect(getRecruitmentFavoriteKey({ student: { uid: "20060" }, studentName: "시미코(매지컬)" })).toBe("20060");
    expect(getRecruitmentFavoriteKey({ student: null, studentName: "시미코(매지컬)" })).toBe("provisional:s2hbca");
    expect(isProvisionalRecruitmentStudentKey("20060")).toBe(false);
  });

  it("shows the unlisted portrait, in halo mode too", () => {
    const unlisted = getStudentPortraitPresentation("unlisted", false);
    expect(getStudentPortraitPresentation("provisional:s2hbca", false)).toEqual(unlisted);
    expect(getStudentPortraitPresentation("provisional:s2hbca", true)).toEqual(unlisted);
  });
});
