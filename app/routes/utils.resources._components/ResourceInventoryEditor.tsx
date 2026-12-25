import { ArrowPathIcon } from "@heroicons/react/16/solid";
import {
  type Dispatch,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useBlocker, useFetcher, useSearchParams } from "react-router";
import { ExpBalanceSummary } from "~/components/v2/features/resources/ExpBalanceSummary";
import { InventoryTile } from "~/components/v2/features/resources/InventoryTile";
import { InventoryTileDetail } from "~/components/v2/features/resources/InventoryTileDetail";
import {
  NEED_BREAKDOWN_TWO_COLUMN_ROWS,
  NeedBreakdownContent,
} from "~/components/v2/features/resources/NeedBreakdownContent";
import { PageActionBar, useV2Page } from "~/components/v2/layout";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { Popover } from "~/components/v2/primitives/Popover";
import { SaveToast } from "~/components/v2/primitives/SaveToast";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useNumberInputFlowNavigation } from "~/components/v2/primitives/use-number-input-flow-navigation";
import {
  type AggregatedGrowthResourceRequirements,
  GROWTH_RESOURCE_KIND_ORDER,
  getGrowthResourceKindLabel,
} from "~/domain/growth-resource";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { isResourceInventoryFilterActive, type ResourceInventoryFilterState } from "./ResourceInventoryFilterPanel";
import {
  buildInventoryResources,
  buildNeedBreakdownView,
  buildResourceGroups,
  buildSectionLayout,
  buildTileDetail,
  CATEGORY_MODES_STORAGE_KEY,
  countSectionShortages,
  EXP_KIND_ORDERS,
  formatCharacterExpEquivalent,
  getInventoryTileBadge,
  getInventoryUid,
  getResourceGroupEmptyText,
  getResourceInventoryEmptyText,
  type InventoryCatalogResource,
  type InventoryResource,
  type InventoryTileState,
  type NeedBreakdownView,
  normalizeCategoryModes,
  type ResourceGroupView,
  type ResourceMode,
  type ResourceNeedBreakdown,
  resourceRequirementKey,
  type SectionLayoutBlock,
  type SectionLayoutCell,
  SKILL_GAP_KIND_ORDERS,
} from "./resource-inventory-model";

type ResourceInventoryEditorProps = {
  resources: InventoryCatalogResource[];
  requiredResources: AggregatedGrowthResourceRequirements;
  ownedQuantities: Record<string, number>;
  filter: ResourceInventoryFilterState;
  /** Who needs each resource, for the 필요량 내역. */
  breakdown: ResourceNeedBreakdown;
  /** Some managed student has a growth goal, so an empty 필요한 재화 view says the section needs nothing. */
  hasGrowthGoals: boolean;
  error?: string;
  /** Reports whether the save bar shows, so the stacked page can step its mobile action bar aside. */
};

type ResourceInventoryEditorActionData = {
  error?: string;
  saved?: boolean;
  savedAt?: number;
};

type NumberInputFlowNavigation = ReturnType<typeof useNumberInputFlowNavigation>;

const messages = defineMessages({
  ko: {
    modes: { all: "전체", needed: "필요한 재화", shortage: "부족한 재화" },
    equipmentExpNote: "장비는 티어마다 최대 레벨까지 올린다고 보고 계산해요.",
    weaponExpNote: "무기 종류에 맞는 재료와 공이는 1.5배 경험치로, 나머지 재료는 기본 경험치로 계산해요.",
    keyboardHint: (key: string) => `${key}+↓ 필요량 내역 보기`,
    requirementGap: "일부 학생의 필요량을 계산하지 못해, 필요 수량이 실제보다 적을 수 있어요.",
    expBreakdown: (title: string) => `${title} 필요 경험치 내역`,
    itemBreakdown: (title: string) => `${title} 필요량 내역`,
    unsavedSummary: "변경 사항이 있습니다",
    unsavedNote: (count: string, _total: number) => `변경된 재화 ${count}개를 저장합니다.`,
    reset: "되돌리기",
    saving: "저장 중...",
    saveAgain: "다시 저장",
    save: "저장",
    leaveConfirm: "저장하지 않은 변경 사항이 있어요. 페이지를 벗어나시겠어요?",
    credit: "크레딧",
    creditNeeded: "필요 크레딧",
    shortageCount: (count: number) => `${count}종 부족`,
    sectionGap: "필요량이 빠졌을 수 있어요",
    relationshipCalculator: "인연 랭크 계산기",
    viewLabel: (title: string) => `${title} 보기`,
    fromLevelOne: (equivalent: string) => `레벨 1 → 90 기준 ${equivalent}`,
  },
  en: {
    modes: { all: "All", needed: "Needed", shortage: "Short" },
    equipmentExpNote: "Assumes each piece of equipment is raised to the max level at every tier.",
    weaponExpNote: "Materials that match the weapon type and Firing Pins give 1.5× EXP; other materials give base EXP.",
    keyboardHint: (key: string) => `${key}+↓ Show who needs this`,
    requirementGap:
      "Some students' amounts couldn't be calculated, so the amounts needed may be lower than the actual amounts.",
    expBreakdown: (title: string) => `${title}: EXP needed by student`,
    itemBreakdown: (title: string) => `${title}: amount needed by student`,
    unsavedSummary: "You have unsaved changes",
    unsavedNote: (count: string, total: number) => `${count} changed ${total === 1 ? "item" : "items"} will be saved.`,
    reset: "Discard",
    saving: "Saving...",
    saveAgain: "Try again",
    save: "Save",
    leaveConfirm: "You have unsaved changes. Leave this page?",
    credit: "Credits",
    creditNeeded: "Credits Needed",
    shortageCount: (count: number) => `${count} short`,
    sectionGap: "Amounts may be incomplete",
    relationshipCalculator: "Relationship Rank Calculator",
    viewLabel: (title: string) => `${title} view`,
    fromLevelOne: (equivalent: string) => `${equivalent} from Level 1 → 90`,
  },
});

