import { describe, expect, it } from "@jest/globals";
import { studentStateMessage } from "~/domain/student-state-messages";
import { parseStudentStateImport } from "~/domain/student-state-serialization";

const HANGUL = /[가-힣]/;
const FALLBACK = "Couldn't import the data.";

describe("importer and review messages on the English site", () => {
  it("leaves a Korean page's message as it is", () => {
    expect(studentStateMessage("가져올 데이터를 입력해주세요.", "ko", FALLBACK)).toBe("가져올 데이터를 입력해주세요.");
  });

  it.each(["", "not json", "{}", '{"characters":[]}'])("says why the input %j was refused in English", (input) => {
    let message: string | null = null;
    try {
      parseStudentStateImport(input);
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toMatch(HANGUL);
    const english = studentStateMessage(message as unknown as string, "en", FALLBACK);
    expect(english).not.toMatch(HANGUL);
    expect(english).not.toBe(FALLBACK);
  });

  it.each([
    ["EX 스킬은 1~5 사이로 입력해주세요.", "EX Skill must be between 1 and 5."],
    ["목표 레벨은(는) 1부터 90 사이만 입력할 수 있어요", "Target Level must be from 1 to 90."],
    ["인연 랭크은(는) 정수만 입력할 수 있어요", "Relationship Rank must be a whole number."],
    [
      "고유무기 레벨은(는) 현재 성급 기준 0부터 30 사이만 입력할 수 있어요",
      "Exclusive Weapon level must be from 0 to 30 at the current star level.",
    ],
    [
      "목표 고유무기 레벨은(는) 현재 성급 기준 0부터 30 사이만 입력할 수 있어요",
      "Target Exclusive Weapon level must be from 0 to 30 at the target star level.",
    ],
  ])("translates the range message %s", (korean, english) => {
    expect(studentStateMessage(korean, "en", FALLBACK)).toBe(english);
  });

  it("never shows a Korean message it has no English for", () => {
    expect(studentStateMessage("처음 보는 오류", "en", FALLBACK)).toBe(FALLBACK);
  });
});
