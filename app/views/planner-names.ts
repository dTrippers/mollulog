// The English names of the students and resources on the growth, resource and relationship screens. A Korean page reads
// its names with the data itself, so it reads nothing here.
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getTranslatedItemCatalogNames } from "~/models/item-catalog";
import { getTranslatedStudentSearchNames } from "~/models/student-directory";
import type { TranslatedLanguage } from "~/lib/site-language";

/** A name as these screens show it: `nameLanguage` is set when the name is not in the language of the page. */
export type PlannerName = {
  name: string;
  nameLanguage?: GameTextLanguage;
  /** The other names search finds it by, which are not shown. */
  searchNames: string[];
};

function plannerName(
  name: GameText | null | undefined,
  searchNames: Array<string | null | undefined>,
  language: TranslatedLanguage,
): PlannerName {
  const shown = gameTextValue(name ?? null);
  const nameLanguage = gameTextLang(name);
  return {
    name: shown ?? NAME_UNAVAILABLE[language],
    ...(nameLanguage ? { nameLanguage } : {}),
    searchNames: [...new Set(searchNames.filter((value): value is string => Boolean(value) && value !== shown))],
  };
}

/**
 * Reads the student names of a language and returns a function that names a student by uid. `koreanNames` are the names
 * the student has in Korean, which search also matches. A failed read is reported to `onError` and names no student.
 */
export async function loadTranslatedStudentNaming(
  env: Env,
  language: TranslatedLanguage,
  onError: (error: unknown) => void,
): Promise<(uid: string, koreanNames: string[]) => PlannerName> {
  let names: Awaited<ReturnType<typeof getTranslatedStudentSearchNames>> = new Map();
  try {
    names = await getTranslatedStudentSearchNames(env, language);
  } catch (error) {
    onError(error);
  }
  return (uid, koreanNames) => {
    const translation = names.get(uid);
    return plannerName(translation?.name, [...(translation?.searchNames ?? []), ...koreanNames], language);
  };
}

// On the English site, some entries without an official English name carry their Japanese one as the English name.
function markJapanese(name: GameText | null, language: TranslatedLanguage): GameText | null {
  return language !== "ja" && typeof name === "string" && /[\u3040-\u30ff\u4e00-\u9fff]/.test(name) ? { value: name, language: "ja" } : name;
}

export type ResourceNameSource = { uid: string; type: string; name: string };

/**
 * Reads the item and equipment names of a language and returns a function that names a resource. Search matches its Korean
 * and Japanese names too. A failed read is reported to `onError` and names no resource.
 */
export async function loadTranslatedResourceNaming(
  env: Env,
  language: TranslatedLanguage,
  onError: (error: unknown) => void,
): Promise<(resource: ResourceNameSource) => PlannerName> {
  let names: Awaited<ReturnType<typeof getTranslatedItemCatalogNames>> = {};
  try {
    names = await getTranslatedItemCatalogNames(env, language);
  } catch (error) {
    onError(error);
  }
  return (resource) => {
    const translation = names[`${resource.type}:${resource.uid}`];
    return plannerName(markJapanese(translation?.name ?? null, language), [translation?.japaneseName, resource.name], language);
  };
}

/** Puts the English names on records that hold a resource, without the names only search reads. */
export function withResourceNames<Resource extends ResourceNameSource>(
  resources: Resource[],
  naming: (resource: ResourceNameSource) => PlannerName,
): Array<Resource & { nameLanguage?: GameTextLanguage }> {
  return resources.map((resource) => {
    const { name, nameLanguage } = naming(resource);
    return { ...resource, name, ...(nameLanguage ? { nameLanguage } : {}) };
  });
}
