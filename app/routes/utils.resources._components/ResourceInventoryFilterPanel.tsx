import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";

const messages = defineMessages({
  ko: {
    findByName: "이름으로 찾기",
    namePlaceholder: "재화 이름",
    rarity: "등급",
    ownership: "보유 상태",
    shortageOnly: "부족 재화만",
  },
  en: {
    findByName: "Find by Name",
    namePlaceholder: "Item name",
    rarity: "Rarity",
    ownership: "Stock",
    shortageOnly: "Short Items Only",
  },
});

// The swatch is the item's rarity background, the same color its tiles show.
export const RESOURCE_INVENTORY_RARITY_OPTIONS = [
  { value: 1, label: "N", swatchClassName: "bg-v2-item-rarity-1" },
  { value: 2, label: "R", swatchClassName: "bg-v2-item-rarity-2" },
  { value: 3, label: "SR", swatchClassName: "bg-v2-item-rarity-3" },
  { value: 4, label: "SSR", swatchClassName: "bg-v2-item-rarity-4" },
] as const;

export type ResourceInventoryFilterState = {
  search: string;
  rarities: number[];
  shortageOnly?: boolean;
};

export function createResourceInventoryFilterState(): ResourceInventoryFilterState {
  return {
    search: "",
    rarities: [],
    shortageOnly: false,
  };
}

/** The filter fields remembered across visits; the search text is intentionally left out. */
export type StoredResourceInventoryFilter = Pick<ResourceInventoryFilterState, "rarities" | "shortageOnly">;
export function normalizeStoredResourceInventoryFilter(value: unknown): Partial<StoredResourceInventoryFilter> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const filter = value as Partial<Record<keyof StoredResourceInventoryFilter, unknown>>;
  const knownRarities = new Set<number>(RESOURCE_INVENTORY_RARITY_OPTIONS.map((option) => option.value));
  const normalized: Partial<StoredResourceInventoryFilter> = {};
  if (Array.isArray(filter.rarities)) {
    normalized.rarities = [
      ...new Set(filter.rarities.filter((rarity): rarity is number => knownRarities.has(rarity as number))),
    ];
  }
  if (typeof filter.shortageOnly === "boolean") {
    normalized.shortageOnly = filter.shortageOnly;
  }
  return normalized;
}

export type ResourceInventoryFilterable = {
  name: string;
  /** Other names search finds the resource by, such as its Korean name on the English site. */
  searchNames?: string[];
  rarity: number;
  shortage?: boolean;
};

/** Whether one of a resource's names holds the search text, which is already trimmed and lower-cased. */
export function matchesResourceName(resource: ResourceInventoryFilterable, search: string): boolean {
  return [resource.name, ...(resource.searchNames ?? [])].some((name) => name.toLowerCase().includes(search));
}

export function matchesResourceInventoryFilter(
  resource: ResourceInventoryFilterable,
  filter: ResourceInventoryFilterState,
): boolean {
  const search = filter.search.trim().toLowerCase();
  if (search && !matchesResourceName(resource, search)) {
    return false;
  }
  if (filter.rarities.length > 0 && !filter.rarities.includes(resource.rarity)) {
    return false;
  }
  if (filter.shortageOnly && resource.shortage !== true) {
    return false;
  }
  return true;
}

export function filterResourceInventoryResources<T extends ResourceInventoryFilterable>(
  resources: T[],
  filter: ResourceInventoryFilterState,
): T[] {
  return resources.filter((resource) => matchesResourceInventoryFilter(resource, filter));
}

export function isResourceInventoryFilterActive(filter: ResourceInventoryFilterState): boolean {
  return filter.search.trim().length > 0 || filter.rarities.length > 0 || filter.shortageOnly === true;
}

type ResourceInventoryFilterPanelProps = {
  value: ResourceInventoryFilterState;
  onChange: (value: ResourceInventoryFilterState) => void;
};

// The body of the "검색 및 필터" panel. The screen places it in its PanelSheet, so it renders in the Aside or the
// stacked sheet.
export default function ResourceInventoryFilterPanel({ value, onChange }: ResourceInventoryFilterPanelProps) {
  const t = messages[useSiteLanguage()];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="text-xs font-semibold text-v2-fg-tertiary">{t.findByName}</p>
        <SearchInput
          aria-label={t.findByName}
          placeholder={t.namePlaceholder}
          value={value.search}
          onChange={(search) => onChange({ ...value, search })}
        />
      </div>
      <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 text-xs font-semibold text-v2-fg-tertiary">{t.rarity}</legend>
        <div className="flex flex-wrap gap-1">
          {RESOURCE_INVENTORY_RARITY_OPTIONS.map(({ value: rarity, label, swatchClassName }) => (
            <ToggleChip
              key={rarity}
              pressed={value.rarities.includes(rarity)}
              onPressedChange={(pressed) => {
                const rarities = pressed
                  ? [...value.rarities, rarity]
                  : value.rarities.filter((currentRarity) => currentRarity !== rarity);
                onChange({ ...value, rarities });
              }}
              className="gap-1.5"
            >
              <span aria-hidden="true" className={`inline-block h-3 w-0.5 rounded-full ${swatchClassName}`} />
              {label}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 text-xs font-semibold text-v2-fg-tertiary">{t.ownership}</legend>
        <div className="flex flex-wrap gap-1">
          <ToggleChip
            pressed={value.shortageOnly === true}
            onPressedChange={(shortageOnly) => onChange({ ...value, shortageOnly })}
          >
            {t.shortageOnly}
          </ToggleChip>
        </div>
      </fieldset>
    </div>
  );
}
