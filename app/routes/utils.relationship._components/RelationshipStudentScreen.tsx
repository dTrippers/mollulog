import { type Dispatch, type SetStateAction, useEffect, useId, useMemo, useState } from "react";
import { RelationshipGiftTile } from "~/components/v2/features/relationship/RelationshipGiftTile";
import { RelationshipNumberInput } from "~/components/v2/features/relationship/RelationshipNumberInput";
import { RelationshipResultBlock } from "~/components/v2/features/relationship/RelationshipResultBlock";
import { RoundStudentImage } from "~/components/v2/features/students/RoundStudentImage";
import { Button } from "~/components/v2/primitives/Button";
import { SaveToast } from "~/components/v2/primitives/SaveToast";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useNumberInputFlowNavigation } from "~/components/v2/primitives/use-number-input-flow-navigation";
import { useV2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  getAvailableOwnedGiftQuantities,
  getOwnedGiftPlanQuantities,
  getRelationshipLevelForExp,
  getRelationshipRequiredGifts,
  getRelationshipShortfallSummary,
  type RelationshipGiftQuantityBreakdown,
} from "~/domain/relationship-gifts";
import { getAccumulatedRelationshipExpForLevel } from "~/domain/relationship-level";
import { staleStudentStateMessage } from "~/domain/student-state-errors";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import type { RelationshipGiftCalculationMode } from "./relationship-types";
import { useRelationshipStudentItems } from "./use-relationship-student-items";

export type RelationshipState = {
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  items: Record<string, number>;
};

export type RelationshipScreenStudent = { uid: string; name: string; nameLanguage?: GameTextLanguage };

export type RelationshipSaveState = "idle" | "pending" | "submitting" | "loading";

const formatNumber = (value: number) => value.toLocaleString("en-US");

const messages = defineMessages({
  ko: {
    holdBoth: "현재 랭크와 목표 랭크를 입력하면 계산할 수 있어요.",
    holdCurrent: "현재 랭크를 입력하면 계산할 수 있어요.",
    holdTarget: "목표 랭크를 입력하면 계산할 수 있어요.",
    holdOther: "계산할 수 없어요.",
    replacePlanConfirm: "현재 학생의 기존 선물 계획을 보유 선물 수량으로 변경할까요?",
    anotherStudent: "다른 학생",
    reload: "새로고침",
    retry: "다시 시도",
    calculationMode: "선물 계산 방식",
    enterQuantities: "선물 수량 입력",
    giveAllOwned: "보유한 모든 선물 주기",
    ownedScope: "보유 선물 범위",
    allOwned: "전체 보유",
    excludeAllocated: "다른 학생 배정분 제외",
    saveAsPlan: "선물 계획으로 저장",
    rankTitle: "인연 랭크",
    enterExp: "EXP 입력",
    currentExp: "현재 경험치",
    currentRank: "현재 랭크",
    targetRank: "목표 랭크",
    currentExpOf: (name: string) => `${name} 현재 경험치`,
    currentRankOf: (name: string) => `${name} 현재 랭크`,
    targetRankOf: (name: string) => `${name} 목표 랭크`,
    giftList: "선물 목록",
    ownedDescription: "현재 보유한 모든 선물을 주었을 때의 결과예요",
    manualDescription: "선물할 개수를 입력하고 예상 도달 랭크를 계산해보세요",
    favoriteOnly: "좋아하는 선물만 보기",
    ownedTotal: (count: string, exp: string, _count: number) => `총 ${count}개로 ${exp} EXP를 얻을 수 있어요.`,
    excludedNote: (count: string, _count: number) => ` 다른 학생 배정분 ${count}개는 제외했어요.`,
    nothingAfterExclusion: "다른 학생 배정분을 제외하면 남은 선물이 없어요.",
    loadingGifts: "선물 목록 불러오는 중",
    giftsFailed: "선물 목록을 불러오지 못했어요.",
    noGiftData: "선물 정보가 없어요.",
    noOwnedGifts: "재화 플래너에 등록된 보유 선물이 없어요.",
    noGiftsToShow: "표시할 선물이 없어요.",
    reset: "초기화",
  },
  en: {
    holdBoth: "Enter the current and target ranks to calculate.",
    holdCurrent: "Enter the current rank to calculate.",
    holdTarget: "Enter the target rank to calculate.",
    holdOther: "Can't calculate.",
    replacePlanConfirm: "Replace this student's gift plan with your owned gift quantities?",
    anotherStudent: "Change student",
    reload: "Reload",
    retry: "Try again",
    calculationMode: "Gift calculation",
    enterQuantities: "Enter quantities",
    giveAllOwned: "Give all owned gifts",
    ownedScope: "Owned gifts to use",
    allOwned: "All owned",
    excludeAllocated: "Exclude others' plans",
    saveAsPlan: "Save as gift plan",
    rankTitle: "Relationship Rank",
    enterExp: "Enter EXP",
    currentExp: "Current EXP",
    currentRank: "Current Rank",
    targetRank: "Target Rank",
    currentExpOf: (name: string) => `Current EXP of ${name}`,
    currentRankOf: (name: string) => `Current rank of ${name}`,
    targetRankOf: (name: string) => `Target rank of ${name}`,
    giftList: "Gifts",
    ownedDescription: "The result of giving every gift you own.",
    manualDescription: "Enter how many to give to see the rank you'd reach.",
    favoriteOnly: "Favorite gifts only",
    ownedTotal: (count: string, exp: string, total: number) =>
      `${count} ${total === 1 ? "gift gives" : "gifts give"} ${exp} EXP.`,
    excludedNote: (count: string, total: number) =>
      ` ${count} planned for other students ${total === 1 ? "is" : "are"} left out.`,
    nothingAfterExclusion: "No gifts are left once those planned for other students are left out.",
    loadingGifts: "Loading gifts",
    giftsFailed: "Couldn't load gifts.",
    noGiftData: "No gift data.",
    noOwnedGifts: "You have no gifts recorded in the Resource Planner.",
    noGiftsToShow: "No gifts to show.",
    reset: "Reset",
  },
});

