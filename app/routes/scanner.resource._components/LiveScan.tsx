import { ComputerDesktopIcon, StopIcon } from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { scannerNumberInputClassName } from "~/components/v2/features/scanner/scanner-number-input";
import { Button } from "~/components/v2/primitives/Button";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { Popover } from "~/components/v2/primitives/Popover";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import {
  addOcrUidQuantityPatches,
  evaluateOcrInventoryReview,
  type OcrCellPatch,
  type OcrInventoryReviewCell,
  type OcrInventoryReviewEvaluation,
  type OcrUnresolvedUid,
} from "~/domain/ocr-inventory-review";
import { ResourceTypeEnum } from "~/graphql/graphql";
import { cn } from "~/lib/utils";
import { isLiveScanSupported, type LiveResourceSummary, type LiveScanSnapshot } from "./live-scan-session";
import type { CellResourceSummary, ReviewCell, UidPicks } from "./resource-cell-review";

/** The resource shown for an item UID: the catalog's image key and type, its name and its rarity. */
export type LiveItemResource = {
  assetUid?: string;
  resourceType?: ResourceTypeEnum | string;
  name?: string;
  rarity?: number;
};

/** The screen-share entry. Rendered only after mounting, and only in a browser that has what the capture uses. */
export function LiveScanEntry({ disabled, onStart }: { disabled: boolean; onStart: () => void }) {
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(isLiveScanSupported()), []);
  if (!supported) return null;
  return (
    <Button variant="secondary" disabled={disabled} onClick={onStart}>
      <ComputerDesktopIcon className="size-4" aria-hidden="true" />
      화면 공유로 인식
    </Button>
  );
}

/**
 * The progress list while sharing: the frame results evaluated with the rule the server applies, so a UID shows once
 * the frames so far decide it. Undecided UIDs and UIDs without a read quantity wait for the final result.
 */
export function buildLiveProgressEvaluation(
  snapshot: Pick<LiveScanSnapshot, "frames" | "resources">,
): OcrInventoryReviewEvaluation {
  const cells: OcrInventoryReviewCell[] = snapshot.frames.flatMap((frame, imageIndex) =>
    frame.cells.map((cell) => ({
      ...cell,
      imageIndex,
      imageUid: frame.imageUid,
      filename: frame.imageUid,
      width: null,
      height: null,
      bbox: null,
      observedQuantities: [],
      candidates: [],
      reasons: [],
      observationId: null,
    })),
  );
  return evaluateOcrInventoryReview(
    { reviewMode: "cells", cells, reason: null },
    [],
    new Set(Object.keys(snapshot.resources)),
    {},
  );
}

function LiveItemThumb({
  itemUid,
  resource,
  quantity,
}: {
  itemUid: string;
  resource: LiveItemResource | undefined;
  quantity?: number;
}) {
  return (
    <ResourceThumb
      itemUid={resource?.assetUid ?? itemUid}
      resourceType={(resource?.resourceType as ResourceTypeEnum | undefined) ?? ResourceTypeEnum.Item}
      name={resource?.name}
      rarity={resource?.rarity}
      size="md"
      quantity={quantity}
      labelPlacement="inset"
      tooltip
    />
  );
}

/**
 * The live list in the order its items were first shown, so the newest item is the last one. The evaluation lists
 * UIDs by the first frame cell that read them, and a UID read early but decided late would land in the middle. A UID
 * that changes its quantity, or leaves and comes back, keeps its place. `shown` is the order so far; the result adds
 * the UIDs shown for the first time and names the last of them.
 */
export function orderLiveProgressEntries<T extends { itemUid: string }>(
  entries: readonly T[],
  shown: readonly string[],
): { entries: T[]; shown: string[]; newest: string | null } {
  const known = new Set(shown);
  const added = entries.filter((entry) => !known.has(entry.itemUid)).map((entry) => entry.itemUid);
  const order = [...shown, ...added];
  const rank = new Map(order.map((itemUid, index) => [itemUid, index]));
  return {
    entries: [...entries].sort((left, right) => (rank.get(left.itemUid) ?? 0) - (rank.get(right.itemUid) ?? 0)),
    shown: order,
    newest: added.at(-1) ?? null,
  };
}