function materialExpNote(kindOrder: number, language: SiteLanguage): string | undefined {
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.equipmentExp) return messages[language].equipmentExpNote;
  if (kindOrder === GROWTH_RESOURCE_KIND_ORDER.uniqueWeaponGrowth) return messages[language].weaponExpNote;
  return undefined;
}

const TILE_DETAIL_ID = "resource-inventory-tile-detail";
/** A touch held this long on a tile opens its detail. */
const LONG_PRESS_DELAY = 450;
/** A touch that moves this far is a scroll, not a long press. */
const LONG_PRESS_MOVE_TOLERANCE = 4;
/** A hover-opened 내역 waits this long after the pointer leaves, so the pointer can cross into it. */
const NEED_CLOSE_DELAY = 120;
/** How long the saved toast stays. */
const SAVED_TOAST_DURATION = 2400;
/** The 내역 splits its rows into two columns from this viewport width. */
const NEED_TWO_COLUMN_MIN_VIEWPORT = 660;
const NEED_SCROLL_STEP = 40;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type NeedEntry = { title: string; titleLanguage?: GameTextLanguage; unit: "item" | "exp"; view: NeedBreakdownView };

type TileEntry = { resource: InventoryResource; state: InventoryTileState | null; kindOrder: number };

type DetailState = { uid: string; via: "hover" | "press" | "focus" };

type NeedState = { key: string; mode: "hover" | "tap" | "keyboard"; session: number };

function itemNeedKey(inventoryUid: string): string {
  return `item:${inventoryUid}`;
}

function expNeedKey(kindOrder: number): string {
  return `exp:${kindOrder}`;
}

function getKeyboardHint(language: SiteLanguage): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
  return messages[language].keyboardHint(mac ? "⌥" : "Alt");
}

