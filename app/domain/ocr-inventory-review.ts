import { OCR_CANDIDATE_SELECTION_LIMIT } from "./ocr";
import { buildOcrInventoryUidResolver, type OcrInventoryCatalogResource } from "./ocr-resource-identity";

/**
 * The version of the rule that turns reviewed cells into applied quantities. The
 * apply request carries the version the page computed its preview with, and the
 * server rejects any other version, so a page opened before a rule change cannot
 * apply quantities it did not show.
 */
// v2: a cell patch names its image by the image UID, not by its index among the succeeded images.
export const OCR_INVENTORY_REVIEW_RULE_VERSION = "uid-majority.v2";

/** The `code` of the apply's 409 answer to a page built with another review rule; the page then asks for a reload. */
export const OCR_REVIEW_RULE_VERSION_STALE_CODE = "review_rule_version_stale";

/**
 * What a page built with another review rule shows: the apply's 409 text (read as is by pages built before the rule
 * check) and the page's own notice. Refreshing the result does not help; reloading the page does.
 */
export const OCR_REVIEW_RULE_STALE_MESSAGE = "페이지가 최신 상태가 아니라 반영할 수 없어요. 새로고침한 뒤 다시 확인해 주세요.";

/** A small subset of the image row returned by `getOcrJob`. */
export type OcrReviewImageRow = {
  uid: string;
  filename: string;
  status: string;
  /** SHA-256 of the uploaded bytes: images with the same digest count as one image. */
  inputSha256: string;
};

export type OcrReviewBoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type OcrReviewCandidate = {
  uid: string;
  score: number | null;
};

export type OcrReviewCellStatus = "recognized" | "quantity_failure" | "unrecognized";

export type OcrInventoryReviewCell = {
  imageIndex: number;
  position: number;
  imageUid: string;
  filename: string;
  /** Cells of images with identical content share this key. */
  imageContentKey: string;
  width: number | null;
  height: number | null;
  bbox: OcrReviewBoundingBox | null;
  status: OcrReviewCellStatus;
  itemUid: string | null;
  quantity: number | null;
  quantityExact: boolean;
  quantityKnown: boolean;
  observedQuantities: number[];
  candidates: OcrReviewCandidate[];
  reasons: string[];
  /** The observation id is retained only on the server for evidence lookup. */
  observationId: string | null;
};

export type OcrInventoryReview =
  | {
      reviewMode: "cells";
      cells: OcrInventoryReviewCell[];
      reason: null;
    }
  | {
      reviewMode: "unavailable";
      cells: [];
      reason: string;
    };

export type OcrCellAddress = Pick<OcrInventoryReviewCell, "imageIndex" | "position">;

/**
 * A patch names its cell by the image UID and the cell's position in that image. The image UID stays the same
 * whatever order the images were recognized in; an index among the succeeded images does not.
 */
export type OcrCellPatchAddress = Pick<OcrInventoryReviewCell, "imageUid" | "position">;

export type OcrCellPatch = OcrCellPatchAddress & {
  itemUid?: string;
  quantity?: number;
  excluded?: boolean;
};

export type OcrInventoryCellApplyRequest = {
  resultGeneration: number;
  cells: OcrCellPatch[];
};

export type OcrCellSelectionSource = "stored_recognition" | "ocr_candidate" | "catalog_search";

export type OcrEffectiveCell = OcrInventoryReviewCell & {
  effectiveItemUid: string | null;
  effectiveQuantity: number | null;
  excluded: boolean;
  patch: OcrCellPatch | null;
  selectionSource: OcrCellSelectionSource | null;
  candidateScore: number | null;
};

/**
 * Why a cell's value is not applied. `unresolved_uid`: its UID is not decided.
 * `outvoted`: its UID is decided with another quantity.
 */
export type OcrReviewOmissionReason =
  | "unresolved_item"
  | "unresolved_quantity"
  | "excluded"
  | "unresolved_uid"
  | "outvoted";

export type OcrReviewOmittedCell = OcrCellAddress & {
  imageUid: string;
  filename: string;
  reason: OcrReviewOmissionReason;
  unresolvedUid?: string;
};

export type OcrUnresolvedUidReason = "split_within_image" | "no_majority" | "user_quantity_conflict";

/** One value read for an undecided UID, with the number of images (identical content counted once) that read it. */
export type OcrUidReading = { quantity: number; images: number };