// A wider column gap keeps a four-digit quantity at the end of a row apart from the next tile's label at 320px.
// Three tiles in a row on the narrowest phones, where four leave no room for the quantity between its step buttons.
const TILE_GRID_CLASS = "grid grid-cols-3 gap-x-2.5 gap-y-4 @min-[18rem]:grid-cols-4 @min-[40rem]:grid-cols-8";

export function RelationshipStudentScreen({
  student,
  isAuthenticated,
  nullableSemantics,
  relationship,
  giftCalculationMode,
  onGiftCalculationModeChange,
  saveState,
  saveError,
  saveSuccess,
  staleWriteBlocked,
  onRetry,
  canReset,
  requiredQuantities,
  quantityBreakdowns,
  ownedQuantities,
  onRelationshipChange,
  onGiftExpChange,
  onDelete,
  onSignIn,
  onChooseAnotherStudent,
}: {
  student: RelationshipScreenStudent;
  isAuthenticated: boolean;
  nullableSemantics: boolean;
  relationship: RelationshipState;
  giftCalculationMode: RelationshipGiftCalculationMode;
  onGiftCalculationModeChange: (mode: RelationshipGiftCalculationMode) => void;
  saveState: RelationshipSaveState;
  saveError: string | null;
  saveSuccess: boolean;
  staleWriteBlocked: boolean;
  onRetry: (() => void) | null;
  canReset: boolean;
  requiredQuantities: Record<string, number>;
  quantityBreakdowns: RelationshipGiftQuantityBreakdown["breakdowns"];
  ownedQuantities: Record<string, number> | null;
  onRelationshipChange: Dispatch<SetStateAction<RelationshipState>>;
  // Reports the EXP of the gifts the result counts, for the usage event.
  onGiftExpChange: (exp: number) => void;
  onDelete: () => void;
  onSignIn: () => void;
  onChooseAnotherStudent: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const favoriteItemsState = useRelationshipStudentItems(student.uid);
  const [excludeOtherStudents, setExcludeOtherStudents] = useState(false);
  const [filterFavorited, setFilterFavorited] = useState(true);
  const [useCurrentExp, setUseCurrentExp] = useState(relationship.currentExp !== null);
  const inputNavigation = useNumberInputFlowNavigation();
  const ownedMode = giftCalculationMode === "owned";
  const currentInputId = useId();
  const targetInputId = useId();

  useEffect(() => setUseCurrentExp(relationship.currentExp !== null), [relationship.currentExp]);

  const currentExp =
    relationship.currentExp ??
    (relationship.currentLevel == null ? null : getAccumulatedRelationshipExpForLevel(relationship.currentLevel));
  const favoriteItems = useMemo(
    () => (favoriteItemsState.status === "ready" ? favoriteItemsState.favoriteItems : []),
    [favoriteItemsState],
  );
  const availableOwnedQuantities = useMemo(
    () =>
      getOwnedGiftPlanQuantities(
        favoriteItems,
        getAvailableOwnedGiftQuantities(ownedQuantities ?? {}, quantityBreakdowns, student.uid, excludeOtherStudents),
      ),
    [favoriteItems, ownedQuantities, quantityBreakdowns, student.uid, excludeOtherStudents],
  );
  const quantities = ownedMode ? availableOwnedQuantities : relationship.items;
  const giftExp = useMemo(
    () => favoriteItems.reduce((total, gift) => total + gift.exp * (quantities[gift.item.uid] ?? 0), 0),
    [favoriteItems, quantities],
  );
  const giftCount = favoriteItems.reduce((total, gift) => total + (quantities[gift.item.uid] ?? 0), 0);
  // What the exclusion takes away: for every gift of the student, the owned quantity minus the quantity left to give.
  // Other students may plan more of a gift than the user owns, so their plans alone say nothing about this.
  const excludedCount = favoriteItems.reduce(
    (total, gift) => total + Math.max((ownedQuantities?.[gift.item.uid] ?? 0) - (availableOwnedQuantities[gift.item.uid] ?? 0), 0),
    0,
  );
  const noAvailableGiftsAfterExclusion = ownedMode && excludeOtherStudents && giftCount === 0 && excludedCount > 0;

  useEffect(() => {
    onGiftExpChange(favoriteItemsState.status === "ready" ? giftExp : 0);
  }, [favoriteItemsState.status, giftExp, onGiftExpChange]);

  const isLoading = favoriteItemsState.status === "loading";
  const hasGiftError = favoriteItemsState.status === "error";
  const result =
    favoriteItemsState.status === "ready"
      ? getRelationshipShortfallSummary({
          currentLevel: relationship.currentLevel,
          currentExp,
          targetLevel: relationship.targetLevel,
          giftExp,
        })
      : null;
  const requiredGifts = useMemo(() => getRelationshipRequiredGifts(result?.remainingExp ?? 0), [result?.remainingExp]);

  const visibleGifts = useMemo(
    () =>
      favoriteItems
        .filter((gift) =>
          ownedMode ? (ownedQuantities?.[gift.item.uid] ?? 0) > 0 : filterFavorited ? gift.favorited : true,
        )
        .sort(
          (a, b) =>
            b.item.rarity - a.item.rarity ||
            b.favoriteLevel - a.favoriteLevel ||
            Number(a.item.uid) - Number(b.item.uid),
        ),
    [favoriteItems, filterFavorited, ownedMode, ownedQuantities],
  );

  const holdMessage =
    relationship.currentLevel == null
      ? relationship.targetLevel == null
        ? t.holdBoth
        : t.holdCurrent
      : relationship.targetLevel == null
        ? t.holdTarget
        : t.holdOther;
  const hasGiftPlan = Object.values(relationship.items).some((quantity) => quantity > 0);

  const chooseGiftMode = (mode: RelationshipGiftCalculationMode) => {
    if (mode === "owned" && !isAuthenticated) {
      onSignIn();
      return;
    }
    onGiftCalculationModeChange(mode);
  };

  const handleSaveOwnedPlan = () => {
    if (giftCount <= 0) return;
    if (hasGiftPlan && !window.confirm(t.replacePlanConfirm)) return;
    onRelationshipChange((previous) => ({ ...previous, items: availableOwnedQuantities }));
    onGiftCalculationModeChange("manual");
  };

  const handleCurrentExpChange = (exp: number | null) => {
    onRelationshipChange((previous) => ({
      ...previous,
      currentExp: exp,
      currentLevel: exp == null ? previous.currentLevel : getRelationshipLevelForExp(exp),
    }));
  };

  const updateQuantity = (itemUid: string, quantity: number) => {
    onRelationshipChange((previous) => ({ ...previous, items: { ...previous.items, [itemUid]: quantity } }));
  };

  const isSaving = saveState !== "idle";
  const visibleSaveError = staleWriteBlocked ? staleStudentStateMessage(language) : saveError;
  const { stacked } = useV2Page();

  return (
    <div className="min-w-0 space-y-v2-block-gap">
      <header className="flex min-w-0 items-center gap-3">
        <RoundStudentImage
          studentUid={student.uid}
          alt={student.name}
          altLang={student.nameLanguage}
          size={10}
          className="size-11"
        />
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-v2-fg" lang={student.nameLanguage}>
          {student.name}
        </h2>
        <Button onClick={onChooseAnotherStudent} className="v2-stacked-only shrink-0">
          {t.anotherStudent}
        </Button>
      </header>

      {visibleSaveError ? (
        <StatusNotice
          tone="danger"
          action={
            staleWriteBlocked ? (
              <Button size="sm" onClick={() => window.location.reload()}>
                {t.reload}
              </Button>
            ) : onRetry ? (
              <Button size="sm" onClick={onRetry}>
                {t.retry}
              </Button>
            ) : undefined
          }
        >
          {visibleSaveError}
        </StatusNotice>
      ) : null}

      <div className="space-y-2">
        <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
          <legend className="sr-only">{t.calculationMode}</legend>
          <ToggleChip pressed={!ownedMode} onPressedChange={() => chooseGiftMode("manual")}>
            {t.enterQuantities}
          </ToggleChip>
          <ToggleChip pressed={ownedMode} onPressedChange={() => chooseGiftMode("owned")}>
            {t.giveAllOwned}
          </ToggleChip>
        </fieldset>
        {ownedMode ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
              <legend className="sr-only">{t.ownedScope}</legend>
              <ToggleChip pressed={!excludeOtherStudents} onPressedChange={() => setExcludeOtherStudents(false)}>
                {t.allOwned}
              </ToggleChip>
              <ToggleChip pressed={excludeOtherStudents} onPressedChange={() => setExcludeOtherStudents(true)}>
                {t.excludeAllocated}
              </ToggleChip>
            </fieldset>
            <Button variant="primary" onClick={handleSaveOwnedPlan} disabled={giftCount <= 0 || staleWriteBlocked}>
              {t.saveAsPlan}
            </Button>
          </div>
        ) : null}
      </div>

      <section aria-label={t.rankTitle} className="rounded-lg bg-v2-surface p-v2-block-p">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-v2-fg">{t.rankTitle}</h2>
          <Switch
            id="relationship-current-exp"
            layout="inline"
            checked={useCurrentExp}
            onCheckedChange={setUseCurrentExp}
            label={t.enterExp}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor={currentInputId} className="text-sm font-semibold text-v2-fg">
              {useCurrentExp ? t.currentExp : t.currentRank}
            </label>
            {useCurrentExp ? (
              <RelationshipNumberInput
                value={nullableSemantics ? currentExp : (currentExp ?? 0)}
                nullable={nullableSemantics}
                minValue={0}
                id={currentInputId}
                aria-label={t.currentExpOf(student.name)}
                onChange={handleCurrentExpChange}
              />
            ) : (
              <RelationshipNumberInput
                value={nullableSemantics ? relationship.currentLevel : (relationship.currentLevel ?? 1)}
                nullable={nullableSemantics}
                minValue={1}
                maxValue={100}
                id={currentInputId}
                aria-label={t.currentRankOf(student.name)}
                onChange={(value) =>
                  onRelationshipChange((previous) => ({ ...previous, currentLevel: value, currentExp: null }))
                }
              />
            )}
          </div>
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor={targetInputId} className="text-sm font-semibold text-v2-fg">
              {t.targetRank}
            </label>
            <RelationshipNumberInput
              value={nullableSemantics ? relationship.targetLevel : (relationship.targetLevel ?? 50)}
              nullable={nullableSemantics}
              minValue={1}
              maxValue={100}
              id={targetInputId}
              aria-label={t.targetRankOf(student.name)}
              onChange={(value) => onRelationshipChange((previous) => ({ ...previous, targetLevel: value }))}
            />
          </div>
        </div>
      </section>

      <RelationshipResultBlock
        state={isLoading ? "loading" : hasGiftError ? "error" : "ready"}
        result={result}
        targetLevel={relationship.targetLevel}
        requiredGifts={requiredGifts}
        holdMessage={holdMessage}
        onRetry={favoriteItemsState.retry}
      />

      <section aria-label={t.giftList} className="@container rounded-lg bg-v2-surface p-v2-block-p">
        <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-start @min-[40rem]:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-v2-fg">{t.giftList}</h2>
            <p className="mt-1 text-sm text-v2-fg-secondary">{ownedMode ? t.ownedDescription : t.manualDescription}</p>
          </div>
          {ownedMode ? null : (
            <Switch
              id="relationship-favorite-only"
              layout="inline"
              checked={filterFavorited}
              onCheckedChange={setFilterFavorited}
              label={t.favoriteOnly}
            />
          )}
        </div>
        {ownedMode ? (
          giftCount > 0 ? (
            <p className="mt-3 text-sm tabular-nums text-v2-fg-secondary">
              {t.ownedTotal(formatNumber(giftCount), formatNumber(giftExp), giftCount)}
              {excludeOtherStudents && excludedCount > 0
                ? t.excludedNote(formatNumber(excludedCount), excludedCount)
                : ""}
            </p>
          ) : noAvailableGiftsAfterExclusion ? (
            <p className="mt-3 text-sm text-v2-fg-secondary">{t.nothingAfterExclusion}</p>
          ) : null
        ) : null}
        <div className="mt-4">
          {isLoading ? (
            <section aria-label={t.loadingGifts} className={TILE_GRID_CLASS}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
                <div key={slot} className="flex min-w-0 flex-col items-center gap-1.5">
                  <Skeleton className="size-15" />
                  <Skeleton className="h-16 w-full max-w-20" />
                </div>
              ))}
            </section>
          ) : hasGiftError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-v2-fg-secondary">{t.giftsFailed}</p>
              <Button onClick={favoriteItemsState.retry}>{t.retry}</Button>
            </div>
          ) : favoriteItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-v2-fg-secondary">{t.noGiftData}</p>
          ) : visibleGifts.length === 0 ? (
            <p className="py-6 text-center text-sm text-v2-fg-secondary">
              {ownedMode ? t.noOwnedGifts : t.noGiftsToShow}
            </p>
          ) : (
            <div className={TILE_GRID_CLASS}>
              {visibleGifts.map((gift) => {
                const breakdown = quantityBreakdowns[gift.item.uid] ?? [];
                const allocatedToOthers = breakdown
                  .filter((entry) => entry.studentUid !== student.uid)
                  .reduce((total, entry) => total + entry.quantity, 0);
                return (
                  <RelationshipGiftTile
                    key={gift.item.uid}
                    gift={gift}
                    quantity={quantities[gift.item.uid] ?? 0}
                    ownedMode={ownedMode}
                    excludeOtherStudents={excludeOtherStudents}
                    requiredQuantity={requiredQuantities[gift.item.uid] ?? 0}
                    ownedQuantity={ownedQuantities?.[gift.item.uid] ?? 0}
                    allocatedQuantity={allocatedToOthers}
                    breakdown={breakdown}
                    showQuantityComparison={ownedQuantities !== null}
                    inputProps={inputNavigation.getInputProps({ disabled: staleWriteBlocked })}
                    disabled={staleWriteBlocked}
                    onQuantityChange={ownedMode ? undefined : (quantity) => updateQuantity(gift.item.uid, quantity)}
                  />
                );
              })}
            </div>
          )}
        </div>
        {canReset ? (
          <div className="mt-4 flex justify-end">
            <Button variant="danger-subtle" onClick={onDelete}>
              {t.reset}
            </Button>
          </div>
        ) : null}
      </section>

      <SaveToast saving={isSaving} saved={saveSuccess && !isSaving} failed={false} aboveActionBar={stacked} />
    </div>
  );
}