export default function ResourceInventoryEditor({
  resources,
  requiredResources,
  ownedQuantities,
  filter,
  breakdown,
  hasGrowthGoals,
  error,
}: ResourceInventoryEditorProps) {
  const { stacked } = useV2Page();
  const language = useSiteLanguage();
  const t = messages[language];
  const fetcher = useFetcher<ResourceInventoryEditorActionData>();
  const [searchParams] = useSearchParams();
  const submittedQuantitiesRef = useRef<Record<string, number> | null>(null);
  const [baseQuantities, setBaseQuantities] = useState<Record<string, number>>(ownedQuantities);
  const [draftQuantities, setDraftQuantities] = useState<Record<string, number>>(ownedQuantities);
  const [categoryModes, setCategoryModes] = usePersistedCategoryModes();
  const numberInputFlowNavigation = useNumberInputFlowNavigation();

  const inventoryResources = useMemo(
    () => buildInventoryResources(resources, requiredResources.items),
    [requiredResources.items, resources],
  );
  const changedItems = useMemo(
    () =>
      inventoryResources
        .map((resource) => ({
          itemUid: getInventoryUid(resource),
          quantity: draftQuantities[getInventoryUid(resource)] ?? 0,
          currentQuantity: baseQuantities[getInventoryUid(resource)] ?? 0,
        }))
        .filter((item) => item.quantity !== item.currentQuantity),
    [baseQuantities, draftQuantities, inventoryResources],
  );
  const requiredMaterialExp = useMemo(
    () => ({ equipmentExp: requiredResources.equipmentExp, weaponExp: requiredResources.weaponExp }),
    [requiredResources.equipmentExp, requiredResources.weaponExp],
  );
  const resourceGroups = useMemo(
    () =>
      buildResourceGroups(
        inventoryResources,
        categoryModes,
        filter,
        requiredResources.characterExp,
        draftQuantities,
        requiredMaterialExp,
      ),
    [categoryModes, draftQuantities, filter, inventoryResources, requiredMaterialExp, requiredResources.characterExp],
  );
  const requirementGap = requiredResources.skillUnavailable;
  const { needEntries, tileEntries } = useMemo(
    () => indexGroups(resourceGroups, breakdown, requirementGap, language),
    [resourceGroups, breakdown, requirementGap, language],
  );

  // ---- Saving ----
  const isSubmitting = fetcher.state !== "idle";
  const hasChanges = changedItems.length > 0;
  const [dismissedErrorData, setDismissedErrorData] = useState<unknown>(null);
  const submitError = fetcher.data ? (fetcher.data !== dismissedErrorData ? fetcher.data.error : undefined) : error;
  const saveBarShown = hasChanges || isSubmitting;
  const savedToastShown = useSavedToast(fetcher.data?.savedAt, saveBarShown);
  const trackedSaveResultRef = useRef<unknown>(null);
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data?.saved || fetcher.data === trackedSaveResultRef.current) return;
    trackedSaveResultRef.current = fetcher.data;
    trackGoogleAnalyticsEvent("resource_inventory_saved", { source: "manual" });
  }, [fetcher.data, fetcher.state]);
  useUnsavedChangesGuard({ hasChanges, message: t.leaveConfirm });
  useInventorySaveResult({ savedAt: fetcher.data?.savedAt, submittedQuantitiesRef, setBaseQuantities });

  const saveChanges = () => {
    submittedQuantitiesRef.current = { ...draftQuantities };
    fetcher.submit(
      { items: changedItems.map(({ itemUid, quantity }) => ({ itemUid, quantity })) },
      { method: "post", encType: "application/json" },
    );
  };
  const resetDraft = () => {
    setDraftQuantities(baseQuantities);
    setDismissedErrorData(fetcher.data ?? null);
  };

  // ---- Sections ----
  const hasActiveFilter = isResourceInventoryFilterActive(filter);
  const hasCreditRequirement = requiredResources.credit > 0;
  const favorCategoryVisible = resourceGroups.some((group) => group.kindOrder === GROWTH_RESOURCE_KIND_ORDER.favor);
  const setFavorCategoryElement = useScrollIntoCategoryOnQuery({
    requestedCategory: searchParams.get("category"),
    targetCategory: "favor",
    targetKindOrder: GROWTH_RESOURCE_KIND_ORDER.favor,
    targetVisible: favorCategoryVisible,
    setCategoryModes,
  });
  const changeCategoryMode = useCallback(
    (kindOrder: number, mode: ResourceMode) => setCategoryModes((current) => ({ ...current, [kindOrder]: mode })),
    [setCategoryModes],
  );
  const changeQuantity = useCallback((inventoryUid: string, quantity: number) => {
    setDraftQuantities((current) => ({ ...current, [inventoryUid]: quantity }));
  }, []);

  // ---- Tile detail and 필요량 내역 ----
  const interactions = useInventoryInteractions({ needEntries, tileEntries });
  const { detail, need } = interactions;
  const detailEntry = detail ? tileEntries.get(detail.uid) : undefined;
  const detailAnchor =
    detail && typeof document !== "undefined"
      ? document.querySelector<HTMLElement>(`[data-inventory-tile="${CSS.escape(detail.uid)}"]`)
      : null;
  const needEntry = need ? needEntries.get(need.key) : undefined;
  const twoColumns =
    needEntry !== undefined &&
    needEntry.view.rows.length > NEED_BREAKDOWN_TWO_COLUMN_ROWS &&
    typeof window !== "undefined" &&
    window.innerWidth >= NEED_TWO_COLUMN_MIN_VIEWPORT;

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: delegated handlers for the tiles' own controls */}
      <div
        ref={interactions.rootRef}
        onPointerOver={interactions.onPointerOver}
        onPointerOut={interactions.onPointerOut}
        onFocus={interactions.onFocus}
        onBlur={interactions.onBlur}
        onClick={interactions.onClick}
        onKeyDown={interactions.onKeyDown}
        onContextMenu={interactions.onContextMenu}
        className={cn("flex min-w-0 flex-col gap-4", saveBarShown && stacked && "pb-28")}
      >
        {requirementGap ? (
          <StatusNotice tone="warning" boxed>
            {t.requirementGap}
          </StatusNotice>
        ) : null}
        {hasCreditRequirement ? <CreditRequirementSummary credit={requiredResources.credit} /> : null}

        {resourceGroups.length === 0 && (!hasCreditRequirement || hasActiveFilter) ? (
          <p className="rounded-lg bg-v2-surface px-4 py-10 text-center text-sm text-v2-fg-tertiary">
            {getResourceInventoryEmptyText(filter, { requirementGap }, language)}
          </p>
        ) : (
          resourceGroups.map((group) => (
            <ResourceSection
              key={group.kindOrder}
              sectionRef={group.kindOrder === GROWTH_RESOURCE_KIND_ORDER.favor ? setFavorCategoryElement : undefined}
              group={group}
              baseQuantities={baseQuantities}
              draftQuantities={draftQuantities}
              requirementGap={requirementGap && SKILL_GAP_KIND_ORDERS.has(group.kindOrder)}
              hasGrowthGoals={hasGrowthGoals}
              needEntries={needEntries}
              openNeedKey={need?.key ?? null}
              highlightedUid={detail?.uid ?? null}
              numberInputFlowNavigation={numberInputFlowNavigation}
              onModeChange={changeCategoryMode}
              onQuantityChange={changeQuantity}
            />
          ))
        )}
      </div>

      {detail && detailEntry && detailAnchor ? (
        <InventoryTileDetail
          id={TILE_DETAIL_ID}
          anchor={detailAnchor}
          detail={{
            name: detailEntry.resource.name,
            nameLanguage: detailEntry.resource.nameLanguage,
            ...buildTileDetail(detailEntry.state, draftQuantities[detail.uid] ?? 0),
          }}
          keyboardHint={
            interactions.keyboardFocusedUid === detail.uid && needEntries.has(itemNeedKey(detail.uid))
              ? getKeyboardHint(language)
              : null
          }
        />
      ) : null}

      <Popover
        key={need ? `${need.key}:${need.session}` : "closed"}
        open={need !== null && needEntry !== undefined}
        label={needEntry ? (needEntry.unit === "exp" ? t.expBreakdown : t.itemBreakdown)(needEntry.title) : ""}
        onClose={interactions.closeNeed}
        returnFocusRef={interactions.needReturnRef}
        anchorRef={interactions.needAnchorRef}
        autoFocus={need?.mode === "keyboard"}
        focusPanelIfNoFocusable
        onPanelPointerEnter={interactions.onNeedPanelPointerEnter}
        onPanelPointerLeave={interactions.onNeedPanelPointerLeave}
        className={cn(
          "max-w-[calc(100vw-1rem)] px-3 pt-3 pb-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus",
          twoColumns ? "w-155" : "w-80",
        )}
      >
        {needEntry ? (
          <NeedBreakdownContent
            title={needEntry.title}
            titleLanguage={needEntry.titleLanguage}
            total={needEntry.view.total}
            unit={needEntry.unit}
            rows={needEntry.view.rows}
            commonSourceLabel={needEntry.view.commonSourceLabel}
            hasGap={needEntry.view.hasGap}
            twoColumns={twoColumns}
          />
        ) : null}
      </Popover>

      {saveBarShown ? (
        <PageActionBar
          placement={stacked ? "fixed" : "sticky"}
          expandActions={stacked}
          // With the Aside open below lg the bottom tabs still show: the sticky bar rests above them (and the tab tip).
          className={
            stacked
              ? undefined
              : "max-lg:bottom-[calc(var(--mobile-nav-height)+var(--mobile-nav-tip-space,0px)+0.75rem)]"
          }
          summary={t.unsavedSummary}
          note={
            <>
              {t.unsavedNote(changedItems.length.toLocaleString(NUMBER_LOCALES[language]), changedItems.length)}
              {submitError ? (
                <span role="alert" className="mt-0.5 block font-medium text-v2-danger">
                  {submitError}
                </span>
              ) : null}
            </>
          }
        >
          <Button onClick={resetDraft} disabled={isSubmitting}>
            {t.reset}
          </Button>
          <Button variant="primary" onClick={saveChanges} disabled={isSubmitting || !hasChanges}>
            {isSubmitting ? (
              <ArrowPathIcon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : null}
            {isSubmitting ? t.saving : submitError ? t.saveAgain : t.save}
          </Button>
        </PageActionBar>
      ) : null}
      <SaveToast saving={false} saved={savedToastShown && !saveBarShown} failed={false} />
    </>
  );
}

