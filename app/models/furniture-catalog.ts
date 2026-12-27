import { parseFurnitureCategory, parseFurnitureRarity } from "~/domain/furniture-catalog";
import { graphql } from "~/graphql";
import type { FurnitureCatalogSourceQuery } from "~/graphql/graphql";
import { runQuery } from "~/lib/baql";
import { cacheKey, fetchSourceCached } from "~/lib/cache";
import { GAME_TEXT_LANGUAGES, type GameText, toGameText } from "~/lib/game-text";
import type { TranslatedLanguage } from "~/lib/site-language";

const FURNITURE_CATALOG_CACHE_KEY = cacheKey("source", "furniture-catalog", 2, "all");

const furnitureCatalogQuery = graphql(`
  query FurnitureCatalogSource {
    furnitures {
      uid
      name
      imageUrl
      rarity
      category
      subCategory
      tags
      interactionStudents {
        uid
        name
      }
    }
    furnitureThemes {
      uid
      name
      description
      previews {
        uid
        title
        imageUrl
        thumbnailUrl
      }
      furnitures {
        uid
      }
    }
  }
`);

const translatedFurnitureCatalogQuery = graphql(`
  query TranslatedFurnitureCatalogSource($languages: [Language!]!) {
    furnitures {
      uid
      localizedName(languages: $languages) {
        language
        value
      }
      imageUrl
      rarity
      category
      subCategory
      tags
      interactionStudents {
        uid
        localizedName(languages: $languages) {
          language
          value
        }
      }
    }
    furnitureThemes {
      uid
      localizedName(languages: $languages) {
        language
        value
      }
      previews {
        uid
        localizedTitle(languages: $languages) {
          language
          value
        }
        imageUrl
        thumbnailUrl
      }
      furnitures {
        uid
      }
    }
  }
`);

type FurnitureCatalogFurnitureQueryItem = FurnitureCatalogSourceQuery["furnitures"][number];
type FurnitureCatalogThemeQueryItem = FurnitureCatalogSourceQuery["furnitureThemes"][number];

// `Name` is a string on the Korean page. On a translated page it is the text in the language the game data has it in.
export type FurnitureCatalogItemSource<Name extends GameText | null = string> = Omit<
  FurnitureCatalogFurnitureQueryItem,
  "name" | "category" | "rarity" | "interactionStudents"
> & {
  name: Name;
  category: ReturnType<typeof parseFurnitureCategory>;
  rarity: ReturnType<typeof parseFurnitureRarity>;
  interactionStudents: { uid: string; name: Name }[];
};
export type FurnitureCatalogPreview<Name extends GameText | null = string> = Omit<
  FurnitureCatalogThemeQueryItem["previews"][number],
  "title"
> & { title: Name };
export type FurnitureCatalogThemeSource<Name extends GameText | null = string> = Omit<
  FurnitureCatalogThemeQueryItem,
  "name" | "previews" | "furnitures"
> & {
  name: Name;
  previews: FurnitureCatalogPreview<Name>[];
  furnitureUids: string[];
};

export type FurnitureCatalogSource<Name extends GameText | null = string> = {
  furnitures: FurnitureCatalogItemSource<Name>[];
  themes: FurnitureCatalogThemeSource<Name>[];
};

