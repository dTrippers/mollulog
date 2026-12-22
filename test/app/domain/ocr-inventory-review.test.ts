import { describe, expect, it } from "@jest/globals";
import {
  addOcrUidQuantityPatches,
  buildOcrInventoryReview,
  evaluateOcrInventoryReview,
  parseOcrCellPatches,
} from "../../../app/domain/ocr-inventory-review";

const imageRows = [
  { uid: "image-a", filename: "same.png", status: "failed", inputSha256: "a".repeat(64) },
  { uid: "image-b", filename: "same.png", status: "succeeded", inputSha256: "b".repeat(64) },
  { uid: "image-c", filename: "other.png", status: "succeeded", inputSha256: "c".repeat(64) },
];

type Observation = { resource_uid: string | null; quantity: number | null; quantity_exact?: boolean };

/** One image per entry; `content` names identical content (renamed copies share it). */
function reviewOf(images: Array<{ observations: Observation[]; content?: string }>) {
  const rows = images.map((image, index) => ({
    uid: `image-${index}`,
    filename: `${index}.png`,
    status: "succeeded",
    inputSha256: (image.content ?? String(index)).padEnd(64, "0"),
  }));
  return buildOcrInventoryReview(
    {
      images: images.map((image, index) => ({
        filename: `${index}.png`,
        observations: image.observations.map((observation) => ({ quantity_exact: true, ...observation })),
      })),
    },
    rows,
  );
}

const item = (quantity: number | null, quantityExact = true): Observation => ({
  resource_uid: "100",
  quantity,
  quantity_exact: quantityExact,
});

function evaluate(review: ReturnType<typeof reviewOf>, patches: unknown[] = []) {
  return evaluateOcrInventoryReview(review, parseOcrCellPatches(patches), new Set(["100", "200"]), { "100": 0 });
}

const result = {
  images: [
    {
      filename: "same.png",
      observations: [
        {
          resource_uid: "100",
          quantity: 5,
          quantity_exact: true,
          candidates: [
            { uid: "100", score: 0.99 },
            { uid: "200", score: 0.8 },
          ],
        },
      ],
    },
    {
      filename: "other.png",
      observations: [
        { resource_uid: "100", quantity: 5, quantity_exact: true, candidates: [] },
        { resource_uid: null, quantity: null, quantity_exact: false, candidates: [{ uid: "300", score: 0.7 }] },
      ],
    },
  ],
};