/* ---------- sections ---------- */

function CreditRequirementSummary({ credit }: { credit: number }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <section className="rounded-lg bg-v2-surface px-4 py-3.5">
      <h2 className="mb-2 text-[0.9375rem] font-bold">{t.credit}</h2>
      <p className="text-xs text-v2-fg-tertiary">{t.creditNeeded}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{credit.toLocaleString(NUMBER_LOCALES[language])}</p>
    </section>
  );
}

type ResourceSectionProps = {
  sectionRef?: (element: HTMLElement | null) => void;
  group: ResourceGroupView;
  baseQuantities: Record<string, number>;
  draftQuantities: Record<string, number>;
  requirementGap: boolean;
  hasGrowthGoals: boolean;
  needEntries: Map<string, NeedEntry>;
  openNeedKey: string | null;
  highlightedUid: string | null;
  numberInputFlowNavigation: NumberInputFlowNavigation;
  onModeChange: (kindOrder: number, mode: ResourceMode) => void;
  onQuantityChange: (inventoryUid: string, quantity: number) => void;
};

function ResourceSection({
  sectionRef,
  group,
  baseQuantities,
  draftQuantities,
  requirementGap,
  hasGrowthGoals,
  needEntries,
  openNeedKey,
  highlightedUid,
  numberInputFlowNavigation,
  onModeChange,
  onQuantityChange,
}: ResourceSectionProps) {
  const { kindOrder, policy, mode, shortageOverride, states } = group;
  const language = useSiteLanguage();
  const t = messages[language];
  const title = getGrowthResourceKindLabel(kindOrder, language);
  const isExp = EXP_KIND_ORDERS.has(kindOrder);
  const shortageCount = countSectionShortages(kindOrder, states);
  const layout = buildSectionLayout(group, language);
  // No drawn tile has a requirement or a pool to show: the tiles leave out their empty result, bar, and 필요 rows.
  const compact =
    isExp ||
    group.resources.every((resource) => {
      const state = states.tiles.get(getInventoryUid(resource));
      return (
        !state || !((state.required ?? 0) > 0 || state.allocation === "choiceBox" || state.allocation === "universal")
      );
    });
  const expNeedOpen = openNeedKey === expNeedKey(kindOrder);

  const renderTile = (resource: InventoryResource, inView: boolean) => {
    const uid = getInventoryUid(resource);
    const state = states.tiles.get(uid) ?? null;
    const needKey = itemNeedKey(uid);
    const hasNeed = inView && needEntries.has(needKey);
    return (
      <InventoryTile
        key={uid}
        inventoryUid={uid}
        itemUid={resource.uid}
        resourceType={resource.type}
        name={resource.name}
        nameLanguage={resource.nameLanguage}
        rarity={resource.rarity}
        badge={getInventoryTileBadge(resource, language)}
        metrics={inView && state ? { required: state.required, result: state.result, segments: state.segments } : null}
        compact={compact}
        owned={draftQuantities[uid] ?? 0}
        changed={(draftQuantities[uid] ?? 0) !== (baseQuantities[uid] ?? 0)}
        needTrigger={hasNeed ? { key: needKey, open: openNeedKey === needKey } : null}
        highlighted={highlightedUid === uid}
        describedBy={highlightedUid === uid ? TILE_DETAIL_ID : undefined}
        inputProps={numberInputFlowNavigation.getInputProps()}
        onQuantityChange={(quantity) => onQuantityChange(uid, quantity)}
      />
    );
  };

  return (
    <section ref={sectionRef} className="@container scroll-mt-20 rounded-lg bg-v2-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3.5 pb-2.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="text-[1.0625rem] font-bold">{title}</h2>
          {shortageCount > 0 ? (
            <span className="text-[0.8125rem] font-semibold whitespace-nowrap text-v2-danger tabular-nums">
              {t.shortageCount(shortageCount)}
            </span>
          ) : null}
          {requirementGap ? (
            <span className="text-xs font-medium whitespace-nowrap text-v2-warning">{t.sectionGap}</span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {kindOrder === GROWTH_RESOURCE_KIND_ORDER.favor ? (
            <Link to="/utils/relationship" className={v2ButtonClassName({ size: "sm" })}>
              {t.relationshipCalculator}
            </Link>
          ) : null}
          {policy.modes.length > 1 ? (
            <SegmentedControl
              label={t.viewLabel(title)}
              value={mode}
              onChange={(nextMode) => onModeChange(kindOrder, nextMode)}
              options={policy.modes.map((option) => ({
                value: option,
                label: t.modes[option],
                disabled: shortageOverride,
              }))}
            />
          ) : null}
        </div>
      </header>
      {states.exp ? (
        <ExpBalanceSummary
          requiredExp={states.exp.requiredExp}
          ownedExp={states.exp.ownedExp}
          balance={states.exp.balance}
          equivalentOf={
            kindOrder === GROWTH_RESOURCE_KIND_ORDER.characterExp
              ? (exp) => t.fromLevelOne(formatCharacterExpEquivalent(exp, language))
              : undefined
          }
          note={materialExpNote(kindOrder, language)}
          needTrigger={
            needEntries.has(expNeedKey(kindOrder)) ? { key: expNeedKey(kindOrder), open: expNeedOpen } : null
          }
        />
      ) : null}
      <div className="flex flex-col gap-4.5 px-4 pt-1 pb-4">
        {layout.length === 0 ? (
          <p className="pt-1 pb-2 text-[0.8125rem] text-v2-fg-tertiary">
            {getResourceGroupEmptyText(mode, { hasGrowthGoals, requirementGap }, language)}
          </p>
        ) : (
          layout.map((block, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks keep their order within a section
            <SectionBlock key={index} block={block} renderTile={renderTile} />
          ))
        )}
      </div>
    </section>
  );
}

const GRADE_GROUP_CLASS_NAME =
  "grid grid-cols-[repeat(3,4.5rem)] gap-1 @min-[20.25rem]:grid-cols-[repeat(4,minmax(0,4.5rem))]";

function SectionBlock({
  block,
  renderTile,
}: {
  block: SectionLayoutBlock;
  renderTile: (resource: InventoryResource, inView: boolean) => ReactNode;
}) {
  const renderCell = (cell: SectionLayoutCell, index: number) =>
    cell ? renderTile(cell.resource, cell.inView) : <div key={`empty-${index}`} className="w-18" aria-hidden="true" />;
  if (block.kind === "tiles") {
    return (
      <div className="flex flex-wrap gap-x-1 gap-y-2.5">
        {block.resources.map((resource) => renderTile(resource, true))}
      </div>
    );
  }
  const label = block.label ? <p className="mb-1.5 text-xs font-medium text-v2-fg-tertiary">{block.label}</p> : null;
  // Four 72px tiles need a 300px body. From a 324px section (360px screens) a tile may give up 1–2px; below that a
  // group or tier row wraps to three a row, since a narrower tile would clip its counts.
  if (block.kind === "tierRow") {
    return (
      <div>
        {label}
        <div className="grid grid-cols-[repeat(3,4.5rem)] gap-x-1 gap-y-2.5 @min-[20.25rem]:grid-cols-[repeat(4,minmax(0,4.5rem))] @min-[26.25rem]:grid-cols-[repeat(5,4.5rem)] @min-[49.25rem]:grid-cols-[repeat(10,4.5rem)]">
          {block.cells.map(renderCell)}
        </div>
      </div>
    );
  }
  return (
    <div>
      {label}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(0,18.75rem))] gap-x-7 gap-y-3.5">
        {block.groups.map((cells, groupIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: groups keep the catalog order
          <div key={groupIndex} className={GRADE_GROUP_CLASS_NAME}>
            {cells.map(renderCell)}
          </div>
        ))}
      </div>
    </div>
  );
}

