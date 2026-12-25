import { useEffect, useMemo, useRef, useState } from "react";
import { hasStudentGiftPlanChanges, type StudentItemsMap } from "~/domain/relationship-gift-plan";
import { staleStudentStateMessage } from "~/domain/student-state-errors";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { GameTextLanguage } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import type { AllStudentsFavoriteItems } from "~/models/resource";
import { useV2Page } from "../../layout/V2Page";
import { Button } from "../../primitives/Button";
import { SearchInput } from "../../primitives/SearchInput";
import { StatusNotice } from "../../primitives/StatusNotice";
import { splitVisibleStudentName } from "../students/split-student-name";
import { StudentThumb } from "../students/StudentThumb";
import { type GiftPlanBreakdownEntry, GiftPlanBreakdownTrigger } from "./GiftPlanBreakdown";
import { giftReactionImageUrl } from "./RelationshipGiftTile";
import { RelationshipNumberInput } from "./RelationshipNumberInput";
import { matchesStudentName } from "./RelationshipStudentPicker";

const formatNumber = (value: number) => value.toLocaleString("en-US");

const messages = defineMessages({
  ko: {
    required: (count: string) => `필요 ${count}`,
    owned: (count: string) => `보유 ${count}`,
    short: "부족",
    preferenceLevel: (level: number) => `선호 ${level}단계`,
    count: (count: string) => `${count}개`,
    everyStudentLikes: "모든 학생이 선호해요",
    findStudent: "학생 이름으로 찾기",
    add: "추가",
    noResults: "검색 결과가 없어요",
    quantitiesByStudent: "학생별 선물 수량",
    quantityLabel: (student: string, item: string) => `${student} ${item} 수량`,
    noStudents: "입력된 학생이 없어요",
    addByName: "학생 이름을 검색해서 추가해 주세요.",
    reload: "새로고침",
    retry: "다시 시도",
    saved: "저장 완료",
    saving: "저장 중...",
    changed: (count: number) => `${count}명 변경됨`,
    cancel: "취소",
    save: "변경 사항 저장",
    enterQuantities: "선물 개수 입력",
  },
  en: {
    required: (count: string) => `Need ${count}`,
    owned: (count: string) => `Own ${count}`,
    short: "Short",
    preferenceLevel: (level: number) => `Gift reaction level ${level}`,
    count: (count: string) => `×${count}`,
    everyStudentLikes: "Every student likes this.",
    findStudent: "Find a student by name",
    add: "Add",
    noResults: "No results.",
    quantitiesByStudent: "Gift quantities by student",
    quantityLabel: (student: string, item: string) => `Quantity of ${item} for ${student}`,
    noStudents: "No students entered",
    addByName: "Search by name to add a student.",
    reload: "Reload",
    retry: "Try again",
    saved: "Saved",
    saving: "Saving...",
    changed: (count: number) => `${count} changed`,
    cancel: "Cancel",
    save: "Save changes",
    enterQuantities: "Enter gift quantities",
  },
});

export type RelationshipGiftStudent = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  searchNames?: string[];
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  items: Record<string, number>;
  order: number;
};

// The state of the last save of one preference group of a gift. The screen keeps it per gift and group, so a result that
// arrives after the user looked at another gift still belongs to the gift it was for.
export type RelationshipGiftSaveStatus =
  | { phase: "saving" }
  | { phase: "saved" }
  | { phase: "failed"; message: string; retryable: boolean };

