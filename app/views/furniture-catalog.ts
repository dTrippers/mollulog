import { buildFurnitureCatalogView, type FurnitureCatalogView } from "~/domain/furniture-catalog-view";
import type { SiteLanguage } from "~/lib/site-language";
import { getEnglishFurnitureCatalogSource, getFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getEnglishStudentNamesByUid } from "~/models/student-directory";
import { getUserFurnitureInventoryMap } from "~/models/user-furniture-inventory";

export async function getFurnitureCatalogView(
  env: Env,
  userId: number | null,
  forceRefresh = false,
  language: SiteLanguage = "ko",
): Promise<FurnitureCatalogView> {
  const [catalog, ownedQuantities] = await Promise.all([
    language === "en" ? getEnglishCatalog(env, forceRefresh) : getFurnitureCatalogSource(env, forceRefresh),
    userId === null ? Promise.resolve({}) : getUserFurnitureInventoryMap(env, userId),
  ]);
  return buildFurnitureCatalogView(catalog, ownedQuantities);
}

// Students are named as in the student directory; one the directory does not have keeps the name of the game data.
async function getEnglishCatalog(env: Env, forceRefresh: boolean) {
  const [catalog, studentNames] = await Promise.all([
    getEnglishFurnitureCatalogSource(env, forceRefresh),
    getEnglishStudentNamesByUid(env),
  ]);
  return {
    ...catalog,
    furnitures: catalog.furnitures.map((furniture) => ({
      ...furniture,
      interactionStudents: furniture.interactionStudents.map(({ uid, name }) => ({
        uid,
        name: studentNames.get(uid) ?? name,
      })),
    })),
  };
}
