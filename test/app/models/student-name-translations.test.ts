import { describe, expect, it, jest } from "@jest/globals";
import { getEnglishStudentNames } from "~/models/student-name-translations.server";

const mockQuery = jest.fn<(text: string, params: unknown[]) => Promise<{ rows: unknown[] }>>();
jest.mock("~/lib/postgres.server", () => ({
  withPostgresClient: (_env: Env, run: (client: unknown) => unknown) => run({ query: mockQuery }),
}));

const env = {} as Env;

describe("English student names", () => {
  it("gives the names by uid, and throws when a later read fails", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        { entity_type: "student", entity_uid: "student-a", value: "Hifumi (Racing)" },
        { entity_type: "student_club", entity_uid: "club-a", value: "Gardening Club" },
      ],
    });
    await expect(getEnglishStudentNames(env)).resolves.toEqual({
      students: new Map([["student-a", "Hifumi (Racing)"]]),
      clubs: new Map([["club-a", "Gardening Club"]]),
    });
    expect(mockQuery.mock.calls[0][1]).toEqual(["en"]);

    mockQuery.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(getEnglishStudentNames(env)).rejects.toThrow("database unavailable");
  });
});