function indexGroups(
  groups: ResourceGroupView[],
  breakdown: ResourceNeedBreakdown,
  requirementGap: boolean,
  language: SiteLanguage,
): { needEntries: Map<string, NeedEntry>; tileEntries: Map<string, TileEntry> } {
  const needEntries = new Map<string, NeedEntry>();
  const tileEntries = new Map<string, TileEntry>();
  const gapStudents = requirementGap ? new Set(breakdown.skillUnavailableStudentUids) : null;
  for (const group of groups) {
    const inView = new Set(group.resources.map(getInventoryUid));
    const gap = SKILL_GAP_KIND_ORDERS.has(group.kindOrder) ? gapStudents : null;
    for (const resource of group.allocationResources) {
      const uid = getInventoryUid(resource);
      const state = group.states.tiles.get(uid) ?? null;
      tileEntries.set(uid, { resource, state: inView.has(uid) ? state : null, kindOrder: group.kindOrder });
      // A 내역 explains the students' own need: never a pool (choice box, universal blueprint) or an EXP material.
      if (
        !state ||
        !(state.allocation === "plain" || state.allocation === "skillChoiceBox" || state.allocation === "equipment")
      ) {
        continue;
      }
      const view = buildNeedBreakdownView(
        breakdown.items[resourceRequirementKey(resource)],
        state.required,
        gap,
        language,
      );
      if (view) {
        needEntries.set(itemNeedKey(uid), {
          title: resource.name,
          titleLanguage: resource.nameLanguage,
          unit: "item",
          view,
        });
      }
    }
    const exp = group.states.exp;
    if (exp) {
      const view = buildNeedBreakdownView(breakdown.exp[group.kindOrder], exp.requiredExp, null, language);
      if (view) {
        needEntries.set(expNeedKey(group.kindOrder), {
          title: getGrowthResourceKindLabel(group.kindOrder, language),
          unit: "exp",
          view,
        });
      }
    }
  }
  return { needEntries, tileEntries };
}

