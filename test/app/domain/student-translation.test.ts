import { describe, expect, it } from "@jest/globals";
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { buildTranslatedStudentRelationshipStories } from "~/domain/student-relationship-stories";
import { localizeStudentDetail, localizeStudentHeader } from "~/domain/student-translation";

const japanese = (value: string) => ({ value, language: "ja" as const });
const translation = (value: string) => ({ value, language: "en" as const });

describe("localizeStudentHeader", () => {
  const student = {
    uid: "10000",
    name: "아루",
    club: { name: "흥신소 68" },
    interactionFurnitures: [{ uid: "f1", name: "소파" }],
    character: { studentVariants: [{ primaryStudent: { uid: "10013", name: "아루(새해)" } }] },
    catalog: { profile: { schoolYear: "2학년", age: "16세", height: "160cm", hobby: "경영" } },
  };

  it("replaces every Korean text and keeps the language of the Japanese ones", () => {
    const { student: localized, languages } = localizeStudentHeader(
      student,
      {
        name: "Aru",
        clubName: { value: "便利屋68", language: "ja" },
        profile: {
          schoolYear: { value: "2年生", language: "ja" },
          age: { value: "16歳", language: "ja" },
          height: "160cm",
          hobby: null,
        },
        furnitureNames: { f1: "Sofa" },
        variantNames: { "10013": "Aru (New Year)" },
      },
      "en",
    );
    expect(localized).toEqual({
      uid: "10000",
      name: "Aru",
      club: { name: "便利屋68" },
      interactionFurnitures: [{ uid: "f1", name: "Sofa" }],
      character: { studentVariants: [{ primaryStudent: { uid: "10013", name: "Aru (New Year)" } }] },
      catalog: { profile: { schoolYear: "2年生", age: "16歳", height: "160cm", hobby: null } },
    });
    expect(languages).toEqual({ club: "ja", schoolYear: "ja", age: "ja", furniture: {}, variants: {} });
  });

  it("says a name is unavailable instead of showing the Korean one", () => {
    const { student: localized } = localizeStudentHeader(
      student,
      {
        name: null,
        clubName: null,
        profile: { schoolYear: null, age: null, height: null, hobby: null },
        furnitureNames: {},
        variantNames: {},
      },
      "en",
    );
    expect(localized.name).toBe(NAME_UNAVAILABLE.en);
    expect(localized.club).toBeNull();
    expect(localized.interactionFurnitures).toEqual([{ uid: "f1", name: NAME_UNAVAILABLE.en }]);
  });
});

describe("localizeStudentDetail", () => {
  const student = {
    name: "아루",
    catalog: { weapon: { name: "무기" }, gear: null },
    skills: [
      { uid: "ex", name: "스킬", description: "설명" as string | null },
      { uid: "normal", name: "기본", description: "설명" as string | null },
    ],
  };

  it("replaces names and descriptions, and leaves out a description no source has", () => {
    const localized = localizeStudentDetail(
      student,
      { equipment: [{ uid: "e1", name: "모자" }] },
      {
        name: "Aru",
        weaponName: japanese("ワインレッド・アドマイアー"),
        gearName: undefined,
        equipmentNames: new Map([["e1", translation("Hat")]]),
        skills: new Map([["ex", { name: japanese("ハードボイルドショット"), description: japanese("説明") }]]),
      },
      "en",
    );
    expect(localized.student).toEqual({
      name: "Aru",
      catalog: { weapon: { name: "ワインレッド・アドマイアー", nameLang: "ja" }, gear: null },
      skills: [
        { uid: "ex", name: "ハードボイルドショット", nameLang: "ja", description: "説明", descriptionLang: "ja" },
        { uid: "normal", name: NAME_UNAVAILABLE.en, description: null },
      ],
    });
    expect(localized.studentCatalog).toEqual({ equipment: [{ uid: "e1", name: "Hat" }] });
  });
});

describe("buildTranslatedStudentRelationshipStories", () => {
  it("keeps the language of a Japanese title and says when there is none", () => {
    const row = { favorRank: 2, pyroxeneAmount: 40, memoryLobby: false };
    expect(
      buildTranslatedStudentRelationshipStories(
        [
          { ...row, uid: "1", episode: 1, title: "A Title" },
          { ...row, uid: "2", episode: 2, title: { value: "題名", language: "ja" } },
          { ...row, uid: "3", episode: 3, title: null },
        ],
        "en",
      ).map(({ title, titleLang }) => [title, titleLang]),
    ).toEqual([
      ["A Title", undefined],
      ["題名", "ja"],
      [NAME_UNAVAILABLE.en, undefined],
    ]);
  });
});
