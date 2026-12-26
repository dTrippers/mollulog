/**
 * When several events share one recruitment group, the pyroxene schedule lists a reward-only entry per event and
 * one merged entry under this uid that carries the group's recruitments and their cost.
 */
export function mergedRecruitmentGroupEntryUid(recruitmentGroupUid: string): string {
  return `group:${recruitmentGroupUid}`;
}

type ScheduleEntry = { kind: string; uid: string; recruitmentGroupUid?: string | null };

/**
 * The schedule entry a recruitment group's completion belongs to: the merged entry when the group is shared,
 * otherwise the group's only event.
 */
export function findRecruitmentGroupCompletionEntry<T extends ScheduleEntry>(
  contents: readonly T[],
  recruitmentGroupUid: string,
): T | undefined {
  const mergedUid = mergedRecruitmentGroupEntryUid(recruitmentGroupUid);
  return (
    contents.find((content) => content.kind === "event" && content.uid === mergedUid) ??
    contents.find((content) => content.kind === "event" && content.recruitmentGroupUid === recruitmentGroupUid)
  );
}
