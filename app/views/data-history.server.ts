import type { ApiAuditHistoryFilter } from "~/domain/api-audit-history";
import { getFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getItemCatalogResources } from "~/models/item-catalog";
import type { ApiAuditEvent } from "~/models/mollulog-api";
import { getApiAuditHistory, getPersonalApiKeys } from "~/models/mollulog-api";
import { getAllStudents } from "~/models/student";
import type { ApiScope } from "~/domain/mollulog-api-spec";

export async function getDataHistoryView(
  env: Env,
  userId: number,
  { cursor, filter, ctx }: { cursor: string | null; filter: ApiAuditHistoryFilter; ctx?: ExecutionContext },
): Promise<{
  events: ApiAuditEvent[];
  nextCursor: string | null;
  filter: ApiAuditHistoryFilter;
  studentsByUid: Record<string, string>;
  itemNamesByUid: Record<string, string>;
  /** Names of the resources and furniture that inventory changes list, keyed `item:<uid>`, `equipment:<uid>` or `furniture:<uid>`. */
  inventoryNamesByKey: Record<string, string>;
  apiKeysByUid: Record<
    string,
    { scopes: ApiScope[]; createdAt: string; expiresAt: string; revokedAt: string | null }
  >;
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

  return {
    events: history.events,
    nextCursor: history.nextCursor,
    filter,
    studentsByUid: Object.fromEntries(students.map(({ uid, name }) => [uid, name])),
    itemNamesByUid: Object.fromEntries(itemResources.map(({ uid, name }) => [uid, name])),
    inventoryNamesByKey: Object.fromEntries([
      ...itemResources.map(({ type, uid, name }) => [`${type}:${uid}`, name]),
      ...(furnitureCatalog?.furnitures ?? []).map(({ uid, name }) => [`furniture:${uid}`, name]),
    ]),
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
