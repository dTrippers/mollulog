import { GiftIcon } from "@heroicons/react/24/outline";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Await, useRevalidator } from "react-router";
import {
  buildGiftPlanSavePayloads,
  createStudentItemsMap,
  getSavedGiftPlanSnapshot,
  type StudentItemsMap,
  syncStudentItemsFromProps,
  updateSavedGiftPlanBaseline,
  updateStudentGiftPlanQuantity,
} from "~/domain/relationship-gift-plan";
import { getRelationshipGiftQuantityBreakdown } from "~/domain/relationship-gifts";
import { isStaleStudentStateActionResult, staleStudentStateMessage } from "~/domain/student-state-errors";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import {
  RelationshipGiftDetails,
  type RelationshipGiftSaveStatus,
  type RelationshipGiftStudent,
} from "~/components/v2/features/relationship/RelationshipGiftDetails";
import { RelationshipGiftList } from "~/components/v2/features/relationship/RelationshipGiftList";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { MobileActionBar, PageMain, PanelSheet, type ScreenTabItem } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import type { AllStudentsFavoriteItems } from "~/models/resource";
import type { AllFavoriteItemsLoad, RelationshipGiftSaveRequest } from "./relationship-types";
import { getResourcePlannerItem, RelationshipAside } from "./RelationshipShell";

export const RELATIONSHIP_GIFT_PANEL_ID = "relationship-gifts";

const messages = defineMessages({
  ko: {
    resourcePlannerShort: "재화 플래너",
    giftList: "선물 목록",
    giftShort: "선물",
    saveFailed: "저장하지 못했어요",
    anotherGift: "다른 선물",
    intro: "선물을 선호하는 학생을 확인하고 필요한 개수를 계산할 수 있어요",
    chooseGift: "선물을 선택해 주세요",
    chooseGiftDescription: "선호 학생과 입력 수량을 여기에서 확인할 수 있어요.",
    loadingGifts: "선물 목록 불러오는 중",
    loadingGiftData: "선물 정보 불러오는 중",
    failed: "선물 정보를 불러오지 못했어요.",
    retry: "다시 시도",
  },
  en: {
    resourcePlannerShort: "Resources",
    giftList: "Gifts",
    giftShort: "Gifts",
    saveFailed: "Couldn't save.",
    anotherGift: "Change gift",
    intro: "See which students like a gift and work out how many you need.",
    chooseGift: "Choose a gift",
    chooseGiftDescription: "The students who like it and the planned amounts show here.",
    loadingGifts: "Loading gifts",
    loadingGiftData: "Loading gift data",
    failed: "Couldn't load gift data.",
    retry: "Try again",
  },
});

type GiftSaveTarget = { itemUid: string; favoriteLevel: number; studentUids: string[] };
const giftSaveKey = (itemUid: string, favoriteLevel: number) => `${itemUid}:${favoriteLevel}`;

function GiftMobileActionBar() {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <MobileActionBar
      links={[{ ...getResourcePlannerItem(language), shortTitle: t.resourcePlannerShort }]}
      panels={[{ panelId: RELATIONSHIP_GIFT_PANEL_ID, title: t.giftList, shortTitle: t.giftShort, Icon: GiftIcon }]}
    />
  );
}

