import { buildFurnitureCatalogView, type FurnitureCatalogView } from "~/domain/furniture-catalog-view";
import { isTranslatedLanguage, type SiteLanguage, type TranslatedLanguage } from "~/lib/site-language";
import { getTranslatedFurnitureCatalogSource, getFurnitureCatalogSource } from "~/models/furniture-catalog";
import { getTranslatedStudentNamesByUid } from "~/models/student-directory";
import { getUserFurnitureInventoryMap } from "~/models/user-furniture-inventory";

export async function getFurnitureCatalogView(
  env: Env,
  userId: number | null,
  forceRefresh = false,
  language: SiteLanguage = "ko",
): Promise<FurnitureCatalogView> {
  const [catalog, ownedQuantities] = await Promise.all([
    isTranslatedLanguage(language) ? getTranslatedCatalog(env, language, forceRefresh) : getFurnitureCatalogSource(env, forceRefresh),
    userId === null ? Promise.resolve({}) : getUserFurnitureInventoryMap(env, userId),
  ]);
  return buildFurnitureCatalogView(catalog, ownedQuantities);
}

// Students are named as in the student directory; one the directory does not have keeps the name of the game data.
async function getTranslatedCatalog(env: Env, language: TranslatedLanguage, forceRefresh: boolean) {
  const [catalog, studentNames] = await Promise.all([
    getTranslatedFurnitureCatalogSource(env, language, forceRefresh),
    getTranslatedStudentNamesByUid(env, language),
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
