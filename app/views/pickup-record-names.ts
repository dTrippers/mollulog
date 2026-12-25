// The content and student names the recruitment record screens show on the English site. A Korean page reads its names
// with the data itself, so it reads nothing here.
import {
  type ContentNameSegments,
  contentNameText,
  type EnglishContentNameRow,
  NAME_UNAVAILABLE,
} from "~/domain/english-content-name";
import type { GameTextLanguage } from "~/lib/game-text";
import type { SiteLanguage } from "~/lib/site-language";
import { createEnglishNameReader } from "~/models/english-content-namer";
import { loadEnglishStudentNaming } from "./planner-names";

export type PickupContentName = { name: string; nameSegments?: ContentNameSegments; japaneseName?: string };
export type PickupStudentName = { name: string; nameLanguage?: GameTextLanguage; altNames?: string[] };

/**
 * Names the contents and students of the records. A name that cannot be read shows as unavailable, and `unavailable`
 * says so, for the screen to tell the visitor. `altNames` are the other names search finds a student by.
 */
export async function loadPickupRecordNaming(
  env: Env,
  language: SiteLanguage,
  contents: (EnglishContentNameRow & { name: string })[],
  onError: (error: unknown) => void,
) {
  if (language === "ko") {
    return {
      unavailable: false,
      content: (content: EnglishContentNameRow & { name: string }): PickupContentName => ({ name: content.name }),
      student: (_uid: string, koreanName: string): PickupStudentName => ({ name: koreanName }),
    };
  }

  let unavailable = false;
  const fail = (error: unknown) => {
    unavailable = true;
    onError(error);
  };
  const names = createEnglishNameReader(env);
  const [nameOf, gameData, studentName] = await Promise.all([
    names.namer(contents).catch((error) => {
      fail(error);
      return (): ContentNameSegments => [NAME_UNAVAILABLE];
    }),
    // The namer reads the same source and reports its failure.
    names.timeline().catch(() => null),
    loadEnglishStudentNaming(env, fail),
  ]);
  const japaneseNames = new Map(gameData?.events.map(({ uid, japaneseName }) => [uid, japaneseName]));
  return {
    unavailable,
    content: (content: EnglishContentNameRow & { name: string }): PickupContentName => {
      const nameSegments = nameOf(content);
      const japaneseName = content.contentUid ? japaneseNames.get(content.contentUid) : null;
      return { name: contentNameText(nameSegments), nameSegments, ...(japaneseName ? { japaneseName } : {}) };
    },
    student: (uid: string, koreanName: string): PickupStudentName => {
      const { name, nameLanguage, searchNames } = studentName(uid, [koreanName]);
      return { name, ...(nameLanguage ? { nameLanguage } : {}), altNames: searchNames };
    },
  };
}