export function LiveScanProgressList({ snapshot }: { snapshot: Pick<LiveScanSnapshot, "frames" | "resources"> }) {
  const evaluation = useMemo(() => buildLiveProgressEvaluation(snapshot), [snapshot]);
  const shownRef = useRef<string[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const ordered = useMemo(() => orderLiveProgressEntries(evaluation.safeEntries, shownRef.current), [evaluation]);
  useEffect(() => {
    shownRef.current = ordered.shown;
    if (!ordered.newest) return;
    // The newest item comes into view by scrolling the page, as little as needed.
    const item = Array.from(listRef.current?.children ?? []).find(
      (element) => element.getAttribute("data-item-uid") === ordered.newest,
    );
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    item?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [ordered]);
  if (ordered.entries.length === 0) return null;
  return (
    <section className="rounded-lg bg-v2-surface p-v2-block-p">
      <ul ref={listRef} className="flex flex-wrap gap-1">
        {ordered.entries.map((entry) => (
          <li key={entry.itemUid} data-item-uid={entry.itemUid}>
            <LiveItemThumb
              itemUid={entry.itemUid}
              resource={snapshot.resources[entry.itemUid] as LiveResourceSummary | undefined}
              quantity={entry.quantity}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LiveScanStopButton({ disabled, onStop }: { disabled: boolean; onStop: () => void }) {
  return (
    <Button variant="secondary" disabled={disabled} onClick={onStop}>
      <StopIcon className="size-4" aria-hidden="true" />
      공유 종료
    </Button>
  );
}

export function formatLiveScanProgress(snapshot: Pick<LiveScanSnapshot, "picked" | "recognized" | "waiting">): string {
  return `캡처 ${snapshot.picked}장 · 처리 완료 ${snapshot.recognized}장 · 처리 중 ${snapshot.waiting}장`;
}

/** UIDs whose cells read different quantities, each with the values read; nothing is applied until one is picked. */
export function UnresolvedUidPicker({
  unresolved,
  resources,
  picks,
  disabled,
  onPick,
}: {
  unresolved: OcrUnresolvedUid[];
  resources: Record<string, LiveItemResource | undefined>;
  picks: UidPicks;
  disabled: boolean;
  onPick: (itemUid: string, quantity: number | null) => void;
}) {
  if (unresolved.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-v2-fg-tertiary tabular-nums">수량을 선택할 아이템 {unresolved.length}개</p>
      <ul className="flex flex-col gap-2">
        {unresolved.map((uid) => {
          const resource = resources[uid.itemUid];
          return (
            <li key={uid.itemUid} className="flex items-center gap-2">
              <LiveItemThumb itemUid={uid.itemUid} resource={resource} />
              <fieldset
                aria-label={`${resource?.name ?? uid.itemUid} 수량 선택`}
                className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0"
              >
                {uid.readings.map((reading) => (
                  <ToggleChip
                    key={reading.quantity}
                    pressed={picks[uid.itemUid] === reading.quantity}
                    disabled={disabled}
                    onPressedChange={(pressed) => onPick(uid.itemUid, pressed ? reading.quantity : null)}
                  >
                    <span className="tabular-nums">{reading.quantity.toLocaleString()}</span>
                  </ToggleChip>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The quantity a decided item shows and 반영 applies: the typed one, or the recognized one when the input is empty
 * (an empty input is no edit).
 */
export function liveEditableQuantity(recognizedQuantity: number, value: string | undefined): number {
  return parseTypedQuantity(value) ?? recognizedQuantity;
}

/** An item tile's accessible name: its name and the quantity it shows, or only the name when it shows none. */
export function liveQuantityLabel(name: string, quantity: number | null | undefined): string {
  return quantity == null ? `${name} 수량` : `${name} 수량 ${quantity.toLocaleString()}개`;
}

function parseTypedQuantity(value: string | undefined): number | null {
  if (value == null || !value.trim()) return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= 0 ? quantity : null;
}

function toReviewCells(cells: ReviewCell[]): { cells: OcrInventoryReviewCell[]; catalogUids: Set<string> } {
  const catalogUids = new Set<string>();
  const reviewCells = cells.map((cell) => {
    if (cell.itemUid && cell.resource?.unavailable !== true) catalogUids.add(cell.itemUid);
    return { ...cell, observedQuantities: [], candidates: cell.candidates ?? [], observationId: null };
  });
  return { cells: reviewCells, catalogUids };
}

/** Quantities typed per UID, as the text in each input. */
export type UidQuantityEdits = Record<string, string>;

/**
 * The screen-share result with the user's quantities. `base` is the stored result alone: it fixes which UIDs are
 * listed as decided, undecided or unread, so a UID does not move while the user types. `evaluation` is what 반영
 * applies, and `patches` its request.
 */
export function evaluateLiveScanResult(
  cells: ReviewCell[],
  quantityEdits: UidQuantityEdits,
  picks: UidPicks,
  currentQuantities: Record<string, number>,
): { base: OcrInventoryReviewEvaluation; evaluation: OcrInventoryReviewEvaluation; patches: OcrCellPatch[] } {
  const { cells: reviewCells, catalogUids } = toReviewCells(cells);
  const review = { reviewMode: "cells" as const, cells: reviewCells, reason: null };
  const base = evaluateOcrInventoryReview(review, [], catalogUids, currentQuantities);
  const undecided = new Set(base.unresolvedUids.map(({ itemUid }) => itemUid));
  const quantities: Record<string, number> = {};
  for (const [itemUid, quantity] of Object.entries(picks)) if (undecided.has(itemUid)) quantities[itemUid] = quantity;
  for (const [itemUid, value] of Object.entries(quantityEdits)) {
    if (undecided.has(itemUid)) continue;
    const quantity = parseTypedQuantity(value);
    if (quantity !== null) quantities[itemUid] = quantity;
  }
  const patches = addOcrUidQuantityPatches(review, [], quantities, catalogUids);
  return {
    base,
    evaluation: evaluateOcrInventoryReview(review, patches, catalogUids, currentQuantities),
    patches,
  };
}

export function liveResultResources(cells: ReviewCell[]): Record<string, CellResourceSummary> {
  const resources: Record<string, CellResourceSummary> = {};
  for (const cell of cells) {
    if (cell.itemUid && cell.resource && !resources[cell.itemUid]) resources[cell.itemUid] = cell.resource;
  }
  return resources;
}

/** The final screen-share list: decided items with editable quantities, undecided UIDs to pick, unread ones to type. */
export function LiveScanResultList({
  cells,
  currentQuantities,
  quantityEdits,
  picks,
  disabled,
  onEditQuantity,
  onPick,
}: {
  cells: ReviewCell[];
  currentQuantities: Record<string, number>;
  quantityEdits: UidQuantityEdits;
  picks: UidPicks;
  disabled: boolean;
  onEditQuantity: (itemUid: string, value: string) => void;
  onPick: (itemUid: string, quantity: number | null) => void;
}) {
  const { base } = useMemo(
    () => evaluateLiveScanResult(cells, quantityEdits, picks, currentQuantities),
    [cells, currentQuantities, picks, quantityEdits],
  );
  const resources = useMemo(() => liveResultResources(cells), [cells]);
  if (base.safeEntries.length === 0 && base.unresolvedUids.length === 0 && base.unreadUids.length === 0) {
    return (
      <p className="rounded-md bg-v2-inset px-4 py-6 text-center text-sm text-v2-fg-tertiary">
        반영할 수 있는 아이템을 찾지 못했어요.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-v2-block-gap">
      <UnresolvedUidPicker
        unresolved={base.unresolvedUids}
        resources={resources}
        picks={picks}
        disabled={disabled}
        onPick={onPick}
      />
      {base.unreadUids.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-v2-fg-tertiary tabular-nums">
            수량을 입력할 아이템 {base.unreadUids.length}개
          </p>
          <ul className="flex flex-wrap gap-2">
            {base.unreadUids.map((itemUid) => (
              <li key={itemUid} className="flex w-20 flex-col items-center gap-1">
                <LiveItemThumb itemUid={itemUid} resource={resources[itemUid]} />
                <NumberInput
                  compact
                  min={0}
                  step={1}
                  inputMode="numeric"
                  aria-label={`${resources[itemUid]?.name ?? itemUid} 수량`}
                  className={cn("w-full text-center", scannerNumberInputClassName)}
                  value={quantityEdits[itemUid] ?? ""}
                  disabled={disabled}
                  warning={parseTypedQuantity(quantityEdits[itemUid]) === null}
                  onChange={(event) => onEditQuantity(itemUid, event.currentTarget.value)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {base.safeEntries.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-v2-fg-tertiary tabular-nums">
            수량이 확인된 아이템 {base.safeEntries.length}개
          </p>
          <ul className="flex flex-wrap gap-1">
            {base.safeEntries.map((entry) => (
              <li key={entry.itemUid}>
                <LiveEditableItem
                  itemUid={entry.itemUid}
                  resource={resources[entry.itemUid]}
                  recognizedQuantity={entry.quantity}
                  value={quantityEdits[entry.itemUid]}
                  disabled={disabled}
                  onChange={(value) => onEditQuantity(entry.itemUid, value)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function LiveEditableItem({
  itemUid,
  resource,
  recognizedQuantity,
  value,
  disabled,
  onChange,
}: {
  itemUid: string;
  resource: LiveItemResource | undefined;
  recognizedQuantity: number;
  value: string | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const typed = parseTypedQuantity(value);
  const shown = liveEditableQuantity(recognizedQuantity, value);
  const name = resource?.name ?? itemUid;
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={liveQuantityLabel(name, shown)}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="block cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus"
      >
        <LiveItemThumb itemUid={itemUid} resource={resource} quantity={shown} />
      </button>
      <Popover
        open={open}
        label={`${name} 수량`}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
        className="w-max max-w-72 p-3"
      >
        <p className="text-sm font-medium break-words text-v2-fg">{name}</p>
        <NumberInput
          compact
          min={0}
          step={1}
          inputMode="numeric"
          aria-label={`${name} 수량`}
          className={cn("mt-2 w-28", scannerNumberInputClassName)}
          value={value ?? String(recognizedQuantity)}
          warning={typed === null && value !== undefined && value.trim() !== ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      </Popover>
    </>
  );
}
