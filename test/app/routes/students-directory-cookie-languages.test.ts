/**
 * @jest-environment jsdom
 */
import { beforeEach, describe, expect, it } from "@jest/globals";
import { defaultStudentDirectoryFilterState } from "~/domain/student-directory";
import type { SiteLanguage } from "~/lib/site-language";
import type { StudentDirectoryStudent } from "~/models/student-directory";
import {
  readStudentDirectoryFilterStateFromCookie,
  writeStudentDirectoryFilterStateCookie,
} from "~/routes/students._components/student-directory-cookie";

const COOKIE = "mollulog_students_filter";

function directory(...names: StudentDirectoryStudent["name"][]): StudentDirectoryStudent[] {
  return names.map((name, index) => ({ uid: String(index), name, equipments: [], altNames: [] }) as never);
}

const students: Record<SiteLanguage, StudentDirectoryStudent[]> = {
  ko: directory("히나", "히나(수영복)", "코코나(온천)"),
  en: directory("Hina", "Hina (Swimsuit)", { value: "ココナ（温泉）", language: "ja" }),
  ja: directory("ヒナ", "ヒナ（水着）", "ココナ（温泉）"),
};

const read = (language: SiteLanguage) =>
  readStudentDirectoryFilterStateFromCookie(document.cookie, COOKIE, students[language], language);
const change = (language: SiteLanguage, state: Partial<ReturnType<typeof read>>) =>
  writeStudentDirectoryFilterStateCookie(COOKIE, { ...read(language), ...state }, students[language], language);

describe("the outfit filter of the student directories", () => {
  beforeEach(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: the test starts without the cookie
    document.cookie = `${COOKIE}=; Max-Age=0; Path=/`;
  });

  it("keeps each language's outfits when the other directory changes a setting", () => {
    change("ko", { costumes: ["수영복"] });
    change("en", { displayBy: "age" });
    expect(read("en")).toMatchObject({ costumes: [], displayBy: "age" });
    expect(read("ko")).toMatchObject({ costumes: ["수영복"], displayBy: "age" });

    change("en", { costumes: ["Swimsuit", "温泉"] });
    change("ko", { groupBy: "school" });
    expect(read("en")).toMatchObject({ costumes: ["Swimsuit", "温泉"], groupBy: "school" });

    change("ja", { costumes: ["水着"] });
    expect(read("ja").costumes).toEqual(["水着"]);
    expect(read("ko").costumes).toEqual(["수영복"]);

    change("ko", { costumes: [] });
    expect(read("ko").costumes).toEqual([]);
    expect(read("en").costumes).toEqual(["Swimsuit", "温泉"]);
  });

  it("reads a cookie written before the English directory existed", () => {
    const stored = { ...defaultStudentDirectoryFilterState, costumes: ["수영복"], sort: "name" };
    // biome-ignore lint/suspicious/noDocumentCookie: the cookie of an earlier visit
    document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(stored))}; Path=/`;

    expect(read("ko")).toMatchObject({ costumes: ["수영복"], sort: "name" });
    expect(read("en")).toMatchObject({ costumes: [], sort: "name" });
  });
});