/* ---------- tile detail and 필요량 내역 interactions ---------- */

// One set of delegated handlers on the editor serves every tile. The tile detail opens on mouse hover, a long press,
// and focus in the 보유 input; the 필요량 내역 opens on hovering or tapping a 필요 line or the 필요 경험치, on Alt+↓ in
// the 보유 input, and on Enter, Space, or Alt+↓ on the 필요 경험치. A keyboard-opened 내역 takes focus, scrolls with the
// arrow, page, Home, End, and Space keys, and closes on Escape, Tab, or Alt+↑ back to where it opened.
function useInventoryInteractions({
  needEntries,
  tileEntries,
}: {
  needEntries: Map<string, NeedEntry>;
  tileEntries: Map<string, TileEntry>;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [need, setNeed] = useState<NeedState | null>(null);
  const [keyboardFocusedUid, setKeyboardFocusedUid] = useState<string | null>(null);
  const needAnchorRef = useRef<HTMLElement | null>(null);
  const needReturnRef = useRef<HTMLElement | null>(null);
  const needCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const needPanelHoveredRef = useRef(false);
  const lastPointerRef = useRef<"mouse" | "touch" | "pen" | "keyboard">("mouse");
  const sessionRef = useRef(0);
  const needRef = useRef(need);
  needRef.current = need;
  const detailRef = useRef(detail);
  detailRef.current = detail;

  const clearNeedCloseTimer = useCallback(() => {
    if (needCloseTimerRef.current) clearTimeout(needCloseTimerRef.current);
    needCloseTimerRef.current = null;
  }, []);

  const closeNeed = useCallback(() => {
    clearNeedCloseTimer();
    needPanelHoveredRef.current = false;
    setNeed(null);
  }, [clearNeedCloseTimer]);

  const openNeed = useCallback(
    (key: string, anchor: HTMLElement, mode: NeedState["mode"], returnTo: HTMLElement | null) => {
      if (!needEntries.has(key)) return;
      clearNeedCloseTimer();
      needAnchorRef.current = anchor;
      needReturnRef.current = returnTo;
      setDetail(null);
      const current = needRef.current;
      if (current && current.key === key && current.mode === mode) return;
      sessionRef.current += 1;
      setNeed({ key, mode, session: sessionRef.current });
    },
    [clearNeedCloseTimer, needEntries],
  );

  const scheduleNeedClose = useCallback(() => {
    clearNeedCloseTimer();
    needCloseTimerRef.current = setTimeout(() => {
      needPanelHoveredRef.current = false;
      setNeed((current) => (current?.mode === "hover" ? null : current));
    }, NEED_CLOSE_DELAY);
  }, [clearNeedCloseTimer]);

  useEffect(() => clearNeedCloseTimer, [clearNeedCloseTimer]);

  // The anchors are live DOM nodes; a rerender that removes them (a view change while typing) closes what they hold.
  useIsomorphicLayoutEffect(() => {
    if (need && (!needAnchorRef.current?.isConnected || !needEntries.has(need.key))) {
      setNeed(null);
    }
    if (detail && !tileEntries.has(detail.uid)) {
      setDetail(null);
    }
  });

  // Pointer kind, long press, and outside presses, for the whole document.
  useEffect(() => {
    let pressTimer: ReturnType<typeof setTimeout> | null = null;
    let pressStart: { x: number; y: number } | null = null;
    const cancelPress = () => {
      if (pressTimer) clearTimeout(pressTimer);
      pressTimer = null;
      pressStart = null;
    };
    const handlePointerDown = (event: globalThis.PointerEvent) => {
      lastPointerRef.current =
        event.pointerType === "touch" || event.pointerType === "pen" ? event.pointerType : "mouse";
      const target = event.target instanceof Element ? event.target : null;
      const tile = target?.closest<HTMLElement>("[data-inventory-tile]") ?? null;
      const current = detailRef.current;
      if (current && tile?.dataset.inventoryTile !== current.uid) {
        setDetail(null);
      }
      if (event.pointerType === "touch" && tile && !target?.closest("input, [data-need-trigger]")) {
        cancelPress();
        pressStart = { x: event.clientX, y: event.clientY };
        const uid = tile.dataset.inventoryTile;
        pressTimer = setTimeout(() => {
          if (uid) setDetail({ uid, via: "press" });
        }, LONG_PRESS_DELAY);
      }
    };
    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (
        pressStart &&
        Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) >= LONG_PRESS_MOVE_TOLERANCE
      ) {
        cancelPress();
      }
    };
    const handleKeyDown = () => {
      lastPointerRef.current = "keyboard";
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("pointermove", handlePointerMove, true);
    document.addEventListener("pointerup", cancelPress, true);
    document.addEventListener("pointercancel", cancelPress, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      cancelPress();
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("pointermove", handlePointerMove, true);
      document.removeEventListener("pointerup", cancelPress, true);
      document.removeEventListener("pointercancel", cancelPress, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  // A scroll closes a hover or press detail, and a hover 내역 the pointer has left. Focus-opened ones follow along.
  useEffect(() => {
    const handleScroll = () => {
      if (detailRef.current && detailRef.current.via !== "focus") {
        setDetail(null);
      }
      const current = needRef.current;
      if (current?.mode === "hover" && !needPanelHoveredRef.current && !needAnchorRef.current?.matches(":hover")) {
        closeNeed();
      }
    };
    window.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, [closeNeed]);

  // Keys of a keyboard-opened 내역. Escape is the popover's own: it closes and returns focus.
  const needMode = need?.mode;
  useEffect(() => {
    if (needMode !== "keyboard") return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Tab" || (event.altKey && event.key === "ArrowUp")) {
        event.preventDefault();
        event.stopPropagation();
        const back = needReturnRef.current;
        closeNeed();
        back?.focus({ preventScroll: true });
        return;
      }
      const panel = document.activeElement;
      if (!(panel instanceof HTMLElement) || panel.getAttribute("role") !== "dialog") return;
      const page = Math.max(NEED_SCROLL_STEP, panel.clientHeight - NEED_SCROLL_STEP);
      const max = panel.scrollHeight - panel.clientHeight;
      const targets: Record<string, number> = {
        ArrowDown: panel.scrollTop + NEED_SCROLL_STEP,
        ArrowUp: panel.scrollTop - NEED_SCROLL_STEP,
        PageDown: panel.scrollTop + page,
        PageUp: panel.scrollTop - page,
        End: max,
        Home: 0,
        " ": panel.scrollTop + (event.shiftKey ? -page : page),
      };
      const to = targets[event.key];
      if (to === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      panel.scrollTop = Math.min(max, Math.max(0, to));
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [needMode, closeNeed]);

  const findNeedTrigger = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>("[data-need-trigger], [data-need-exp]") : null;
  const needKeyOf = (trigger: HTMLElement): string => trigger.dataset.needTrigger ?? trigger.dataset.needExp ?? "";
  const tileOf = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>("[data-inventory-tile]") : null;

  const onPointerOver = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const trigger = findNeedTrigger(event.target);
    if (trigger) {
      const current = needRef.current;
      if (current && needAnchorRef.current === trigger) {
        clearNeedCloseTimer();
      } else if (current?.mode !== "keyboard" && current?.mode !== "tap") {
        // A keyboard- or tap-opened 내역 keeps its place; hovering another 필요 line does not replace it.
        openNeed(needKeyOf(trigger), trigger, "hover", null);
      }
      return;
    }
    const uid = tileOf(event.target)?.dataset.inventoryTile;
    if (!uid || needRef.current) return;
    const current = detailRef.current;
    if (current?.uid === uid) return;
    if (current?.via === "focus" && rootRef.current?.contains(document.activeElement)) return;
    setDetail({ uid, via: "hover" });
  };

  const onPointerOut = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    const trigger = findNeedTrigger(event.target);
    if (trigger && needRef.current?.mode === "hover" && !(related && trigger.contains(related))) {
      scheduleNeedClose();
    }
    const current = detailRef.current;
    if (current?.via !== "hover") return;
    const tile = tileOf(event.target);
    if (!tile || tile.dataset.inventoryTile !== current.uid || (related && tile.contains(related))) return;
    setDetail(null);
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const uid = tileOf(event.target)?.dataset.inventoryTile;
    if (!uid) return;
    setKeyboardFocusedUid(lastPointerRef.current === "keyboard" ? uid : null);
    if (lastPointerRef.current !== "touch" && !needRef.current) {
      setDetail({ uid, via: "focus" });
    }
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const tile = tileOf(event.target);
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (!tile || (related && tile.contains(related))) return;
    setKeyboardFocusedUid(null);
    setDetail((current) => (current?.via === "focus" && current.uid === tile.dataset.inventoryTile ? null : current));
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const trigger = findNeedTrigger(event.target);
    if (!trigger) return;
    const key = needKeyOf(trigger);
    // Enter and Space press the 필요 경험치 without a pointer.
    if (event.detail === 0 && trigger.dataset.needExp) {
      openNeed(key, trigger, "keyboard", trigger);
      return;
    }
    const current = needRef.current;
    if (current?.key === key && current.mode === "tap") {
      closeNeed();
      return;
    }
    openNeed(key, trigger, "tap", null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.altKey && event.key === "ArrowDown")) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;
    const trigger = target.dataset.needExp
      ? target
      : target instanceof HTMLInputElement
        ? (tileOf(target)?.querySelector<HTMLElement>("[data-need-trigger]") ?? null)
        : null;
    if (!trigger) return;
    event.preventDefault();
    openNeed(needKeyOf(trigger), trigger, "keyboard", target);
  };

  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    // A long press opens the tile detail instead of the browser menu.
    if (lastPointerRef.current === "touch" && tileOf(event.target)) {
      event.preventDefault();
    }
  };

  return {
    rootRef,
    detail,
    need,
    keyboardFocusedUid,
    needAnchorRef,
    needReturnRef: needReturnRef as RefObject<HTMLElement | null>,
    closeNeed,
    onPointerOver,
    onPointerOut,
    onFocus,
    onBlur,
    onClick,
    onKeyDown,
    onContextMenu,
    onNeedPanelPointerEnter: () => {
      needPanelHoveredRef.current = true;
      clearNeedCloseTimer();
    },
    onNeedPanelPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
      needPanelHoveredRef.current = false;
      const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
      if (needRef.current?.mode === "hover" && !(related && needAnchorRef.current?.contains(related))) {
        scheduleNeedClose();
      }
    },
  };
}

/* ---------- saving, storage, and navigation ---------- */

/**
 * Shows the 저장됨 toast once per save. Its time starts when the save bar is gone, so a slow revalidation that keeps
 * the bar up does not use it up out of sight.
 */
function useSavedToast(savedAt: number | undefined, blocked: boolean): boolean {
  const [shownFor, setShownFor] = useState<number | null>(null);
  const startedForRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!savedAt || blocked || startedForRef.current === savedAt) return;
    startedForRef.current = savedAt;
    setShownFor(savedAt);
  }, [savedAt, blocked]);
  // The timer follows the save it shows, so the bar coming back mid-toast neither restarts nor strands it.
  useEffect(() => {
    if (shownFor === null) return;
    const timer = setTimeout(() => setShownFor(null), SAVED_TOAST_DURATION);
    return () => clearTimeout(timer);
  }, [shownFor]);
  return shownFor !== null;
}

