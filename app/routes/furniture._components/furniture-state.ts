import type { FurnitureCategory, FurnitureRarity } from "~/domain/furniture-catalog";
import { defineMessages } from "~/lib/messages";
import { DEFAULT_SITE_LANGUAGE, type SiteLanguage } from "~/lib/site-language";
import { furnitureMessages } from "./furniture-messages";

export type FurnitureCatalogMode = "themes" | "all";

export type StoredFurnitureCatalogState = {
  mode: FurnitureCatalogMode;
  categories: FurnitureCategory[];
  rarities: FurnitureRarity[];
  onlyWithInteractionStudents: boolean;
};

export const FURNITURE_CATALOG_STORAGE_KEY = "mollulog::furniture-catalog::view";
export const MAX_FURNITURE_INVENTORY_QUANTITY = 2_147_483_647;

export const FURNITURE_INPUT_ERROR_MESSAGES = {
  emptyRecorded: "기록한 수량은 비워 둘 수 없어요.",
  notNonNegativeInteger: "0 이상의 정수만 입력할 수 있어요.",
  exceedsMax: "최대 수량(2,147,483,647)보다 많아요.",
  saveFailed: "저장하지 못했어요.",
} as const;

export const furnitureInputErrors = defineMessages({
  ko: FURNITURE_INPUT_ERROR_MESSAGES,
  en: {
    emptyRecorded: "A recorded quantity can't be left empty.",
    notNonNegativeInteger: "Enter a whole number of 0 or more.",
    exceedsMax: "The number is over the maximum of 2,147,483,647.",
    saveFailed: "Couldn't save.",
  },
});

const VALID_CATEGORIES = new Set<FurnitureCategory>(["furnitures", "decorations", "interiors"]);
const VALID_RARITIES = new Set<FurnitureRarity>([1, 2, 3, 4]);

export function isValidFurnitureInventoryQuantityInput(value: string): boolean {
  const normalizedValue = value.trim();
  const quantity = Number(normalizedValue);
  const digitsOnly =
    normalizedValue.length > 0 && [...normalizedValue].every((character) => character >= "0" && character <= "9");
  return digitsOnly && Number.isSafeInteger(quantity) && quantity <= MAX_FURNITURE_INVENTORY_QUANTITY;
}

export function getFurnitureQuantityInputError(
  value: string,
  { hasStoredQuantity }: { hasStoredQuantity: boolean },
  language: SiteLanguage = DEFAULT_SITE_LANGUAGE,
): string | null {
  const t = furnitureInputErrors[language];
  const normalizedValue = value.trim();
  if (normalizedValue.length === 0) {
    return hasStoredQuantity ? t.emptyRecorded : null;
  }
  const digitsOnly = [...normalizedValue].every((character) => character >= "0" && character <= "9");
  if (!digitsOnly) {
    return t.notNonNegativeInteger;
  }
  const quantity = Number(normalizedValue);
  if (!Number.isSafeInteger(quantity) || quantity > MAX_FURNITURE_INVENTORY_QUANTITY) {
    return t.exceedsMax;
  }
  return null;
}

export function getFurnitureQuantityAriaDescription({
  draftValue,
  errorMessage,
  language = DEFAULT_SITE_LANGUAGE,
}: {
  draftValue: string;
  errorMessage: string | null;
  language?: SiteLanguage;
}): string {
  const t = furnitureMessages[language];
  if (errorMessage) {
    return errorMessage;
  }
  const normalizedValue = draftValue.trim();
  if (normalizedValue === "") {
    return t.unregistered;
  }
  if (normalizedValue === "0") {
    return t.confirmedNotOwned;
  }
  return t.confirmedOwned;
}

export function isImageAlreadyBroken(image: Pick<HTMLImageElement, "complete" | "naturalWidth"> | null): boolean {
  return image?.complete === true && image.naturalWidth === 0;
}

export function getEmptyFurnitureInventoryInputBehavior({
  storedQuantity,
  saveInFlight,
}: {
  storedQuantity: number | undefined;
  saveInFlight: boolean;
}): "reset-unregistered" | "wait-for-save" | "keep-invalid" {
  if (storedQuantity !== undefined) return "keep-invalid";
  if (saveInFlight) return "wait-for-save";
  return "reset-unregistered";
}

export function readStoredFurnitureCatalogState(
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined" ? window.localStorage : null,
): StoredFurnitureCatalogState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(FURNITURE_CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const mode: FurnitureCatalogMode = record.mode === "all" ? "all" : "themes";
    const categories = Array.isArray(record.categories)
      ? Array.from(
          new Set(
            record.categories.filter(
              (item): item is FurnitureCategory =>
                typeof item === "string" && VALID_CATEGORIES.has(item as FurnitureCategory),
            ),
          ),
        )
      : [];
    const rarities = Array.isArray(record.rarities)
      ? Array.from(
          new Set(
            record.rarities.filter(
              (item): item is FurnitureRarity =>
                typeof item === "number" && VALID_RARITIES.has(item as FurnitureRarity),
            ),
          ),
        )
      : [];
    const onlyWithInteractionStudents = record.onlyWithInteractionStudents === true;
    return { mode, categories, rarities, onlyWithInteractionStudents };
  } catch {
    return null;
  }
}

export function writeStoredFurnitureCatalogState(
  state: StoredFurnitureCatalogState,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined" ? window.localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(FURNITURE_CATALOG_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}
