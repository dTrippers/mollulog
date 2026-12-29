import { type ContentNameSegments, contentNameText, NAME_UNAVAILABLE } from "~/domain/content-name";
import { createNameReader } from "~/models/content-namer";
import { translatedStudentName } from "~/models/recruitment-name";
import { type FavoriteEventNaming, KOREAN_FAVORITE_NAMING, type NamedContent } from "./favorite-events";
import type { TranslatedLanguage } from "~/lib/site-language";

/**
 * The English names of the events and students of the favorite list. Story and event names come from different
 * sources, so each is read apart: one that fails leaves only its own names out.
 */
export async function loadTranslatedFavoriteNaming(
  env: Env, language: TranslatedLanguage,
  contents: readonly NamedContent[],
  onError: (error: unknown) => void,
): Promise<FavoriteEventNaming> {
  if (contents.length === 0) return KOREAN_FAVORITE_NAMING;

  const reader = createNameReader(env, language);
  let unavailable = false;
  const orUnavailable = <T>(read: Promise<T>) =>
    read.catch((error: unknown) => {
      unavailable = true;
      onError(error);
      return null;
    });
  const stories = contents.filter(({ contentType }) => contentType === "main_story");
  const events = contents.filter(({ contentType }) => contentType !== "main_story");
  const [nameStory, nameEvent, students] = await Promise.all([
    orUnavailable(reader.namer(stories)),
    orUnavailable(reader.namer(events)),
    orUnavailable(reader.students()),
  ]);

  return {
    content: (content) => {
      const namer = content.contentType === "main_story" ? nameStory : nameEvent;
      const nameSegments: ContentNameSegments = namer ? namer(content) : [NAME_UNAVAILABLE[language]];
      return { name: contentNameText(nameSegments), nameSegments };
    },
    student: (studentUid, koreanName) => {
      if (!students) return { name: NAME_UNAVAILABLE[language] };
      const { studentName, studentNameLanguage } = translatedStudentName(studentUid, koreanName, students, language);
      return { name: studentName, nameLanguage: studentNameLanguage };
    },
    unavailable,
  };
}
