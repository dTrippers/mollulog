import type { ApiAuditHistoryFilter } from "~/domain/api-audit-history";
import { NAME_UNAVAILABLE } from "~/domain/content-name";
import type { GameText } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import { isTranslatedLanguage, type SiteLanguage } from "~/lib/site-language";
import { getTranslatedFurnitureCatalogSource, getFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getTranslatedItemCatalogNames, getItemCatalogResources } from "~/models/item-catalog";
import type { ApiAuditEvent } from "~/models/mollulog-api";
import { getApiAuditHistory, getPersonalApiKeys } from "~/models/mollulog-api";
import { getAllStudents } from "~/models/student";
import { getTranslatedStudentNamesByUid } from "~/models/student-directory";
import type { ApiScope } from "~/domain/mollulog-api-spec";

export async function getDataHistoryView(
  env: Env,
  userId: number,
  {
    cursor,
    filter,
    language = "ko",
    ctx,
  }: { cursor: string | null; filter: ApiAuditHistoryFilter; language?: SiteLanguage; ctx?: ExecutionContext },
): Promise<{
  events: ApiAuditEvent[];
  nextCursor: string | null;
  filter: ApiAuditHistoryFilter;
  studentsByUid: Record<string, GameText>;
  itemNamesByUid: Record<string, GameText>;
  /** Names of the resources and furniture that inventory changes list, keyed `item:<uid>`, `equipment:<uid>` or `furniture:<uid>`. */
  inventoryNamesByKey: Record<string, GameText>;
  /** English site only: a read of names failed, so some rows are named "Name unavailable". */
  namesFailed: boolean;
  apiKeysByUid: Record<string, { scopes: ApiScope[]; createdAt: string; expiresAt: string; revokedAt: string | null }>;
}> {
  const [history, students, itemResources, apiKeys] = await Promise.all([
    getApiAuditHistory(env, userId, { limit: 50, cursor, filter }, { ctx }),
    getAllStudents(env, true),
    getItemCatalogResources(env),
    getPersonalApiKeys(env, userId, { ctx }),
  ]);
  // Furniture names come from another catalog, read only when the page lists a furniture change.
  const furnitureCatalog = history.events.some((event) => event.inventory === "furniture")
    ? await getFurnitureCatalogSource(env)
    : null;

  // The translated names replace the Korean ones by uid. A source that fails names none of its own rows, and only those.
  let namesFailed = false;
  const readTranslated = async <T>(read: () => Promise<T>): Promise<T | null> => {
    try {
      return await read();
    } catch (error) {
      namesFailed = true;
      if (ctx) getLogger(env, ctx, { route: "data-history" }).error("translated history names unavailable", error);
      return null;
    }
  };
  const translation =
    isTranslatedLanguage(language)
      ? await Promise.all([
          readTranslated(() => getTranslatedStudentNamesByUid(env, language)),
          readTranslated(() => getTranslatedItemCatalogNames(env, language)),
          furnitureCatalog ? readTranslated(() => getTranslatedFurnitureCatalogSource(env, language)) : null,
        ])
      : null;
  const translatedFurnitureByUid = new Map(translation?.[2]?.furnitures.map(({ uid, name }) => [uid, name]));

  const studentName = (uid: string, name: string): GameText =>
    translation ? (translation[0]?.get(uid) ?? NAME_UNAVAILABLE[language]) : name;
  const itemName = (type: string, uid: string, name: string): GameText =>
    translation ? (translation[1]?.[`${type}:${uid}`]?.name ?? NAME_UNAVAILABLE[language]) : name;
  const furnitureName = (uid: string, name: string): GameText =>
    translation ? (translatedFurnitureByUid.get(uid) ?? NAME_UNAVAILABLE[language]) : name;

  return {
    events: history.events,
    nextCursor: history.nextCursor,
    filter,
    studentsByUid: Object.fromEntries(students.map(({ uid, name }) => [uid, studentName(uid, name)])),
    itemNamesByUid: Object.fromEntries(itemResources.map(({ type, uid, name }) => [uid, itemName(type, uid, name)])),
    inventoryNamesByKey: Object.fromEntries([
      ...itemResources.map(({ type, uid, name }) => [`${type}:${uid}`, itemName(type, uid, name)]),
      ...(furnitureCatalog?.furnitures ?? []).map(({ uid, name }) => [`furniture:${uid}`, furnitureName(uid, name)]),
    ]),
    namesFailed,
    apiKeysByUid: Object.fromEntries(
      apiKeys.map(({ uid, scopes, createdAt, expiresAt, revokedAt }) => [
        uid,
        {
          scopes,
          createdAt: createdAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          revokedAt: revokedAt?.toISOString() ?? null,
        },
      ]),
    ),
  };
}