function usePersistedCategoryModes(): [
  Record<number, ResourceMode>,
  Dispatch<SetStateAction<Record<number, ResourceMode>>>,
] {
  const [categoryModes, setCategoryModes] = useState<Record<number, ResourceMode>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedModes = readStoredCategoryModes();
    // Modes chosen before hydration (such as a category query) take precedence over stored ones.
    setCategoryModes((current) => ({ ...storedModes, ...current }));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CATEGORY_MODES_STORAGE_KEY, JSON.stringify(categoryModes));
    } catch {
      // Ignore localStorage errors.
    }
  }, [categoryModes, hydrated]);

  return [categoryModes, setCategoryModes];
}

function readStoredCategoryModes(): Record<number, ResourceMode> {
  try {
    const saved = localStorage.getItem(CATEGORY_MODES_STORAGE_KEY);
    return saved ? normalizeCategoryModes(JSON.parse(saved)) : {};
  } catch {
    return {};
  }
}

function useUnsavedChangesGuard({ hasChanges, message }: { hasChanges: boolean; message: string }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    return hasChanges && currentLocation.pathname !== nextLocation.pathname;
  });

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }
    if (window.confirm(message)) {
      blocker.proceed();
      return;
    }
    blocker.reset();
  }, [blocker, message]);

  useEffect(() => {
    if (!hasChanges) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasChanges]);
}

