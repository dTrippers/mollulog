/** A JP relationship story row as BAQL's `StudentVariant.relationshipStories(region: jp)` returns it. */
export type RelationshipStoryRow = {
  uid: string;
  episode: number;
  favorRank: number;
  pyroxeneAmount: number;
  memoryLobby: boolean;
  /** The Korean title (`title(language: ko)`). */
  title: string | null;
};

export type StudentRelationshipStory = {
  uid: string;
  episode: number;
  title: string;
  favorRank: number;
  pyroxeneAmount: number;
  memoryLobby: boolean;
};

export class RelationshipStoryTitleMissingError extends Error {
  constructor(readonly storyUid: string) {
    super(`relationship story ${storyUid} has no Korean title`);
    this.name = "RelationshipStoryTitleMissingError";
  }
}

/**
 * The episodes the student page lists: the JP rows, in BAQL's order (by episode number). A row without a Korean title
 * fails the list instead of showing an empty title.
 */
export function buildStudentRelationshipStories(rows: readonly RelationshipStoryRow[]): StudentRelationshipStory[] {
  return rows.map((row) => {
    if (row.title === null || row.title.trim() === "") {
      throw new RelationshipStoryTitleMissingError(row.uid);
    }
    return {
      uid: row.uid,
      episode: row.episode,
      title: row.title,
      favorRank: row.favorRank,
      pyroxeneAmount: row.pyroxeneAmount,
      memoryLobby: row.memoryLobby,
    };
  });
}

export type RelationshipStoryUnlockState = "neutral" | "met" | "unmet";

/** Whether the page's 인연 랭크 meets an episode's requirement; without a rank only the requirement shows. */
export function getRelationshipStoryUnlockState(
  story: Pick<StudentRelationshipStory, "favorRank">,
  bond: number | null,
): RelationshipStoryUnlockState {
  if (bond === null) return "neutral";
  return bond >= story.favorRank ? "met" : "unmet";
}
