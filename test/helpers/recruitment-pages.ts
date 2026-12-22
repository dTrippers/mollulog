import type { ForecastPeriodRow, RecruitmentGroupRow } from "@dtrippers/mollulog-sdk";
import { withNonPickupStudents } from "~/domain/non-pickup-students";
import type { RecruitmentGroup, RecruitmentPoolStudent, ShownRecruitment } from "~/models/recruitment";
import type { PageRecruitment, PageRecruitmentPeriod } from "~/models/recruitment-pages.server";
import type { TimelineContent } from "~/models/timeline-content";

/** What a fake `readPageRecruitments` gives each page besides the BAQL group of its confirmed link row. */
export type FakeRecruitmentPages = {
  /** The "픽업 외 모집 가능" list of a page's link row, by `content:group`, else null. */
  lists?: Record<string, string[] | null>;
  /** BAQL's students that the lists name. */
  poolStudents?: () => Promise<readonly RecruitmentPoolStudent[]> | readonly RecruitmentPoolStudent[];
  /** Further periods (forecast parts or confirmed groups) by timeline content uid, after the link group. */
  periods?: Record<string, PageRecruitmentPeriod[]>;
  /** The students each page's run hands out, by timeline content uid. */
  handedOut?: Record<string, ShownRecruitment[]>;
};

/**
 * A stand-in for `readPageRecruitments` for readers' tests: a page's link group (without BAQL's `given` rows, with
 * the page's list), then `periods`, and `handedOut`. The rule itself is tested in `recruitment-pages.server.test.ts`.
 */
export function fakeReadPageRecruitments(spec: FakeRecruitmentPages = {}) {
  return async (
    _env: unknown,
    contents: readonly TimelineContent[],
    confirmedGroups: ReadonlyMap<string, RecruitmentGroup>,
  ): Promise<Map<string, PageRecruitment>> => {
    const students = new Map((await (spec.poolStudents?.() ?? [])).map((student) => [student.uid, student]));
    return new Map(
      contents.map((content) => {
        const group = content.recruitmentGroupUid ? confirmedGroups.get(content.recruitmentGroupUid) : undefined;
        const periods: PageRecruitmentPeriod[] = [
          ...(group
            ? [
                {
                  kind: "group" as const,
                  group: withNonPickupStudents(
                    { ...group, recruitments: group.recruitments.filter((r) => r.recruitmentType !== "given") },
                    spec.lists?.[`${content.uid}:${group.uid}`] ?? null,
                    students,
                  ),
                },
              ]
            : []),
          ...(spec.periods?.[content.uid] ?? []),
        ];
        return [
          content.uid,
          { timelineContentUid: content.uid, periods, handedOut: spec.handedOut?.[content.uid] ?? [] },
        ];
      }),
    );
  };
}

/**
 * An implementation of `getPostgresRecruitmentGroupRows` with one confirmed row per `[timeline content, group]` pair, in
 * order, with `nonPickupStudentUids` from `lists` (by `content:group`, else null), and `forecastPeriods` after them.
 */
export function recruitmentRowsFor(
  links: ReadonlyArray<readonly [string, string]>,
  lists: Record<string, string[] | null> = {},
  forecastPeriods: ForecastPeriodRow[] = [],
): () => Promise<RecruitmentGroupRow[]> {
  return async () => [
    ...links.map(
      ([timelineContentUid, recruitmentGroupUid], index): RecruitmentGroupRow => ({
        kind: "confirmed",
        id: index + 1,
        timelineContentUid,
        recruitmentGroupUid,
        studentUids: null,
        nonPickupStudentUids: lists[`${timelineContentUid}:${recruitmentGroupUid}`] ?? null,
      }),
    ),
    ...forecastPeriods,
  ];
}

/**
 * Fakes for reading a group's pages: one confirmed link row per content of `contents` that names a group in
 * `recruitmentGroupUid` (for `getPostgresRecruitmentGroupRows`), and the contents by uid (for `getTimelineContentsByUids`).
 */
export function linkedPages(contents: ReadonlyArray<Pick<TimelineContent, "uid" | "recruitmentGroupUid">>) {
  return {
    rows: recruitmentRowsFor(
      contents.flatMap((content) =>
        content.recruitmentGroupUid ? [[content.uid, content.recruitmentGroupUid] as const] : [],
      ),
    ),
    byUids: async (_env: unknown, uids: readonly string[]) => contents.filter((content) => uids.includes(content.uid)),
  };
}
