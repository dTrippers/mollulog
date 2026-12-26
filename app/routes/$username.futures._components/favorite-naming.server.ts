import { type ContentNameSegments, contentNameText, NAME_UNAVAILABLE } from "~/domain/english-content-name";
import { createEnglishNameReader } from "~/models/english-content-namer";
import { englishStudentName } from "~/models/english-recruitment-name";
import { type FavoriteEventNaming, KOREAN_FAVORITE_NAMING, type NamedContent } from "./favorite-events";

/**
 * The English names of the events and students of the favorite list. Story and event names come from different
 * sources, so each is read apart: one that fails leaves only its own names out.
 */
export async function loadEnglishFavoriteNaming(
  env: Env,
  contents: readonly NamedContent[],
  onError: (error: unknown) => void,
): Promise<FavoriteEventNaming> {
  if (contents.length === 0) return KOREAN_FAVORITE_NAMING;

  const reader = createEnglishNameReader(env);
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
      const nameSegments: ContentNameSegments = namer ? namer(content) : [NAME_UNAVAILABLE];
      return { name: contentNameText(nameSegments), nameSegments };
    },
    student: (studentUid, koreanName) => {
      if (!students) return { name: NAME_UNAVAILABLE };
      const { studentName, studentNameLanguage } = englishStudentName(studentUid, koreanName, students);
      return { name: studentName, nameLanguage: studentNameLanguage };
    },
    unavailable,
  };
}