export type OcrUnresolvedUid = {
  itemUid: string;
  reason: OcrUnresolvedUidReason;
  /** The values read, most-read first, so the user can pick one. */
  readings: OcrUidReading[];
};

export type OcrReviewSafeEntry = {
  itemUid: string;
  quantity: number;
  currentQuantity: number;
  changed: boolean;
  cells: OcrCellAddress[];
  selectionSource: OcrCellSelectionSource;
  candidateScore: number | null;
  reviewReasons: string[];
  quantityExact: boolean;
  /** The quantities behind the decision: one value per vote (or per user-set value). */
  observedQuantities: number[];
  sourceImages: string[];
  imageUids: string[];
};

export type OcrInventoryReviewEvaluation = {
  safeEntries: OcrReviewSafeEntry[];
  changedEntries: OcrReviewSafeEntry[];
  unchangedEntries: OcrReviewSafeEntry[];
  omittedCells: OcrReviewOmittedCell[];
  unresolvedUids: OcrUnresolvedUid[];
  /** UIDs seen only in cells whose quantity was not read: applied only once the user enters a quantity. */
  unreadUids: string[];
};

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as RawRecord) : null;
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asSafeQuantity(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseBoundingBox(value: unknown): OcrReviewBoundingBox | null {
  const record = asRecord(value);
  if (!record) return null;
  const x = asFiniteNumber(record.x);
  const y = asFiniteNumber(record.y);
  const width = asFiniteNumber(record.width);
  const height = asFiniteNumber(record.height);
  if (x === null || y === null || width === null || height === null || width < 0 || height < 0) return null;
  return { x, y, width, height };
}

function parseCandidates(value: unknown): OcrReviewCandidate[] {
  if (!Array.isArray(value)) return [];
  const candidates: OcrReviewCandidate[] = [];
  const seen = new Set<string>();
  for (const candidateValue of value.slice(0, OCR_CANDIDATE_SELECTION_LIMIT)) {
    const candidate = asRecord(candidateValue);
    const uid = asNonEmptyString(candidate?.uid);
    if (!uid || seen.has(uid)) continue;
    const score = asFiniteNumber(candidate?.score);
    candidates.push({ uid, score });
    seen.add(uid);
  }
  return candidates;
}

function parseReasons(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((reason): reason is string => typeof reason === "string" && reason.trim().length > 0);
}

function parseCell(
  image: RawRecord,
  imageIndex: number,
  position: number,
  imageRow: OcrReviewImageRow,
): OcrInventoryReviewCell | null {
  const observation = asRecord(Array.isArray(image.observations) ? image.observations[position] : null);
  if (!observation) return null;

  const itemUid = asNonEmptyString(observation.resource_uid);
  const quantity = asSafeQuantity(observation.quantity);
  const quantityExact = observation.quantity_exact === true;
  const quantityKnown = quantity !== null;
  const observedQuantities = Array.isArray(observation.observed_quantities)
    ? observation.observed_quantities.filter((value): value is number => asSafeQuantity(value) !== null)
    : quantity === null
      ? []
      : [quantity];
  const status: OcrReviewCellStatus =
    itemUid === null ? "unrecognized" : quantityKnown ? "recognized" : "quantity_failure";
  const observationId = asNonEmptyString(observation.observation_id);
  const width = asSafeQuantity(image.width);
  const height = asSafeQuantity(image.height);
  const reasons = parseReasons(observation.reasons);

  return {
    imageIndex,
    position,
    imageUid: imageRow.uid,
    filename: imageRow.filename,
    imageContentKey: imageRow.inputSha256,
    width,
    height,
    bbox: parseBoundingBox(observation.bbox),
    status,
    itemUid,
    quantity,
    quantityExact,
    quantityKnown,
    observedQuantities,
    candidates: parseCandidates(observation.candidates),
    reasons,
    observationId,
  };
}

/**
 * Build the only safe cell mapping we can make from a stored OCR result.
 *
 * The worker's result contains succeeded images only. The database image rows contain
 * every upload, so the result index is intentionally mapped to the succeeded rows in
 * their database order. Filenames are checked as a consistency assertion; they are
 * never used as an identity key.
 */
export function buildOcrInventoryReview(result: unknown, imageRows: OcrReviewImageRow[]): OcrInventoryReview {
  const resultRecord = asRecord(result);
  const resultImages = resultRecord?.images;
  const succeededRows = imageRows.filter((image) => image.status === "succeeded");
  if (!Array.isArray(resultImages) || resultImages.length === 0 || resultImages.length !== succeededRows.length) {
    return { reviewMode: "unavailable", cells: [], reason: "result_image_mapping_unusable" };
  }

  const cells: OcrInventoryReviewCell[] = [];
  for (const [imageIndex, imageValue] of resultImages.entries()) {
    const image = asRecord(imageValue);
    const imageRow = succeededRows[imageIndex];
    const filename = asNonEmptyString(image?.filename);
    if (!image || !imageRow || filename === null || filename !== imageRow.filename) {
      return { reviewMode: "unavailable", cells: [], reason: "result_image_mapping_unusable" };
    }
    if (!Array.isArray(image.observations)) {
      return { reviewMode: "unavailable", cells: [], reason: "raw_observations_unusable" };
    }
    for (const [position] of image.observations.entries()) {
      const cell = parseCell(image, imageIndex, position, imageRow);
      if (!cell) return { reviewMode: "unavailable", cells: [], reason: "raw_observations_unusable" };
      cells.push(cell);
    }
  }

  return { reviewMode: "cells", cells, reason: null };
}

/**
 * The cells of one stored image result, for a screen share's progress list while it is capturing. Null when the result
 * cannot be read. `imageIndex` is 0; the caller numbers the frames.
 */
export function buildOcrInventoryImageCells(
  result: unknown,
  imageRow: OcrReviewImageRow,
): OcrInventoryReviewCell[] | null {
  const image = asRecord(result);
  if (!image || !Array.isArray(image.observations)) return null;
  const cells: OcrInventoryReviewCell[] = [];
  for (const [position] of image.observations.entries()) {
    const cell = parseCell(image, 0, position, imageRow);
    if (!cell) return null;
    cells.push(cell);
  }
  return cells;
}

export function getOcrReviewCell(review: OcrInventoryReview, address: OcrCellAddress): OcrInventoryReviewCell | null {
  if (review.reviewMode !== "cells") return null;
  return (
    review.cells.find((cell) => cell.imageIndex === address.imageIndex && cell.position === address.position) ?? null
  );
}

export function getOcrReviewCellByPatchAddress(
  review: OcrInventoryReview,
  address: OcrCellPatchAddress,
): OcrInventoryReviewCell | null {
  if (review.reviewMode !== "cells") return null;
  return review.cells.find((cell) => cell.imageUid === address.imageUid && cell.position === address.position) ?? null;
}

export function parseOcrCellPatches(value: unknown): OcrCellPatch[] {
  const rawPatches = Array.isArray(value) ? value : asRecord(value)?.cells;
  if (!Array.isArray(rawPatches)) throw new Error("cells must be an array");
  const addresses = new Set<string>();
  return rawPatches.map((patchValue) => {
    const patch = asRecord(patchValue);
    if (!patch) throw new Error("cell patch must be an object");
    const imageUid = asNonEmptyString(patch.imageUid);
    const position = patch.position;
    if (imageUid === null) throw new Error("imageUid must be a non-empty string");
    if (!Number.isSafeInteger(position) || (position as number) < 0) throw new Error("position must be safe integer");
    const addressKey = `${imageUid}:${position}`;
    if (addresses.has(addressKey)) throw new Error("duplicate cell patch");
    addresses.add(addressKey);

    const itemUidValue = patch.itemUid;
    if (itemUidValue !== undefined && (typeof itemUidValue !== "string" || !itemUidValue.trim())) {
      throw new Error("itemUid must be a non-empty string");
    }
    const quantityValue = patch.quantity;
    if (quantityValue !== undefined && (!Number.isSafeInteger(quantityValue) || (quantityValue as number) < 0)) {
      throw new Error("quantity must be a non-negative safe integer");
    }
    const excludedValue = patch.excluded;
    if (excludedValue !== undefined && typeof excludedValue !== "boolean") {
      throw new Error("excluded must be boolean");
    }
    if (excludedValue === true && (itemUidValue !== undefined || quantityValue !== undefined)) {
      throw new Error("excluded cells cannot contain itemUid or quantity");
    }

    return {
      imageUid,
      position: position as number,
      ...(itemUidValue === undefined ? {} : { itemUid: (itemUidValue as string).trim() }),
      ...(quantityValue === undefined ? {} : { quantity: quantityValue as number }),
      ...(excludedValue === undefined ? {} : { excluded: excludedValue }),
    };
  });
}

export function parseOcrInventoryCellApplyRequest(value: unknown): OcrInventoryCellApplyRequest {
  const record = asRecord(value);
  if (!record || !Number.isSafeInteger(record.resultGeneration) || (record.resultGeneration as number) < 1) {
    throw new Error("resultGeneration must be a positive safe integer");
  }
  return {
    resultGeneration: record.resultGeneration as number,
    cells: parseOcrCellPatches(record.cells),
  };
}

export function applyOcrCellPatches(review: OcrInventoryReview, patches: OcrCellPatch[]): OcrEffectiveCell[] {
  if (review.reviewMode !== "cells") throw new Error("cell review is unavailable");
  const patchByAddress = new Map(patches.map((patch) => [patchAddressKey(patch), patch]));
  return review.cells.map((cell) => {
    const patch = patchByAddress.get(patchAddressKey(cell)) ?? null;
    const excluded = patch?.excluded === true;
    const effectiveItemUid = patch?.itemUid ?? cell.itemUid;
    const effectiveQuantity = patch?.quantity ?? cell.quantity;
    const selection = resolveSelectionSource(cell, patch);
    return {
      ...cell,
      effectiveItemUid,
      effectiveQuantity,
      excluded,
      patch,
      selectionSource: selection.selectionSource,
      candidateScore: selection.candidateScore,
    };
  });
}

function resolveSelectionSource(
  cell: OcrInventoryReviewCell,
  patch: OcrCellPatch | null,
): { selectionSource: OcrCellSelectionSource | null; candidateScore: number | null } {
  if (!patch?.itemUid) {
    return cell.itemUid
      ? { selectionSource: "stored_recognition", candidateScore: null }
      : { selectionSource: null, candidateScore: null };
  }
  if (patch.itemUid === cell.itemUid) {
    return { selectionSource: "stored_recognition", candidateScore: null };
  }
  const candidate = cell.candidates.find(({ uid }) => uid === patch.itemUid);
  return candidate
    ? { selectionSource: "ocr_candidate", candidateScore: candidate.score }
    : { selectionSource: "catalog_search", candidateScore: null };
}

function patchAddressKey(cell: OcrCellPatchAddress): string {
  return `${cell.imageUid}:${cell.position}`;
}

function omitCell(
  cell: OcrEffectiveCell,
  reason: OcrReviewOmissionReason,
  unresolvedUid?: string,
): OcrReviewOmittedCell {
  return {
    imageIndex: cell.imageIndex,
    position: cell.position,
    imageUid: cell.imageUid,
    filename: cell.filename,
    reason,
    ...(unresolvedUid ? { unresolvedUid } : {}),
  };
}

type UidDecision =
  | { kind: "decided"; quantity: number; winners: OcrEffectiveCell[]; userSet: boolean; observedQuantities: number[] }
  | { kind: "unresolved"; reason: OcrUnresolvedUidReason; readings: OcrUidReading[] }
  | { kind: "no_quantity" };

/** The values the given cells read, each with the number of distinct image contents that read it. */
function readingsOf(cells: OcrEffectiveCell[]): OcrUidReading[] {
  const imagesByQuantity = new Map<number, Set<string>>();
  for (const cell of cells) {
    if (cell.effectiveQuantity === null) continue;
    const images = imagesByQuantity.get(cell.effectiveQuantity) ?? new Set<string>();
    images.add(cell.imageContentKey);
    imagesByQuantity.set(cell.effectiveQuantity, images);
  }
  return [...imagesByQuantity.entries()]
    .map(([quantity, images]) => ({ quantity, images: images.size }))
    .sort((left, right) => right.images - left.images || left.quantity - right.quantity);
}

/** Group cells by image content: images with identical content count as one image. */
function groupByImageContent(cells: OcrEffectiveCell[]): OcrEffectiveCell[][] {
  const groups = new Map<string, OcrEffectiveCell[]>();
  for (const cell of cells) groups.set(cell.imageContentKey, [...(groups.get(cell.imageContentKey) ?? []), cell]);
  return [...groups.values()];
}

/**
 * Decide one UID from its included cells.
 *
 * A quantity the user set on any cell decides; different user-set values leave the
 * UID unresolved. Otherwise each image (identical content counted once) casts one
 * vote with the quantity it shows; an image showing the UID with different
 * quantities leaves it unresolved, and a value needs strictly more than half of the
 * votes. Cells without a quantity do not vote.
 */
function decideUid(cells: OcrEffectiveCell[]): UidDecision {
  const userSetCells = cells.filter((cell) => cell.patch?.quantity !== undefined);
  if (userSetCells.length > 0) {
    const values = [...new Set(userSetCells.map((cell) => cell.effectiveQuantity as number))];
    if (values.length > 1) return { kind: "unresolved", reason: "user_quantity_conflict", readings: readingsOf(userSetCells) };
    const [quantity] = values;
    return {
      kind: "decided",
      quantity,
      winners: cells.filter((cell) => cell.effectiveQuantity === quantity),
      userSet: true,
      observedQuantities: [quantity],
    };
  }

  const votingCells = cells.filter((cell) => cell.effectiveQuantity !== null);
  if (votingCells.length === 0) return { kind: "no_quantity" };
  const votes: number[] = [];
  for (const imageCells of groupByImageContent(votingCells)) {
    const values = new Set(imageCells.map((cell) => cell.effectiveQuantity as number));
    if (values.size > 1) return { kind: "unresolved", reason: "split_within_image", readings: readingsOf(votingCells) };
    votes.push(imageCells[0].effectiveQuantity as number);
  }
  const voteCounts = new Map<number, number>();
  for (const vote of votes) voteCounts.set(vote, (voteCounts.get(vote) ?? 0) + 1);
  const winner = [...voteCounts.entries()].find(([, count]) => count * 2 > votes.length);
  if (!winner) return { kind: "unresolved", reason: "no_majority", readings: readingsOf(votingCells) };
  const [quantity] = winner;
  return {
    kind: "decided",
    quantity,
    winners: votingCells.filter((cell) => cell.effectiveQuantity === quantity),
    userSet: false,
    observedQuantities: votes.sort((left, right) => left - right),
  };
}

function aggregateSelectionSource(cells: OcrEffectiveCell[]): OcrCellSelectionSource {
  const sources = new Set(cells.map((cell) => cell.selectionSource));
  if (sources.has("catalog_search")) return "catalog_search";
  if (sources.has("ocr_candidate")) return "ocr_candidate";
  return "stored_recognition";
}

/**
 * Evaluate the complete effective raw-cell set: cells are merged by UID, never by
 * position. Each UID is decided by `decideUid`; an undecided UID is not applied.
 */
export function evaluateOcrInventoryReview(
  review: OcrInventoryReview,
  patches: OcrCellPatch[],
  catalogUids: ReadonlySet<string>,
  currentQuantities: Record<string, number>,
): OcrInventoryReviewEvaluation {
  const effectiveCells = applyOcrCellPatches(review, patches);
  const omittedCells: OcrReviewOmittedCell[] = [];
  const includedByUid = new Map<string, OcrEffectiveCell[]>();

  for (const cell of effectiveCells) {
    if (cell.excluded) {
      omittedCells.push(omitCell(cell, "excluded"));
      continue;
    }
    if (!cell.effectiveItemUid || !catalogUids.has(cell.effectiveItemUid)) {
      omittedCells.push(omitCell(cell, "unresolved_item"));
      continue;
    }
    includedByUid.set(cell.effectiveItemUid, [...(includedByUid.get(cell.effectiveItemUid) ?? []), cell]);
  }

  const unresolvedUids: OcrUnresolvedUid[] = [];
  const unreadUids: string[] = [];
  const safeEntries: OcrReviewSafeEntry[] = [];
  for (const [itemUid, cells] of includedByUid) {
    const decision = decideUid(cells);
    if (decision.kind === "unresolved") {
      unresolvedUids.push({ itemUid, reason: decision.reason, readings: decision.readings });
      for (const cell of cells) {
        omittedCells.push(
          cell.effectiveQuantity === null
            ? omitCell(cell, "unresolved_quantity")
            : omitCell(cell, "unresolved_uid", itemUid),
        );
      }
      continue;
    }
    if (decision.kind === "no_quantity") {
      unreadUids.push(itemUid);
      for (const cell of cells) omittedCells.push(omitCell(cell, "unresolved_quantity"));
      continue;
    }

    const winners = new Set(decision.winners);
    for (const cell of cells) {
      if (winners.has(cell)) continue;
      omittedCells.push(omitCell(cell, cell.effectiveQuantity === null ? "unresolved_quantity" : "outvoted"));
    }
    const manuallyEnteredQuantity =
      decision.userSet &&
      decision.winners.some(
        (cell) =>
          cell.patch?.quantity !== undefined &&
          (cell.patch.quantity !== cell.quantity || !cell.quantityKnown || cell.status === "quantity_failure"),
      );
    const quantityExact =
      !manuallyEnteredQuantity && decision.winners.some((cell) => cell.quantityKnown && cell.quantityExact);
    const selectionSource = aggregateSelectionSource(decision.winners);
    const candidateScores = decision.winners.flatMap((cell) =>
      cell.candidateScore === null ? [] : [cell.candidateScore],
    );
    const currentQuantity = currentQuantities[itemUid] ?? 0;
    safeEntries.push({
      itemUid,
      quantity: decision.quantity,
      currentQuantity,
      changed: decision.quantity !== currentQuantity,
      cells: decision.winners.map((cell) => ({ imageIndex: cell.imageIndex, position: cell.position })),
      selectionSource,
      candidateScore: candidateScores.length > 0 ? Math.min(...candidateScores) : null,
      reviewReasons: [
        ...(selectionSource === "catalog_search" ? ["resource_selected_manually"] : []),
        ...(manuallyEnteredQuantity ? ["quantity_entered_manually"] : []),
        ...(!manuallyEnteredQuantity && !quantityExact ? ["quantity_approximate"] : []),
      ],
      quantityExact,
      observedQuantities: decision.observedQuantities,
      sourceImages: [...new Set(decision.winners.map((cell) => cell.filename))],
      imageUids: [...new Set(decision.winners.map((cell) => cell.imageUid))],
    });
  }

  unresolvedUids.sort((left, right) => left.itemUid.localeCompare(right.itemUid));
  unreadUids.sort((left, right) => left.localeCompare(right));
  const changedEntries = safeEntries.filter((entry) => entry.changed);
  const unchangedEntries = safeEntries.filter((entry) => !entry.changed);
  return { safeEntries, changedEntries, unchangedEntries, omittedCells, unresolvedUids, unreadUids };
}

/** Normalize raw recognition and candidate identities before review, comparison, or apply. */
export function normalizeOcrInventoryReviewResourceUids(
  review: OcrInventoryReview,
  resources: OcrInventoryCatalogResource[],
): OcrInventoryReview {
  if (review.reviewMode !== "cells") return review;
  const resolveUid = buildOcrInventoryUidResolver(resources);
  return {
    ...review,
    cells: review.cells.map((cell) => ({
      ...cell,
      itemUid: cell.itemUid === null ? null : resolveUid(cell.itemUid),
      candidates: cell.candidates.map((candidate) => ({ ...candidate, uid: resolveUid(candidate.uid) })),
    })),
  };
}

/**
 * Adds the quantities the user gave per UID (a value picked for an undecided UID, a quantity typed for a UID whose
 * quantity was not read, or an edited quantity) to the cell patches. Each one becomes the quantity of the UID's first
 * included cell and of every included cell of the UID the user already set a quantity on, so the user-set quantities
 * agree and decide the UID by the rule's user-set quantity. A UID with no included cell is skipped.
 */
export function addOcrUidQuantityPatches(
  review: OcrInventoryReview,
  basePatches: OcrCellPatch[],
  quantities: Readonly<Record<string, number>>,
  catalogUids: ReadonlySet<string>,
): OcrCellPatch[] {
  if (review.reviewMode !== "cells") return basePatches;
  const patches = new Map(basePatches.map((patch) => [patchAddressKey(patch), patch]));
  // Per UID: its first included cell, then every other included cell with a user-set quantity.
  const targets = new Map<string, OcrEffectiveCell[]>();
  for (const cell of applyOcrCellPatches(review, basePatches)) {
    if (cell.excluded || !cell.effectiveItemUid || !catalogUids.has(cell.effectiveItemUid)) continue;
    const cells = targets.get(cell.effectiveItemUid);
    if (!cells) targets.set(cell.effectiveItemUid, [cell]);
    else if (cell.patch?.quantity !== undefined) cells.push(cell);
  }
  for (const [itemUid, quantity] of Object.entries(quantities)) {
    const cells = targets.get(itemUid);
    if (!cells || !Number.isSafeInteger(quantity) || quantity < 0) continue;
    for (const cell of cells) {
      const key = patchAddressKey(cell);
      patches.set(key, { ...(patches.get(key) ?? { imageUid: cell.imageUid, position: cell.position }), quantity });
    }
  }
  return [...patches.values()];
}
