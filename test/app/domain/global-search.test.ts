import { describe, expect, it } from "@jest/globals";
import {
  type GlobalSearchEntry,
  prepareGlobalSearchEntries,
  searchGlobalIndex,
  studentSearchTerms,
} from "~/domain/global-search";

type Student = { name: string; familyName: string | null; altNames: string[] };

function studentEntry({ name, familyName, altNames }: Student): GlobalSearchEntry<string> {
  const fullName = familyName && !name.startsWith(`${familyName} `) ? `${familyName} ${name}` : name;
  return { terms: studentSearchTerms({ name, familyName, altNames, fullName }), result: fullName };
}

function search(students: Student[], query: string, limit = 5): string[] {
  return searchGlobalIndex(prepareGlobalSearchEntries(students.map(studentEntry)), query, limit);
}

// The students that contain "사키", ordered originals first and then by BAQL `order`, as the route orders them.
const SAKI_STUDENTS: Student[] = [
  { name: "히나", familyName: "소라사키", altNames: [] },
  { name: "미사키", familyName: "이마시노", altNames: [] },
  { name: "코유키", familyName: "쿠로사키", altNames: [] },
  { name: "사키", familyName: "소라이", altNames: [] },
  { name: "쇼쿠호 미사키", familyName: "쇼쿠호", altNames: ["식봉이"] },
  { name: "키사키", familyName: "류우게", altNames: [] },
  { name: "히나(수영복)", familyName: "소라사키", altNames: ["수히나"] },
  { name: "사키(수영복)", familyName: "소라이", altNames: ["수사키"] },
  { name: "미사키(수영복)", familyName: "이마시노", altNames: ["수사키", "수미사"] },
];

describe("global search", () => {
  it("ranks a given name that is the query above names that only contain it", () => {
    expect(search(SAKI_STUDENTS, "사키")).toEqual([
      "소라이 사키",
      "소라이 사키(수영복)",
      "이마시노 미사키",
      "쇼쿠호 미사키",
      "류우게 키사키",
    ]);
  });

  it("ranks a given name that starts with the query above a family name that does", () => {
    const students: Student[] = [
      { name: "네루", familyName: "미카모", altNames: [] },
      { name: "우미카", familyName: "사토하마", altNames: [] },
      { name: "미카", familyName: "미소노", altNames: [] },
      { name: "미카(수영복)", familyName: "미소노", altNames: ["수미카"] },
      { name: "히나타", familyName: "와카바", altNames: [] },
    ];
    expect(search(students, "미카")).toEqual(["미소노 미카", "미소노 미카(수영복)", "미카모 네루", "사토하마 우미카"]);
    expect(search([...SAKI_STUDENTS, ...students], "히나")).toEqual([
      "소라사키 히나",
      "소라사키 히나(수영복)",
      "와카바 히나타",
    ]);
  });

  it("finds a student by an alternative name, exact matches first", () => {
    expect(search(SAKI_STUDENTS, "수사키")).toEqual(["소라이 사키(수영복)", "이마시노 미사키(수영복)"]);
    expect(search(SAKI_STUDENTS, "식봉")).toEqual(["쇼쿠호 미사키"]);
  });

  it("finds a student by the family name and by the full name", () => {
    expect(search(SAKI_STUDENTS, "소라")).toEqual([
      "소라사키 히나",
      "소라이 사키",
      "소라사키 히나(수영복)",
      "소라이 사키(수영복)",
    ]);
    expect(search(SAKI_STUDENTS, "소라이 사키")).toEqual(["소라이 사키", "소라이 사키(수영복)"]);
  });

  it("matches a given name that the stored name leads with the family name", () => {
    expect(search(SAKI_STUDENTS, "미사키").slice(0, 3)).toEqual([
      "이마시노 미사키",
      "쇼쿠호 미사키",
      "이마시노 미사키(수영복)",
    ]);
  });

  it("matches a syllable that is still being typed", () => {
    expect(search(SAKI_STUDENTS, "사ㅋ")).toEqual(search(SAKI_STUDENTS, "사키"));
  });

  it("keeps the index order within a tier and stops at the limit", () => {
    const entries = prepareGlobalSearchEntries<string>([
      { terms: { names: ["이벤트 사키"], longNames: [] }, result: "menu" },
      ...SAKI_STUDENTS.map(studentEntry),
    ]);
    expect(searchGlobalIndex(entries, "사키", 3)).toEqual(["소라이 사키", "소라이 사키(수영복)", "menu"]);
    expect(searchGlobalIndex(entries, "", 3)).toEqual([]);
    expect(searchGlobalIndex(entries, "없는이름", 3)).toEqual([]);
  });
});