describe("OCR inventory cell review", () => {
  it("maps result image indexes to succeeded image UIDs, even with duplicate filenames", () => {
    const review = buildOcrInventoryReview(result, imageRows);

    expect(review.reviewMode).toBe("cells");
    expect(review.cells.map(({ imageIndex, position, imageUid }) => ({ imageIndex, position, imageUid }))).toEqual([
      { imageIndex: 0, position: 0, imageUid: "image-b" },
      { imageIndex: 1, position: 0, imageUid: "image-c" },
      { imageIndex: 1, position: 1, imageUid: "image-c" },
    ]);
  });

  it("returns an unavailable review when a result filename does not match its succeeded row", () => {
    const review = buildOcrInventoryReview(
      { ...result, images: [{ ...result.images[0], filename: "wrong.png" }, result.images[1]] },
      imageRows,
    );

    expect(review).toEqual({ reviewMode: "unavailable", cells: [], reason: "result_image_mapping_unusable" });
  });

  it("applies a UID whose observations agree across images", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(5)] }, { observations: [item(5)] }]));

    expect(evaluation.unresolvedUids).toEqual([]);
    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({
        itemUid: "100",
        quantity: 5,
        quantityExact: true,
        observedQuantities: [5, 5],
        selectionSource: "stored_recognition",
        cells: [
          { imageIndex: 0, position: 0 },
          { imageIndex: 1, position: 0 },
        ],
      }),
    ]);
    expect(evaluation.omittedCells).toEqual([]);
  });

  it("does not let cells without a UID or excluded cells vote", () => {
    const evaluation = evaluate(
      reviewOf([
        { observations: [item(5), { resource_uid: null, quantity: 9 }] },
        { observations: [item(6)] },
        { observations: [item(6)] },
      ]),
      [{ imageUid: "image-0", position: 0, excluded: true }],
    );

    expect(evaluation.changedEntries).toEqual([expect.objectContaining({ itemUid: "100", quantity: 6 })]);
    expect(evaluation.omittedCells.map(({ reason }) => reason).sort()).toEqual(["excluded", "unresolved_item"]);
  });

  it("keeps a UID seen without a readable quantity out of the vote and reports it", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(null)] }, { observations: [item(5)] }]));

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ itemUid: "100", quantity: 5, observedQuantities: [5] }),
    ]);
    expect(evaluation.omittedCells).toEqual([
      expect.objectContaining({ imageIndex: 0, position: 0, reason: "unresolved_quantity" }),
    ]);
  });

  it("counts renamed images with identical content once", () => {
    const evaluation = evaluate(
      reviewOf([
        { observations: [item(5)], content: "same" },
        { observations: [item(5)], content: "same" },
        { observations: [item(6)], content: "other" },
      ]),
    );

    expect(evaluation.changedEntries).toEqual([]);
    expect(evaluation.unresolvedUids).toEqual([
      {
        itemUid: "100",
        reason: "no_majority",
        readings: [
          { quantity: 5, images: 1 },
          { quantity: 6, images: 1 },
        ],
      },
    ]);
    expect(evaluation.omittedCells.filter((cell) => cell.reason === "unresolved_uid")).toHaveLength(3);
  });

  it("leaves a UID unresolved when one image shows it with different quantities", () => {
    const evaluation = evaluate(
      reviewOf([{ observations: [item(5), item(6)] }, { observations: [item(5)] }, { observations: [item(5)] }]),
    );

    expect(evaluation.changedEntries).toEqual([]);
    expect(evaluation.unresolvedUids).toEqual([
      {
        itemUid: "100",
        reason: "split_within_image",
        readings: [
          { quantity: 5, images: 3 },
          { quantity: 6, images: 1 },
        ],
      },
    ]);
  });

  it("keeps an unread cell of an unresolved UID as an unread quantity", () => {
    const evaluation = evaluate(
      reviewOf([{ observations: [item(5)] }, { observations: [item(6)] }, { observations: [item(null)] }]),
    );

    expect(evaluation.unresolvedUids).toEqual([
      {
        itemUid: "100",
        reason: "no_majority",
        readings: [
          { quantity: 5, images: 1 },
          { quantity: 6, images: 1 },
        ],
      },
    ]);
    expect(evaluation.omittedCells.map(({ imageIndex, reason }) => [imageIndex, reason])).toEqual([
      [0, "unresolved_uid"],
      [1, "unresolved_uid"],
      [2, "unresolved_quantity"],
    ]);
    expect(evaluation.omittedCells[2]).not.toHaveProperty("unresolvedUid");
  });

  it("sets a UID quantity on every cell the user set, so a manual conflict is resolved by one value", () => {
    const review = reviewOf([{ observations: [item(5)] }, { observations: [item(6)] }, { observations: [item(5)] }]);
    const conflict = parseOcrCellPatches([
      { imageUid: "image-1", position: 0, quantity: 10 },
      { imageUid: "image-2", position: 0, quantity: 20 },
    ]);
    expect(evaluate(review, conflict).unresolvedUids).toEqual([
      expect.objectContaining({ itemUid: "100", reason: "user_quantity_conflict" }),
    ]);

    const patches = addOcrUidQuantityPatches(review, conflict, { "100": 10 }, new Set(["100", "200"]));

    expect(patches).toEqual(
      expect.arrayContaining([
        { imageUid: "image-0", position: 0, quantity: 10 },
        { imageUid: "image-1", position: 0, quantity: 10 },
        { imageUid: "image-2", position: 0, quantity: 10 },
      ]),
    );
    expect(patches).toHaveLength(3);
    const evaluation = evaluate(review, patches);
    expect(evaluation.unresolvedUids).toEqual([]);
    expect(evaluation.changedEntries.map(({ itemUid, quantity }) => [itemUid, quantity])).toEqual([["100", 10]]);
  });

  it("lists a UID seen only without a readable quantity as unread", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(null)] }, { observations: [item(null)] }]));

    expect(evaluation.changedEntries).toEqual([]);
    expect(evaluation.unresolvedUids).toEqual([]);
    expect(evaluation.unreadUids).toEqual(["100"]);
  });

  it("does not list a UID with any readable quantity as unread", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(null)] }, { observations: [item(5)] }]));

    expect(evaluation.unreadUids).toEqual([]);
  });

  it("treats an approximate and an exact reading of one value as the same vote value", () => {
    const evaluation = evaluate(
      reviewOf([{ observations: [item(20_000, false)] }, { observations: [item(20_000, true)] }]),
    );

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ quantity: 20_000, quantityExact: true, reviewReasons: [] }),
    ]);
  });

  it("applies a 3-1 majority and records the outvoted cell", () => {
    const evaluation = evaluate(
      reviewOf([
        { observations: [item(5)] },
        { observations: [item(5)] },
        { observations: [item(5)] },
        { observations: [item(6)] },
      ]),
    );

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ quantity: 5, observedQuantities: [5, 5, 5, 6] }),
    ]);
    expect(evaluation.changedEntries[0].cells).toHaveLength(3);
    expect(evaluation.omittedCells).toEqual([
      expect.objectContaining({ imageIndex: 3, position: 0, reason: "outvoted" }),
    ]);
  });

  it("leaves a 2-1-1 split unresolved", () => {
    const evaluation = evaluate(
      reviewOf([
        { observations: [item(5)] },
        { observations: [item(5)] },
        { observations: [item(6)] },
        { observations: [item(7)] },
      ]),
    );

    expect(evaluation.changedEntries).toEqual([]);
    expect(evaluation.unresolvedUids).toEqual([
      {
        itemUid: "100",
        reason: "no_majority",
        readings: [
          { quantity: 5, images: 2 },
          { quantity: 6, images: 1 },
          { quantity: 7, images: 1 },
        ],
      },
    ]);
  });

  it("lets a quantity the user set decide over the votes", () => {
    const evaluation = evaluate(
      reviewOf([{ observations: [item(5)] }, { observations: [item(5)] }, { observations: [item(6)] }]),
      [{ imageUid: "image-2", position: 0, quantity: 6 }],
    );

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({
        quantity: 6,
        cells: [{ imageIndex: 2, position: 0 }],
        reviewReasons: [],
        quantityExact: true,
      }),
    ]);
    expect(evaluation.omittedCells.map(({ reason }) => reason)).toEqual(["outvoted", "outvoted"]);
  });

  it("marks a user-set quantity that differs from the reading as entered manually", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(5)] }]), [
      { imageUid: "image-0", position: 0, quantity: 8 },
    ]);

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ quantity: 8, quantityExact: false, reviewReasons: ["quantity_entered_manually"] }),
    ]);
  });

  it("leaves a UID unresolved when the user set different quantities on its cells", () => {
    const evaluation = evaluate(reviewOf([{ observations: [item(5)] }, { observations: [item(5)] }]), [
      { imageUid: "image-0", position: 0, quantity: 5 },
      { imageUid: "image-1", position: 0, quantity: 6 },
    ]);

    expect(evaluation.changedEntries).toEqual([]);
    expect(evaluation.unresolvedUids).toEqual([
      {
        itemUid: "100",
        reason: "user_quantity_conflict",
        readings: [
          { quantity: 5, images: 1 },
          { quantity: 6, images: 1 },
        ],
      },
    ]);
  });

  it("evaluates untouched safe cells when the sparse patch array is empty", () => {
    const review = buildOcrInventoryReview({ images: [result.images[0]] }, [imageRows[1]]);
    const evaluation = evaluateOcrInventoryReview(review, [], new Set(["100"]), { "100": 0 });

    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ itemUid: "100", quantity: 5, currentQuantity: 0 }),
    ]);
    expect(evaluation.omittedCells).toEqual([]);
  });

  it("keeps an approximate non-null quantity resolvable", () => {
    const review = buildOcrInventoryReview(
      { images: [{ filename: "compact.png", observations: [{ resource_uid: "100", quantity: 20_000 }] }] },
      [{ uid: "compact-image", filename: "compact.png", status: "succeeded", inputSha256: "d".repeat(64) }],
    );

    expect(review.reviewMode).toBe("cells");
    expect(review.cells[0]).toEqual(expect.objectContaining({ quantity: 20_000, quantityExact: false }));
    const evaluation = evaluateOcrInventoryReview(review, [], new Set(["100"]), { "100": 0 });
    expect(evaluation.changedEntries).toEqual([
      expect.objectContaining({ itemUid: "100", quantity: 20_000, quantityExact: false }),
    ]);
    expect(evaluation.omittedCells).toEqual([]);
  });

  it("rejects duplicate addresses and unsafe quantities", () => {
    expect(() =>
      parseOcrCellPatches([
        { imageUid: "image-0", position: 0, quantity: 1 },
        { imageUid: "image-0", position: 0, quantity: 2 },
      ]),
    ).toThrow();
    expect(() =>
      parseOcrCellPatches([{ imageUid: "image-0", position: 0, quantity: Number.MAX_SAFE_INTEGER + 1 }]),
    ).toThrow();
    expect(() => parseOcrCellPatches([{ imageUid: "image-0", position: 0, excluded: true, quantity: 1 }])).toThrow();
  });
});