function useInventorySaveResult({
  savedAt,
  submittedQuantitiesRef,
  setBaseQuantities,
}: {
  savedAt?: number;
  submittedQuantitiesRef: RefObject<Record<string, number> | null>;
  setBaseQuantities: (quantities: Record<string, number>) => void;
}) {
  useEffect(() => {
    if (!savedAt) {
      return;
    }
    const savedQuantities = submittedQuantitiesRef.current;
    if (savedQuantities) {
      setBaseQuantities(savedQuantities);
      submittedQuantitiesRef.current = null;
    }
  }, [savedAt, setBaseQuantities, submittedQuantitiesRef]);
}

// `?category=favor` (from the relationship calculator) opens the gift section in 전체 and scrolls to it once. The
// section's scroll margin keeps it clear of the fixed header.
function useScrollIntoCategoryOnQuery({
  requestedCategory,
  targetCategory,
  targetKindOrder,
  targetVisible,
  setCategoryModes,
}: {
  requestedCategory: string | null;
  targetCategory: string;
  targetKindOrder: number;
  targetVisible: boolean;
  setCategoryModes: Dispatch<SetStateAction<Record<number, ResourceMode>>>;
}) {
  const focusedCategoryRef = useRef<string | null>(null);
  const targetElementRef = useRef<HTMLElement | null>(null);
  const shouldFocusCategory = requestedCategory === targetCategory;

  useEffect(() => {
    if (!shouldFocusCategory) {
      return;
    }
    setCategoryModes((current) => {
      if (current[targetKindOrder] === "all") {
        return current;
      }
      return { ...current, [targetKindOrder]: "all" };
    });
  }, [setCategoryModes, shouldFocusCategory, targetKindOrder]);

  useEffect(() => {
    if (!shouldFocusCategory) {
      focusedCategoryRef.current = null;
      return;
    }
    if (!targetVisible || focusedCategoryRef.current === requestedCategory) {
      return;
    }
    const element = targetElementRef.current;
    if (!element) {
      return;
    }
    const frameId = window.requestAnimationFrame(() => {
      focusedCategoryRef.current = requestedCategory;
      element.scrollIntoView({ block: "start", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [requestedCategory, shouldFocusCategory, targetVisible]);

  return useCallback((element: HTMLElement | null) => {
    targetElementRef.current = element;
  }, []);
}
