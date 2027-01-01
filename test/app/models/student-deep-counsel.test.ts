import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockRunQuery = jest.fn<(document: unknown, variables: unknown) => Promise<{ data?: unknown; error?: Error }>>();
jest.mock("~/lib/baql", () => ({ runQuery: mockRunQuery }));

import { getStudentDeepCounsel } from "~/models/student-deep-counsel";

const cost = { items: [], currencies: [] };
const tree = {
  steps: [{ step: 1, modifiers: [{ stat: "MAX_HP", kind: "BASE", value: 37 }], cost }],
  exSkillUnlock: null,
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("getStudentDeepCounsel", () => {
  it("reads the tree of the student", async () => {
    mockRunQuery.mockResolvedValue({ data: { student: { catalog: { deepCounsel: tree } } } });

    const result = await getStudentDeepCounsel("10010", "ko");

    expect(mockRunQuery).toHaveBeenCalledWith(expect.anything(), { uid: "10010", languages: ["en", "ja"] });
    expect(result?.steps).toEqual([{ step: 1, modifiers: [{ stat: "MAX_HP", kind: "BASE", value: 37 }], cost: [] }]);
  });

  it.each([
    ["a student whose BAQL tree is null", { student: { catalog: { deepCounsel: null } } }],
    ["a student without a catalog", { student: { catalog: null } }],
  ])("is null for %s: no data", async (_name, data) => {
    mockRunQuery.mockResolvedValue({ data });

    await expect(getStudentDeepCounsel("10010", "ko")).resolves.toBeNull();
  });

  it("throws, never null, when BAQL answers with an error such as an unknown field", async () => {
    mockRunQuery.mockResolvedValue({ error: new Error("Field 'deepCounsel' doesn't exist") });

    await expect(getStudentDeepCounsel("10010", "ko")).rejects.toThrow("deepCounsel");
  });

  it("throws when the request fails, or answers without data or without the student", async () => {
    mockRunQuery.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(getStudentDeepCounsel("10010", "ko")).rejects.toThrow("fetch failed");
    mockRunQuery.mockResolvedValueOnce({});
    await expect(getStudentDeepCounsel("10010", "ko")).rejects.toThrow("failed to fetch");
    mockRunQuery.mockResolvedValueOnce({ data: { student: null } });
    await expect(getStudentDeepCounsel("10010", "ko")).rejects.toThrow("no student");
  });

  it("throws for a tree with a stat the screen does not know", async () => {
    const unknown = {
      ...tree,
      steps: [{ ...tree.steps[0], modifiers: [{ stat: "NEW_STAT", kind: "BASE", value: 1 }] }],
    };
    mockRunQuery.mockResolvedValue({ data: { student: { catalog: { deepCounsel: unknown } } } });

    await expect(getStudentDeepCounsel("10010", "ko")).rejects.toThrow("NEW_STAT");
  });
});