// The selected gift: what all students' plans need against what the user owns, then one section per preference level
// with the students who like the gift at that level and the quantity planned for each.
export function RelationshipGiftDetails({
  item,
  studentItemsMap,
  initialStudentItems,
  requiredQuantity,
  ownedQuantity,
  breakdown,
  isAuthenticated,
  staleWriteBlocked,
  commonItemUids,
  saveStatuses,
  onQuantityChange,
  onSave,
  onRetrySave,
  onDismissSaveStatus,
}: {
  item: AllStudentsFavoriteItems;
  studentItemsMap: StudentItemsMap;
  initialStudentItems: StudentItemsMap;
  requiredQuantity: number;
  // Null for a guest, who has no inventory to compare.
  ownedQuantity: number | null;
  breakdown: GiftPlanBreakdownEntry[];
  isAuthenticated: boolean;
  staleWriteBlocked: boolean;
  commonItemUids: string[];
  // The last save of each preference group of this gift, by favorite level.
  saveStatuses: Record<number, RelationshipGiftSaveStatus | undefined>;
  onQuantityChange: (studentUid: string, itemUid: string, quantity: number) => void;
  onSave: (favoriteLevel: number, studentUids: string[]) => void;
  onRetrySave: (favoriteLevel: number) => void;
  onDismissSaveStatus: (favoriteLevel: number) => void;
}) {
  const t = messages[useSiteLanguage()];
  const favoriteLevelEntries = Object.entries(item.favoriteLevels).sort((a, b) => Number(b[0]) - Number(a[0]));
  const insufficient = ownedQuantity !== null && ownedQuantity < requiredQuantity;
  const isCommonGift = commonItemUids.includes(item.itemUid);

  return (
    <section className="rounded-lg bg-v2-surface p-v2-block-p">
      {ownedQuantity !== null ? (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums text-v2-fg-secondary">
          <GiftPlanBreakdownTrigger breakdown={breakdown}>
            {t.required(formatNumber(requiredQuantity))}
          </GiftPlanBreakdownTrigger>
          <span aria-hidden="true">·</span>
          <span className={cn(insufficient && "text-v2-danger")}>{t.owned(formatNumber(ownedQuantity))}</span>
          {insufficient ? <span className="font-semibold text-v2-danger">{t.short}</span> : null}
        </p>
      ) : null}
      <div className={cn("space-y-5", ownedQuantity !== null && "mt-3")}>
        {favoriteLevelEntries.map(([level, levelData]) => (
          <RelationshipGiftLevel
            key={level}
            favoriteLevel={Number(level)}
            exp={levelData.exp}
            levelStudents={levelData.students}
            item={item}
            studentItemsMap={studentItemsMap}
            initialStudentItems={initialStudentItems}
            isCommonGift={isCommonGift}
            isAuthenticated={isAuthenticated}
            staleWriteBlocked={staleWriteBlocked}
            saveStatus={saveStatuses[Number(level)]}
            onQuantityChange={onQuantityChange}
            onSave={onSave}
            onRetrySave={onRetrySave}
            onDismissSaveStatus={onDismissSaveStatus}
          />
        ))}
      </div>
    </section>
  );
}

type StudentInFavoriteLevel = {
  uid: string;
  name: string;
  nameLanguage?: GameTextLanguage;
  searchNames?: string[];
};