export function RelationshipGiftScreen({
  items,
  students,
  screens,
  isAuthenticated,
  ownedQuantities,
  writeMode,
  staleWriteBlocked,
  commonItemUids,
  onSaveGiftPlans,
  stacked,
  onChooseAnotherGift,
  onClosePanel,
}: {
  items: Promise<AllFavoriteItemsLoad>;
  students: RelationshipGiftStudent[];
  screens: ScreenTabItem[];
  isAuthenticated: boolean;
  ownedQuantities: Record<string, number> | null;
  writeMode: "legacy" | "nullable";
  staleWriteBlocked: boolean;
  commonItemUids: string[];
  // Hands a save to the route, which sends one save at a time for both tabs.
  onSaveGiftPlans: (request: RelationshipGiftSaveRequest) => void;
  stacked: boolean;
  onChooseAnotherGift: () => void;
  onClosePanel: () => void;
}) {
  const revalidator = useRevalidator();
  const language = useSiteLanguage();
  const t = messages[language];
  // Only failed-load recovery resets Await; ordinary save revalidation retains the editor.
  const awaitKeyRef = useRef({ items, key: 0 });
  const retryRequestedRef = useRef(false);
  if (awaitKeyRef.current.items !== items) {
    awaitKeyRef.current = { items, key: awaitKeyRef.current.key + (retryRequestedRef.current ? 1 : 0) };
    retryRequestedRef.current = false;
  }
  const handleLoadRetry = () => {
    retryRequestedRef.current = true;
    void revalidator.revalidate();
  };
  const [activeItemUid, setActiveItemUid] = useState<string | null>(null);
  const [studentItemsState, setStudentItemsState] = useState<StudentItemsMap>(() => createStudentItemsMap(students));
  const [initialStudentItems, setInitialStudentItems] = useState<StudentItemsMap>(() =>
    createStudentItemsMap(students),
  );
  const savedBaselineRef = useRef<StudentItemsMap | null>(createStudentItemsMap(students));
  const nextStudents = useMemo(() => createStudentItemsMap(students), [students]);

  useEffect(() => {
    const baseline = savedBaselineRef.current;
    setStudentItemsState((current) => syncStudentItemsFromProps(current, baseline, nextStudents));
    setInitialStudentItems(nextStudents);
    savedBaselineRef.current = nextStudents;
  }, [nextStudents]);

  const studentsWithDrafts = useMemo(
    () =>
      students.map((student) => ({ ...student, items: studentItemsState.get(student.uid)?.items ?? student.items })),
    [students, studentItemsState],
  );
  const { requiredQuantities, breakdowns } = useMemo(
    () => getRelationshipGiftQuantityBreakdown(studentsWithDrafts),
    [studentsWithDrafts],
  );

  const handleQuantityChange = useCallback((studentUid: string, itemUid: string, quantity: number) => {
    setStudentItemsState((current) => updateStudentGiftPlanQuantity(current, studentUid, itemUid, quantity));
  }, []);
  const studentItemsRef = useRef(studentItemsState);
  studentItemsRef.current = studentItemsState;
  const writeModeRef = useRef(writeMode);
  writeModeRef.current = writeMode;

  // The last save of every gift and preference group, kept here so that a result belongs to the gift it was sent for and
  // a failure is still there when the user comes back to that gift.
  const [saveStatuses, setSaveStatuses] = useState<Record<string, RelationshipGiftSaveStatus>>({});
  const saveTargetsRef = useRef(new Map<string, GiftSaveTarget>());
  const setSaveStatus = useCallback((key: string, status: RelationshipGiftSaveStatus | null) => {
    setSaveStatuses((current) => {
      const next = { ...current };
      if (status) next[key] = status;
      else delete next[key];
      return next;
    });
  }, []);

  // Looking at another gift ends the "saved" notice of the last one; a running or failed save stays until it is settled.
  const handleSelectItem = (itemUid: string) => {
    setSaveStatuses((current) =>
      Object.fromEntries(Object.entries(current).filter(([, status]) => status.phase !== "saved")),
    );
    setActiveItemUid(itemUid);
    onClosePanel();
  };

  const sendGiftSave = useCallback(
    (target: GiftSaveTarget) => {
      const key = giftSaveKey(target.itemUid, target.favoriteLevel);
      saveTargetsRef.current.set(key, target);
      setSaveStatus(key, { phase: "saving" });
      // The amounts are the ones entered now. A save that waits for another one sends these, and an amount typed while
      // it waits stays an unsaved change.
      const quantities: StudentItemsMap = new Map(
        target.studentUids.map((studentUid) => [
          studentUid,
          {
            uid: studentUid,
            items: { [target.itemUid]: studentItemsRef.current.get(studentUid)?.items[target.itemUid] ?? 0 },
          },
        ]),
      );
      onSaveGiftPlans({
        build: (savedStudents) =>
          buildGiftPlanSavePayloads({
            studentUids: target.studentUids,
            itemUid: target.itemUid,
            quantities,
            savedStudents,
            writeMode: writeModeRef.current,
          }),
        onResult: (result, sent) => {
          if (result === null) {
            setSaveStatus(key, null);
          } else if (isStaleStudentStateActionResult(result)) {
            setSaveStatus(key, { phase: "failed", message: staleStudentStateMessage(language), retryable: false });
          } else if (!result.success) {
            setSaveStatus(key, {
              phase: "failed",
              message: result.error ?? t.saveFailed,
              retryable: result.retryable === true,
            });
          } else {
            const baseline = updateSavedGiftPlanBaseline(
              savedBaselineRef.current ?? createStudentItemsMap([]),
              getSavedGiftPlanSnapshot(sent),
            );
            savedBaselineRef.current = baseline;
            setInitialStudentItems(baseline);
            setSaveStatus(key, { phase: "saved" });
            void revalidator.revalidate();
          }
        },
      });
    },
    [onSaveGiftPlans, revalidator, setSaveStatus, language, t],
  );
  const retryGiftSave = useCallback(
    (itemUid: string, favoriteLevel: number) => {
      const target = saveTargetsRef.current.get(giftSaveKey(itemUid, favoriteLevel));
      if (target) sendGiftSave(target);
    },
    [sendGiftSave],
  );

  const renderItems = (resolvedItems: AllStudentsFavoriteItems[]) => {
    const selectedItem = resolvedItems.find((item) => item.itemUid === activeItemUid) ?? null;
    const giftList = (
      <RelationshipGiftList
        items={resolvedItems}
        activeItemUid={activeItemUid}
        requiredQuantities={requiredQuantities}
        ownedQuantities={ownedQuantities}
        onSelect={handleSelectItem}
      />
    );
    return (
      <>
        <RelationshipAside screens={screens}>
          <PanelSheet panelId={RELATIONSHIP_GIFT_PANEL_ID} title={t.giftList} Icon={GiftIcon} defaultExpanded>
            <div className="@min-[48rem]/page-available:max-h-[28rem] @min-[48rem]/page-available:overflow-y-auto">
              {giftList}
            </div>
          </PanelSheet>
        </RelationshipAside>
        <PageMain>
          {selectedItem ? (
            <div className="space-y-v2-block-gap">
              <header className="flex min-w-0 items-center gap-3">
                <ResourceThumb
                  itemUid={selectedItem.itemUid}
                  name={selectedItem.itemName}
                  nameLanguage={selectedItem.itemNameLanguage}
                  rarity={selectedItem.itemRarity}
                  size="md"
                />
                <h2
                  className="min-w-0 flex-1 truncate text-lg font-semibold text-v2-fg"
                  lang={selectedItem.itemNameLanguage}
                >
                  {selectedItem.itemName}
                </h2>
                <Button onClick={onChooseAnotherGift} className="v2-stacked-only shrink-0">
                  {t.anotherGift}
                </Button>
              </header>
              <RelationshipGiftDetails
                item={selectedItem}
                studentItemsMap={studentItemsState}
                initialStudentItems={initialStudentItems}
                requiredQuantity={requiredQuantities[selectedItem.itemUid] ?? 0}
                ownedQuantity={ownedQuantities === null ? null : (ownedQuantities[selectedItem.itemUid] ?? 0)}
                breakdown={breakdowns[selectedItem.itemUid] ?? []}
                isAuthenticated={isAuthenticated}
                staleWriteBlocked={staleWriteBlocked}
                commonItemUids={commonItemUids}
                saveStatuses={Object.fromEntries(
                  Object.keys(selectedItem.favoriteLevels).map((level) => [
                    Number(level),
                    saveStatuses[giftSaveKey(selectedItem.itemUid, Number(level))],
                  ]),
                )}
                onQuantityChange={handleQuantityChange}
                onSave={(favoriteLevel, studentUids) =>
                  sendGiftSave({ itemUid: selectedItem.itemUid, favoriteLevel, studentUids })
                }
                onRetrySave={(favoriteLevel) => retryGiftSave(selectedItem.itemUid, favoriteLevel)}
                onDismissSaveStatus={(favoriteLevel) =>
                  setSaveStatus(giftSaveKey(selectedItem.itemUid, favoriteLevel), null)
                }
              />
            </div>
          ) : stacked ? (
            <div className="rounded-lg bg-v2-surface p-v2-block-p">
              <p className="mb-3 text-sm text-v2-fg-secondary">{t.intro}</p>
              {giftList}
            </div>
          ) : (
            <div className="py-8">
              <p className="text-sm font-semibold text-v2-fg">{t.chooseGift}</p>
              <p className="mt-1 text-sm text-v2-fg-secondary">{t.chooseGiftDescription}</p>
            </div>
          )}
        </PageMain>
        <GiftMobileActionBar />
      </>
    );
  };

  return (
    <Suspense fallback={<GiftScreenLoading screens={screens} />}>
      <Await
        key={awaitKeyRef.current.key}
        resolve={items}
        errorElement={<GiftScreenFailure screens={screens} onRetry={handleLoadRetry} />}
      >
        {(result) =>
          result.status === "ready" ? (
            renderItems(result.items)
          ) : (
            <GiftScreenFailure screens={screens} onRetry={handleLoadRetry} />
          )
        }
      </Await>
    </Suspense>
  );
}

