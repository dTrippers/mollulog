import { hasRaidSeasonPage, raidTypeFromParam } from "~/domain/raid";
import { routeError } from "~/lib/http-errors";

/**
 * Throws the raid-not-found 404 unless the `:raidType` param names a raid type with season pages. Every loader under
 * `/raids/:raidType/:seasonIndex` calls it first: a `.data` request can name only some of the matched routes, so no
 * loader may rely on its parent's check, and a child's redirect must not win over the 404.
 */
export function assertRaidSeasonPageType(raidTypeParam: string | undefined): asserts raidTypeParam is string {
  if (!raidTypeParam || !hasRaidSeasonPage(raidTypeFromParam(raidTypeParam))) {
    throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
  }
}
