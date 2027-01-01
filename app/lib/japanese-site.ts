/**
 * Whether visitors can reach the Japanese site. It stays closed in production until the owner opens it: `/ja` addresses
 * lead to the Korean ones, and nothing on the site or in the sitemap names them. Staging, previews and local development
 * have it open. To open it, remove this function and its uses.
 */
export function isJapaneseSiteOpen(): boolean {
  return import.meta.env?.MODE !== "production";
}
