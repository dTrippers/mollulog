import { describe, expect, it } from "@jest/globals";
import {
  buildStudentRelationshipStories,
  getRelationshipStoryUnlockState,
  type RelationshipStoryRow,
  RelationshipStoryTitleMissingError,
} from "~/domain/student-relationship-stories";

const ranks = [2, 5, 10, 15, 20, 25, 30];

function row(episode: number, overrides: Partial<RelationshipStoryRow> = {}): RelationshipStoryRow {
  return {
    uid: `jp-${episode}`,
    episode,
    favorRank: ranks[episode - 1],
    pyroxeneAmount: episode === 5 ? 0 : 40,
    memoryLobby: episode === 3,
    title: `${episode}화 제목`,
    ...overrides,
  };
}

const episodes = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

describe("buildStudentRelationshipStories", () => {
  it("lists every JP episode with its values", () => {
    expect(buildStudentRelationshipStories(episodes(5).map((episode) => row(episode)))).toEqual(
      episodes(5).map((episode) => ({
        uid: `jp-${episode}`,
        episode,
        title: `${episode}화 제목`,
        favorRank: ranks[episode - 1],
        pyroxeneAmount: episode === 5 ? 0 : 40,
        memoryLobby: episode === 3,
      })),
    );
  });

  it("keeps an episode GL does not hold (예: 카린 7화) without any mark", () => {
    const stories = buildStudentRelationshipStories(episodes(7).map((episode) => row(episode)));

    expect(stories.map(({ uid }) => uid)).toEqual(episodes(7).map((episode) => `jp-${episode}`));
    expect(stories[6]).toEqual({
      uid: "jp-7",
      episode: 7,
      title: "7화 제목",
      favorRank: 30,
      pyroxeneAmount: 40,
      memoryLobby: false,
    });
  });

  it("keeps BAQL's order of the rows", () => {
    const rows = [row(1), row(2, { uid: "jp-2a" }), row(2, { uid: "jp-2b" }), row(3)];

    expect(buildStudentRelationshipStories(rows).map(({ uid }) => uid)).toEqual(["jp-1", "jp-2a", "jp-2b", "jp-3"]);
  });

  it("returns no episodes when BAQL has no rows", () => {
    expect(buildStudentRelationshipStories([])).toEqual([]);
  });

  it.each([
    ["no", null],
    ["a blank", "  "],
  ])("fails on an episode with %s Korean title instead of showing an empty one", (_, title) => {
    expect(() => buildStudentRelationshipStories([row(1), row(2, { title })])).toThrow(
      RelationshipStoryTitleMissingError,
    );
  });
});

describe("getRelationshipStoryUnlockState", () => {
  const story = { favorRank: 10 };

  it("shows only the requirement without a rank", () => {
    expect(getRelationshipStoryUnlockState(story, null)).toBe("neutral");
  });

  it("meets the requirement at and above the episode's rank", () => {
    expect(getRelationshipStoryUnlockState(story, 10)).toBe("met");
    expect(getRelationshipStoryUnlockState(story, 11)).toBe("met");
  });

  it("does not meet the requirement below the episode's rank", () => {
    expect(getRelationshipStoryUnlockState(story, 9)).toBe("unmet");
  });

  it("gives every episode, the last one included, a state once a rank is set", () => {
    const stories = buildStudentRelationshipStories(episodes(7).map((episode) => row(episode)));

    expect(stories.map((entry) => getRelationshipStoryUnlockState(entry, 20))).toEqual([
      "met",
      "met",
      "met",
      "met",
      "met",
      "unmet",
      "unmet",
    ]);
  });
});
