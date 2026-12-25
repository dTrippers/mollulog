/**
 * Whether visitors can reach the English site. It stays closed in production until the game data has its official
 * English names: `/en` addresses lead to the Korean ones, and nothing on the site or in the sitemap names them. Staging,
 * previews and local development have it open. To open it, remove this function and its uses.
 */
export function isEnglishSiteOpen(): boolean {
  return import.meta.env?.MODE !== "production";
}
