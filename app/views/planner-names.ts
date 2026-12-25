// The English names of the students and resources on the growth, resource and relationship screens. A Korean page reads
// its names with the data itself, so it reads nothing here.
import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getEnglishItemCatalogNames } from "~/models/item-catalog";
import { getEnglishStudentSearchNames } from "~/models/student-directory";

/** A name as these screens show it: `nameLanguage` is set when the name is not in the language of the page. */
export type PlannerName = {
  name: string;
  nameLanguage?: GameTextLanguage;
  /** The other names search finds it by, which are not shown. */
  searchNames: string[];
};

function plannerName(name: GameText | null | undefined, searchNames: Array<string | null | undefined>): PlannerName {
  const shown = gameTextValue(name ?? null);
  const nameLanguage = gameTextLang(name);
  return {
    name: shown ?? NAME_UNAVAILABLE,
    ...(nameLanguage ? { nameLanguage } : {}),
    searchNames: [...new Set(searchNames.filter((value): value is string => Boolean(value) && value !== shown))],
  };
}

/**
 * Reads the English student names and returns a function that names a student by uid. `koreanNames` are the names
 * the student has in Korean, which search also matches. A failed read is reported to `onError` and names no student.
 */
export async function loadEnglishStudentNaming(
  env: Env,
  onError: (error: unknown) => void,
): Promise<(uid: string, koreanNames: string[]) => PlannerName> {
  let names: Awaited<ReturnType<typeof getEnglishStudentSearchNames>> = new Map();
  try {
    names = await getEnglishStudentSearchNames(env);
  } catch (error) {
    onError(error);
  }
  return (uid, koreanNames) => {
    const english = names.get(uid);
    return plannerName(english?.name, [...(english?.searchNames ?? []), ...koreanNames]);
  };
}

// Some entries without an official English name carry their Japanese one as the English name.
function markJapanese(name: GameText | null): GameText | null {
  return typeof name === "string" && /[\u3040-\u30ff\u4e00-\u9fff]/.test(name) ? { value: name, language: "ja" } : name;
}

export type ResourceNameSource = { uid: string; type: string; name: string };

/**
 * Reads the English item and equipment names and returns a function that names a resource. Search matches its Korean
 * and Japanese names too. A failed read is reported to `onError` and names no resource.
 */
export async function loadEnglishResourceNaming(
  env: Env,
  onError: (error: unknown) => void,
): Promise<(resource: ResourceNameSource) => PlannerName> {
  let names: Awaited<ReturnType<typeof getEnglishItemCatalogNames>> = {};
  try {
    names = await getEnglishItemCatalogNames(env);
  } catch (error) {
    onError(error);
  }
  return (resource) => {
    const english = names[`${resource.type}:${resource.uid}`];
    return plannerName(markJapanese(english?.name ?? null), [english?.japaneseName, resource.name]);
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