export async function getFurnitureCatalogSource(env: Env, forceRefresh = false): Promise<FurnitureCatalogSource> {
  return fetchSourceCached(
    env,
    FURNITURE_CATALOG_CACHE_KEY,
    async () => {
      const { data, error } = await runQuery(furnitureCatalogQuery, {});
      if (error) throw error;
      if (!data || !Array.isArray(data.furnitures) || !Array.isArray(data.furnitureThemes)) {
        throw new Error("BAQL furniture catalog response is missing furnitures or furniture themes");
      }

      const furnitures = data.furnitures.map(normalizeFurnitureCatalogItemSource);

      const themes = data.furnitureThemes.map((theme) => {
        const name = theme.name.trim();
        if (!name) throw new Error(`BAQL furniture theme ${theme.uid} is missing its name`);
        return {
          uid: theme.uid,
          name,
          description: theme.description,
          previews: theme.previews.map((preview) => {
            const title = preview.title.trim();
            const imageUrl = preview.imageUrl.trim();
            const thumbnailUrl = preview.thumbnailUrl.trim();
            if (!title || !imageUrl || !thumbnailUrl) {
              throw new Error(`BAQL furniture theme preview ${preview.uid} is missing required display data`);
            }
            return { uid: preview.uid, title, imageUrl, thumbnailUrl };
          }),
          furnitureUids: theme.furnitures.map(({ uid }) => uid),
        };
      });

      return { furnitures, themes };
    },
    forceRefresh,
    { rejectOnForcedRefresh: true },
  );
}

/** The catalog of a translated page. A Korean description, which the screen does not show, is left out. */
export async function getTranslatedFurnitureCatalogSource(
  env: Env, language: TranslatedLanguage,
  forceRefresh = false,
): Promise<FurnitureCatalogSource<GameText | null>> {
  return fetchSourceCached(
    env,
    cacheKey("source", "furniture-catalog", 2, `all:${language}`),
    async () => {
      const { data, error } = await runQuery(translatedFurnitureCatalogQuery, { languages: GAME_TEXT_LANGUAGES[language] });
      if (error) throw error;
      if (!data || !Array.isArray(data.furnitures) || !Array.isArray(data.furnitureThemes)) {
        throw new Error("BAQL furniture catalog response is missing furnitures or furniture themes");
      }

      const furnitures = data.furnitures.map(({ localizedName, interactionStudents, ...furniture }) => {
        const imageUrl = furniture.imageUrl.trim();
        if (!imageUrl) throw new Error(`BAQL furniture ${furniture.uid} is missing its image URL`);
        return {
          ...furniture,
          name: toGameText(localizedName, language),
          imageUrl,
          rarity: parseFurnitureRarity(furniture.rarity),
          category: parseFurnitureCategory(furniture.category),
          interactionStudents: interactionStudents.map((student) => ({
            uid: student.uid,
            name: toGameText(student.localizedName, language),
          })),
        };
      });

      const themes = data.furnitureThemes.map((theme) => ({
        uid: theme.uid,
        name: toGameText(theme.localizedName, language),
        description: null,
        previews: theme.previews.map((preview) => {
          const imageUrl = preview.imageUrl.trim();
          const thumbnailUrl = preview.thumbnailUrl.trim();
          if (!imageUrl || !thumbnailUrl) {
            throw new Error(`BAQL furniture theme preview ${preview.uid} is missing required display data`);
          }
          return { uid: preview.uid, title: toGameText(preview.localizedTitle, language), imageUrl, thumbnailUrl };
        }),
        furnitureUids: theme.furnitures.map(({ uid }) => uid),
      }));

      return { furnitures, themes };
    },
    forceRefresh,
    { rejectOnForcedRefresh: true },
  );
}

export function normalizeFurnitureCatalogItemSource(
  furniture: FurnitureCatalogFurnitureQueryItem,
): FurnitureCatalogItemSource {
  const name = furniture.name.trim();
  const imageUrl = furniture.imageUrl.trim();
  if (!name || !imageUrl) {
    throw new Error(`BAQL furniture ${furniture.uid} is missing its name or image URL`);
  }
  return {
    uid: furniture.uid,
    name,
    imageUrl,
    rarity: parseFurnitureRarity(furniture.rarity),
    category: parseFurnitureCategory(furniture.category),
    subCategory: furniture.subCategory,
    tags: furniture.tags,
    interactionStudents: furniture.interactionStudents.map(({ uid, name }) => ({ uid, name: name.trim() })),
  };
}
