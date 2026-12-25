// The English names of the bosses and students on the raid screens. A Korean page reads its names with the data itself,
// so it reads nothing here.
import { NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { RaidPartyStudentMap } from "~/domain/raid-party";
import { gameTextLang, gameTextValue } from "~/lib/game-text";
import type { GameTextLanguage } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";
import { getEnglishRaidBossNames } from "~/models/raid";
import { getStudentDirectoryStudents } from "~/models/student-directory";

type NamedRaid = { raidBoss: { uid: string; name: string | null | undefined } };

/** A boss name as a screen shows it: `nameLanguage` is set when the name is not in the language of the page. */
export type NamedRaidBoss<Raid extends NamedRaid> = Raid & {
  raidBoss: Raid["raidBoss"] & { nameLanguage?: GameTextLanguage };
};

/** Reads the boss names of a language and returns a function that puts them on raid schedules. */
export async function loadRaidBossNaming(
  env: Env,
  language: SiteLanguage,
): Promise<<Raid extends NamedRaid>(raid: Raid) => NamedRaidBoss<Raid>> {
  if (language === "ko") return (raid) => raid;
  const names = new Map((await getEnglishRaidBossNames(env)).map(({ uid, name }) => [uid, name]));
  return (raid) => {
    const name = names.get(raid.raidBoss.uid) ?? null;
    return {
      ...raid,
      raidBoss: { ...raid.raidBoss, name: gameTextValue(name), nameLanguage: gameTextLang(name) },
    };
  };
}

/**
 * `loadRaidBossNaming` for a screen that shows more than boss names: a failed read leaves only the names out.
 */
export async function loadRaidBossNamingOrUnavailable(
  env: Env,
  language: SiteLanguage,
  onError: (error: unknown) => void,
): Promise<<Raid extends NamedRaid>(raid: Raid) => NamedRaidBoss<Raid>> {
  try {
    return await loadRaidBossNaming(env, language);
  } catch (error) {
    onError(error);
    return (raid) => ({ ...raid, raidBoss: { ...raid.raidBoss, name: NAME_UNAVAILABLE } });
  }
}

/**
 * Puts the names of a language on the students of a raid screen. A form the student list leaves out takes the name of
 * its representative.
 */
export async function localizeRaidStudents(
  env: Env,
  students: RaidPartyStudentMap,
  language: SiteLanguage,
): Promise<RaidPartyStudentMap> {
  if (language === "ko") return students;
  const directory = await getStudentDirectoryStudents(env, true, "en");
  const byUid = new Map(directory.map((student) => [student.uid, student]));
  return Object.fromEntries(
    Object.entries(students).map(([uid, student]) => {
      const english = byUid.get(uid) ?? (student.primaryUid ? byUid.get(student.primaryUid) : undefined);
      const name = english?.name ?? null;
      return [
        uid,
        {
          ...student,
          name: gameTextValue(name) ?? "",
          nameLanguage: gameTextLang(name),
          altNames: english?.altNames ?? [],
        },
      ];
    }),
  );
}