function GiftScreenLoading({ screens }: { screens: ScreenTabItem[] }) {
  const t = messages[useSiteLanguage()];
  return (
    <>
      <RelationshipAside screens={screens}>
        <PanelSheet panelId={RELATIONSHIP_GIFT_PANEL_ID} title={t.giftList} Icon={GiftIcon} defaultExpanded>
          <section aria-label={t.loadingGifts} className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => (
              <Skeleton key={slot} className="size-14" />
            ))}
          </section>
        </PanelSheet>
      </RelationshipAside>
      <PageMain>
        <section aria-label={t.loadingGiftData} className="@container rounded-lg bg-v2-surface p-v2-block-p">
          <div className="grid grid-cols-4 gap-2 @min-[40rem]:grid-cols-8">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
              <Skeleton key={slot} className="aspect-square" />
            ))}
          </div>
        </section>
      </PageMain>
      <GiftMobileActionBar />
    </>
  );
}

function GiftScreenFailure({ screens, onRetry }: { screens: ScreenTabItem[]; onRetry: () => void }) {
  const t = messages[useSiteLanguage()];
  return (
    <>
      <RelationshipAside screens={screens}>
        <PanelSheet panelId={RELATIONSHIP_GIFT_PANEL_ID} title={t.giftList} Icon={GiftIcon} defaultExpanded>
          <p className="text-sm text-v2-fg-secondary">{t.failed}</p>
        </PanelSheet>
      </RelationshipAside>
      <PageMain>
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-v2-surface p-v2-block-p"
        >
          <p className="text-sm text-v2-fg-secondary">{t.failed}</p>
          <Button onClick={onRetry}>{t.retry}</Button>
        </div>
      </PageMain>
      <GiftMobileActionBar />
    </>
  );
}
