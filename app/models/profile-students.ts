import { NAME_UNAVAILABLE } from "~/domain/content-name";
import { type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { getAllStudents } from "~/models/student";
import { getTranslatedStudentSearchNames } from "~/models/student-directory";

export type ProfileStudent = {
  uid: string;
  name: string;
  // The language of the name where it is not the page's.
  nameLang?: GameTextLanguage;
  altNames: string[];
  order: number;
};

/**
 * The students a profile picture is chosen from, in order. On the English site they carry their English names and are
 * searched by their Korean words too. `namesFailed` is set when the English names could not be read.
 */
export async function getProfileStudents(
  env: Env,
  language: SiteLanguage,
  ctx: ExecutionContext | undefined,
): Promise<{ allStudents: ProfileStudent[]; namesFailed?: true }> {
  const [allStudents, translatedNames] = await Promise.all([
    getAllStudents(env, true),
    language === DEFAULT_SITE_LANGUAGE
      ? null
      : getTranslatedStudentSearchNames(env, language).catch((error) => {
          getLogger(env, ctx, { scope: "profile-students" }).error("Failed to read English student names", error);
          return "failed" as const;
        }),
  ]);
  const students = [...allStudents]
    .sort((a, b) => a.order - b.order)
    .map(({ uid, name, altNames, order }): ProfileStudent => {
      if (translatedNames === null) return { uid, name, altNames, order };
      const translation = translatedNames === "failed" ? undefined : translatedNames.get(uid);
      return {
        uid,
        name: gameTextValue(translation?.name ?? null) ?? NAME_UNAVAILABLE[language],
        nameLang: gameTextLang(translation?.name),
        altNames: [name, ...altNames, ...(translation?.searchNames ?? [])],
        order,
      };
    });
  return { allStudents: students, ...(translatedNames === "failed" ? { namesFailed: true as const } : {}) };
}
