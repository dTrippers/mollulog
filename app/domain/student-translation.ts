import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { type GameText, type GameTextLanguage, gameTextValue, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

/** A localized text of BAQL, read in the languages of `GAME_TEXT_LANGUAGES`. */
export type LocalizedText = { value: string; language: GameTextLanguage } | null | undefined;

/** A game data name on a translated site. A name no source has says so instead of showing another language. */
export function translatedName(
  text: GameText | null | undefined,
  language: TranslatedLanguage,
): { name: string; lang?: GameTextLanguage } {
  if (!text) return { name: NAME_UNAVAILABLE[language] };
  return typeof text === "string" ? { name: text } : { name: text.value, lang: text.language };
}

type HeaderStudent = {
  uid: string;
  name: string;
  club?: { name: string | null } | null;
  interactionFurnitures: Array<{ uid: string; name: string }>;
  character: { studentVariants: Array<{ primaryStudent: { uid: string; name: string } }> };
  catalog?: {
    profile: { schoolYear?: string | null; age?: string | null; height?: string | null; hobby?: string | null };
  } | null;
};

/** The translated texts of a student's page header. */
export type TranslatedStudentHeader = {
  name: GameText | null;
  clubName: GameText | null;
  profile: { schoolYear: GameText | null; age: GameText | null; height: GameText | null; hobby: GameText | null };
  furnitureNames: Record<string, GameText | null>;
  /** The names of the character's variants, by primary student uid. */
  variantNames: Record<string, GameText | null>;
};

/** The languages of the header texts that are not in the language of the page, for their `lang` attributes. */
export type StudentHeaderTextLanguages = {
  name?: GameTextLanguage;
  club?: GameTextLanguage;
  schoolYear?: GameTextLanguage;
  age?: GameTextLanguage;
  height?: GameTextLanguage;
  hobby?: GameTextLanguage;
  furniture: Record<string, GameTextLanguage>;
  /** By primary student uid. */
  variants: Record<string, GameTextLanguage>;
};

/**
 * The header's student with every Korean text replaced by its translated one, so the components that show it take the same
 * shape on every site. A text that exists only in Japanese keeps its language beside it.
 */
export function localizeStudentHeader<Student extends HeaderStudent>(
  student: Student,
  translation: TranslatedStudentHeader,
  language: TranslatedLanguage,
): { student: Student; languages: StudentHeaderTextLanguages } {
  const name = translatedName(translation.name, language);
  const languages: StudentHeaderTextLanguages = { name: name.lang, furniture: {}, variants: {} };
  const optional = (key: "club" | "schoolYear" | "age" | "height" | "hobby", text: GameText | null) => {
    if (text && typeof text !== "string") languages[key] = text.language;
    return gameTextValue(text);
  };
  const clubName = optional("club", translation.clubName);
  return {
    student: {
      ...student,
      name: name.name,
      club: student.club && clubName ? { ...student.club, name: clubName } : null,
      interactionFurnitures: student.interactionFurnitures.map((furniture) => {
        const translated = translatedName(translation.furnitureNames[furniture.uid], language);
        if (translated.lang) languages.furniture[furniture.uid] = translated.lang;
        return { ...furniture, name: translated.name };
      }),
      character: {
        ...student.character,
        studentVariants: student.character.studentVariants.map((variant) => {
          const { uid } = variant.primaryStudent;
          const translated = translatedName(translation.variantNames[uid], language);
          if (translated.lang) languages.variants[uid] = translated.lang;
          return { ...variant, primaryStudent: { ...variant.primaryStudent, name: translated.name } };
        }),
      },
      catalog: student.catalog
        ? {
            ...student.catalog,
            profile: {
              ...student.catalog.profile,
              schoolYear: optional("schoolYear", translation.profile.schoolYear),
              age: optional("age", translation.profile.age),
              height: optional("height", translation.profile.height),
              hobby: optional("hobby", translation.profile.hobby),
            },
          }
        : student.catalog,
    } as Student,
    languages,
  };
}

/** A skill's translated description, in the shape of the Korean one. */
export type LocalizedDescription<Description> = { language: GameTextLanguage; value: Description } | null | undefined;

/** The languages of the texts of a student's detail data that are not in the language of the page. */
export type StudentTextLanguages = { nameLang?: GameTextLanguage; descriptionLang?: GameTextLanguage };

export type TranslatedStudentDetailTexts<Description> = {
  name: GameText | null;
  weaponName: LocalizedText;
  gearName: LocalizedText;
  /** By equipment uid. */
  equipmentNames: ReadonlyMap<string, LocalizedText>;
  /** By skill uid. */
  skills: ReadonlyMap<string, { name: LocalizedText; description: LocalizedDescription<Description> }>;
};

type DetailStudent<Description> = {
  name: string;
  catalog?: { weapon: { name: string }; gear?: { name: string } | null } | null;
  skills: Array<{ uid: string; name: string; description?: Description | null }>;
};

type DetailCatalog = { equipment: Array<{ uid: string; name: string }> } | null;

function replaceName<Entry extends { name: string }>(
  entry: Entry,
  text: LocalizedText,
  language: TranslatedLanguage,
): Entry & StudentTextLanguages {
  const { name, lang } = translatedName(toGameText(text, language), language);
  return { ...entry, name, ...(lang ? { nameLang: lang } : {}) };
}

/** The detail data with every Korean text the page shows replaced by its translated one. */
export function localizeStudentDetail<
  Description,
  Student extends DetailStudent<Description>,
  Catalog extends DetailCatalog,
>(
  student: Student,
  catalog: Catalog,
  texts: TranslatedStudentDetailTexts<Description>,
  language: TranslatedLanguage,
): { student: Student; studentCatalog: Catalog } {
  return {
    student: {
      ...student,
      name: translatedName(texts.name, language).name,
      catalog: student.catalog
        ? {
            ...student.catalog,
            weapon: replaceName(student.catalog.weapon, texts.weaponName, language),
            gear: student.catalog.gear ? replaceName(student.catalog.gear, texts.gearName, language) : student.catalog.gear,
          }
        : student.catalog,
      skills: student.skills.map((skill) => {
        const translated = texts.skills.get(skill.uid);
        const description = translated?.description;
        return {
          ...replaceName(skill, translated?.name, language),
          // A description without a text for the page is left out instead of staying Korean.
          description: description?.value ?? null,
          ...(description && description.language !== language ? { descriptionLang: description.language } : {}),
        };
      }),
    },
    studentCatalog: (catalog && {
      ...catalog,
      equipment: catalog.equipment.map((equipment) => replaceName(equipment, texts.equipmentNames.get(equipment.uid), language)),
    }) as Catalog,
  };
}
