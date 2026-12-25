import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { type GameText, type GameTextLanguage, gameTextValue } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";

/**
 * The `lang` of a game name on an English page: the game data has no English for some names, which are then in
 * Japanese. Undefined for a name in the language of the page, and for every name of a Korean page.
 */
export function gameNameLang(
  name: string | null | undefined,
  pageLanguage: SiteLanguage,
): GameTextLanguage | undefined {
  if (pageLanguage === "ko" || !name) return undefined;
  if (/[\uac00-\ud7a3]/.test(name)) return "ko";
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(name) ? "ja" : undefined;
}

type NamedStudent = { uid: string; name: string };

/**
 * Names the students of a shop (bonus students and furniture interaction students) as the English site names them, which
 * includes names the game data's own English does not have yet. A student without a name there keeps the one it has.
 */
export function withEnglishStudentNames<
  Content extends {
    shopResources: { resource: { interactionStudents?: NamedStudent[] } }[];
    eventRewardBonus: { rewardBonuses: { student: NamedStudent }[] }[];
  },
>(content: Content, names: ReadonlyMap<string, GameText | null>): Content {
  const named = <Student extends NamedStudent>(student: Student): Student => {
    const name = names.get(student.uid);
    return name ? { ...student, name: gameTextValue(name) } : student;
  };
  return {
    ...content,
    shopResources: content.shopResources.map((shopResource) =>
      shopResource.resource.interactionStudents
        ? {
            ...shopResource,
            resource: {
              ...shopResource.resource,
              interactionStudents: shopResource.resource.interactionStudents.map(named),
            },
          }
        : shopResource,
    ),
    eventRewardBonus: content.eventRewardBonus.map((bonus) => ({
      ...bonus,
      rewardBonuses: bonus.rewardBonuses.map((entry) => ({ ...entry, student: named(entry.student) })),
    })),
  };
}

/**
 * Puts the English of a BAQL answer in place of the Korean the same query reads: each node with a `localizedName` or
 * `localizedDescription`, which holds the English text or else the Japanese one, takes it as its `name` or
 * `description`. A name the data has in neither language is unavailable, never the Korean one.
 */
export function withEnglishNames<T>(node: T): T {
  if (Array.isArray(node)) return node.map(withEnglishNames) as T;
  if (node === null || typeof node !== "object") return node;
  const result: Record<string, unknown> = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, withEnglishNames(value)]),
  );
  const { localizedName, localizedDescription } = result as {
    localizedName?: { value: string } | null;
    localizedDescription?: { value: string } | null;
  };
  if ("localizedName" in result) result.name = localizedName?.value || NAME_UNAVAILABLE;
  if (localizedDescription?.value) result.description = localizedDescription.value;
  return result as T;
}