function RelationshipGiftLevel({
  favoriteLevel,
  exp,
  levelStudents,
  item,
  studentItemsMap,
  initialStudentItems,
  isCommonGift,
  isAuthenticated,
  staleWriteBlocked,
  saveStatus,
  onQuantityChange,
  onSave,
  onRetrySave,
  onDismissSaveStatus,
}: {
  favoriteLevel: number;
  exp: number;
  levelStudents: StudentInFavoriteLevel[];
  item: AllStudentsFavoriteItems;
  studentItemsMap: StudentItemsMap;
  initialStudentItems: StudentItemsMap;
  isCommonGift: boolean;
  isAuthenticated: boolean;
  staleWriteBlocked: boolean;
  saveStatus: RelationshipGiftSaveStatus | undefined;
  onQuantityChange: (studentUid: string, itemUid: string, quantity: number) => void;
  onSave: (favoriteLevel: number, studentUids: string[]) => void;
  onRetrySave: (favoriteLevel: number) => void;
  onDismissSaveStatus: (favoriteLevel: number) => void;
}) {
  const { stacked } = useV2Page();
  const language = useSiteLanguage();
  const t = messages[language];
  const [editing, setEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [manuallyAddedStudentUids, setManuallyAddedStudentUids] = useState<Set<string>>(new Set());
  const saveBarRef = useRef<HTMLDivElement>(null);
  const isSaving = saveStatus?.phase === "saving";
  const failure = saveStatus?.phase === "failed" ? saveStatus : null;
  const visibleSaveError = staleWriteBlocked ? staleStudentStateMessage(language) : (failure?.message ?? null);
  const retryAvailable = failure?.retryable === true;
  // A save that is still running or has failed keeps the editor open, so the user sees it when coming back to the gift.
  const showEditor = editing || isSaving || failure !== null;

  const changedStudents = useMemo(
    () =>
      levelStudents.filter((student) =>
        hasStudentGiftPlanChanges(studentItemsMap, initialStudentItems, student.uid, item.itemUid),
      ),
    [levelStudents, studentItemsMap, initialStudentItems, item.itemUid],
  );
  // An amount typed after the save was sent is not part of it, so it is not announced as saved.
  const saveSuccess = saveStatus?.phase === "saved" && changedStudents.length === 0;
  const visibleStudents = useMemo(
    () =>
      levelStudents.filter((student) => {
        const quantity = studentItemsMap.get(student.uid)?.items[item.itemUid] ?? 0;
        return quantity > 0 || manuallyAddedStudentUids.has(student.uid);
      }),
    [levelStudents, studentItemsMap, item.itemUid, manuallyAddedStudentUids],
  );
  const searchResults = useMemo(() => {
    const query = searchQuery.trim();
    if (!query) return [];
    const visibleUids = new Set(visibleStudents.map((student) => student.uid));
    return levelStudents
      .filter((student) => !visibleUids.has(student.uid) && matchesStudentName(student, query))
      .slice(0, 8);
  }, [levelStudents, searchQuery, visibleStudents]);
  const totalCount = levelStudents.reduce(
    (total, student) => total + (studentItemsMap.get(student.uid)?.items[item.itemUid] ?? 0),
    0,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: Reset transient edit state when the selected gift or preference group changes.
  useEffect(() => {
    setSearchQuery("");
    setManuallyAddedStudentUids(new Set());
    setEditing(false);
  }, [item.itemUid, favoriteLevel]);

  const handleSave = () => {
    if (!isAuthenticated || changedStudents.length === 0 || staleWriteBlocked || isSaving) return;
    onSave(
      favoriteLevel,
      changedStudents.map((student) => student.uid),
    );
  };

  const handleRetry = () => {
    if (!retryAvailable || staleWriteBlocked) return;
    // The editor stays open to show how the retry ends.
    setEditing(true);
    onRetrySave(favoriteLevel);
  };

  const handleCancel = () => {
    for (const student of changedStudents) {
      onQuantityChange(student.uid, item.itemUid, initialStudentItems.get(student.uid)?.items[item.itemUid] ?? 0);
    }
    setEditing(false);
    onDismissSaveStatus(favoriteLevel);
  };

  return (
    <div className="border-t border-v2-divider pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-h-7 items-center gap-2 text-sm font-semibold text-v2-fg tabular-nums">
          <img
            src={giftReactionImageUrl(favoriteLevel)}
            alt={t.preferenceLevel(favoriteLevel)}
            className="size-6 object-contain"
          />
          +{formatNumber(exp)} EXP
        </p>
        <span className="shrink-0 text-sm tabular-nums text-v2-fg-secondary">{t.count(formatNumber(totalCount))}</span>
      </div>
      {isCommonGift ? <p className="mt-2 text-xs text-v2-fg-tertiary">{t.everyStudentLikes}</p> : null}
      {showEditor ? (
        <div className="mt-3 space-y-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            aria-label={t.findStudent}
            placeholder={t.findStudent}
          />
          {searchQuery.trim() ? (
            <div className="rounded-md bg-v2-inset">
              {searchResults.length > 0 ? (
                searchResults.map((student) => {
                  const { name, variant } = splitVisibleStudentName(student.name);
                  return (
                    <button
                      key={student.uid}
                      type="button"
                      onClick={() => {
                        setManuallyAddedStudentUids((current) => new Set(current).add(student.uid));
                        setSearchQuery("");
                      }}
                      className="flex min-h-v2-row-min w-full cursor-pointer items-center gap-2 rounded-md px-v2-row-x text-left text-sm text-v2-fg hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
                    >
                      <StudentThumb
                        studentUid={student.uid}
                        name={name}
                        nameLanguage={student.nameLanguage}
                        variant={variant}
                        small
                        showCaption={false}
                      />
                      <span className="min-w-0 flex-1 truncate" lang={student.nameLanguage}>
                        {student.name}
                      </span>
                      <span className="text-xs text-v2-fg-tertiary">{t.add}</span>
                    </button>
                  );
                })
              ) : (
                <p className="px-3 py-4 text-center text-xs text-v2-fg-tertiary">{t.noResults}</p>
              )}
            </div>
          ) : null}
          {visibleStudents.length > 0 ? (
            <fieldset
              aria-label={t.quantitiesByStudent}
              className="min-w-0 space-y-1 border-0 p-0"
              onFocus={(event) => {
                const row = (event.target as HTMLElement).closest("[data-gift-edit-row]");
                const bar = saveBarRef.current;
                if (!row || !bar) return;
                const scrollContainer = row.closest<HTMLElement>(".mllg-content-area");
                if (!scrollContainer) return;
                const overlap = row.getBoundingClientRect().bottom + 4 - bar.getBoundingClientRect().top;
                if (overlap > 0) scrollContainer.scrollBy({ top: overlap, behavior: "instant" });
              }}
            >
              {visibleStudents.map((student) => {
                const { name, variant } = splitVisibleStudentName(student.name);
                return (
                  <div key={student.uid} data-gift-edit-row className="flex min-h-10 items-center gap-2">
                    <StudentThumb
                      studentUid={student.uid}
                      name={name}
                      nameLanguage={student.nameLanguage}
                      variant={variant}
                      small
                      showCaption={false}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-v2-fg" lang={student.nameLanguage}>
                      {student.name}
                    </span>
                    <div className="w-28 shrink-0">
                      <RelationshipNumberInput
                        minValue={0}
                        value={studentItemsMap.get(student.uid)?.items[item.itemUid] ?? 0}
                        aria-label={t.quantityLabel(student.name, item.itemName)}
                        onChange={(quantity) => {
                          setManuallyAddedStudentUids((current) => new Set(current).add(student.uid));
                          onQuantityChange(student.uid, item.itemUid, quantity ?? 0);
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </fieldset>
          ) : (
            <div className="rounded-md bg-v2-inset px-3 py-6 text-center">
              <p className="text-sm font-medium text-v2-fg">{t.noStudents}</p>
              <p className="mt-1 text-xs text-v2-fg-tertiary">{t.addByName}</p>
            </div>
          )}
          <div
            ref={saveBarRef}
            className={cn(
              "sticky z-10 flex min-h-10 flex-wrap items-center justify-between gap-2 border-t border-v2-divider bg-v2-surface py-2",
              stacked
                ? "bottom-[calc(var(--mobile-bottom-offset)+4rem)]"
                : "bottom-[var(--mobile-bottom-offset)] lg:bottom-0",
            )}
          >
            <div className="min-w-0 flex-1">
              {visibleSaveError ? (
                <StatusNotice
                  tone="danger"
                  action={
                    staleWriteBlocked ? (
                      <Button size="sm" onClick={() => window.location.reload()}>
                        {t.reload}
                      </Button>
                    ) : retryAvailable ? (
                      <Button size="sm" onClick={handleRetry}>
                        {t.retry}
                      </Button>
                    ) : undefined
                  }
                >
                  {visibleSaveError}
                </StatusNotice>
              ) : saveSuccess ? (
                <p role="status" className="text-xs text-v2-success">
                  {t.saved}
                </p>
              ) : isSaving ? (
                <p role="status" className="text-xs text-v2-fg-secondary">
                  {t.saving}
                </p>
              ) : (
                <p className="text-xs text-v2-fg-tertiary">{t.changed(changedStudents.length)}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="secondary" onClick={handleCancel}>
                {t.cancel}
              </Button>
              <Button
                variant="primary"
                onClick={handleSave}
                disabled={changedStudents.length === 0 || isSaving || staleWriteBlocked}
              >
                {t.save}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-start gap-2">
            {levelStudents.map((student) => {
              const quantity = studentItemsMap.get(student.uid)?.items[item.itemUid] ?? 0;
              if (isCommonGift && quantity <= 0) return null;
              const { name, variant } = splitVisibleStudentName(student.name);
              return (
                <StudentThumb
                  key={student.uid}
                  studentUid={student.uid}
                  name={name}
                  nameLanguage={student.nameLanguage}
                  variant={variant}
                  scrimLabel={quantity > 0 ? t.count(formatNumber(quantity)) : undefined}
                />
              );
            })}
          </div>
          {isAuthenticated ? (
            <div className="mt-3 flex justify-end">
              <Button onClick={() => setEditing(true)}>{t.enterQuantities}</Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
