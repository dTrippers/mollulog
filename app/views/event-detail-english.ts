import { type ContentNameSegments, contentNameForMeta, contentNameText, NAME_UNAVAILABLE } from "~/domain/english-content-name";
import type { RecruitmentPoolSnapshot, SimulationStudent } from "~/domain/recruitment-simulator";
import { gameTextValue } from "~/lib/game-text";
import { getLogger } from "~/lib/observability.server";
import { createEnglishNameReader } from "~/models/english-content-namer";
import { englishStudentName } from "~/models/english-recruitment-name";
import type { ShopAvailableEvent } from "~/models/event-content";
import { getStudentDirectoryStudents } from "~/models/student-directory";
import type { TimelineContent } from "~/models/timeline-content";
import { getTimelineContentsByUids } from "~/models/timeline-content.server";

// The English pages of an event are the Korean server's pages with the game data's names in English, else in Japanese.

/** An event of the event selector. On the English site it is shown by `nameSegments` and found by `searchNames` too. */
export type EventPickerEvent = ShopAvailableEvent & {
  nameSegments?: ContentNameSegments;
  searchNames?: string[];
};

export type EnglishEventLayout = {
  /** The name of the event of the page. */
  nameSegments: ContentNameSegments;
  events: EventPickerEvent[];
  /** Whether a name could not be read. */
  unavailable: boolean;
};

function logFailure(env: Env, ctx: ExecutionContext | undefined, error: unknown, source: string) {
  getLogger(env, ctx, { view: "event_detail_english" }).error("Failed to load English names", error, { source });
}

/** The name of every student and the English, Japanese and family names it is searched by, by uid. */
async function readStudentNames(env: Env) {
  const students = await getStudentDirectoryStudents(env, true, "en");
  return {
    names: new Map(students.map(({ uid, name }) => [uid, name])),
    searchNames: new Map(
      students.map(({ uid, name, familyName, altNames }) => [
        uid,
        [gameTextValue(name), familyName, ...altNames].filter((value): value is string => Boolean(value)),
      ]),
    ),
  };
}

/** The names the layout of an event page shows: the event's own and those of the selector's events. */
export async function readEnglishEventLayout(
  env: Env,
  eventUid: string,
  events: readonly ShopAvailableEvent[],
  ctx?: ExecutionContext,
): Promise<EnglishEventLayout> {
  const names = createEnglishNameReader(env);
  const uids = [...new Set([eventUid, ...events.map(({ uid }) => uid)])];
  const pickupStudents = events.some((event) => event.recruitments?.some(({ pickup }) => pickup));
  let unavailable = false;
  const [eventNames, studentNames] = await Promise.all([
    (async () => {
      const rows = await getTimelineContentsByUids(env, uids, { ctx });
      const [name, gameData] = await Promise.all([names.namer(rows), events.length > 0 ? names.timeline() : null]);
      const japaneseNames = new Map(gameData?.events.map(({ uid, japaneseName }) => [uid, japaneseName]));
      return new Map(
        rows.map((row) => [
          row.uid,
          { segments: name(row), japaneseName: row.contentUid ? japaneseNames.get(row.contentUid) : null },
        ]),
      );
    })().catch((error) => {
      logFailure(env, ctx, error, "events");
      unavailable = true;
      return null;
    }),
    // Only the selector's search reads these. Without them a search by an English name finds nothing, so the page says so.
    (pickupStudents ? readStudentNames(env) : Promise.resolve(null)).catch((error) => {
      logFailure(env, ctx, error, "students");
      unavailable = true;
      return null;
    }),
  ]);
  const segmentsOf = (uid: string) => eventNames?.get(uid)?.segments ?? [NAME_UNAVAILABLE];

  return {
    nameSegments: segmentsOf(eventUid),
    events: events.map((event) => {
      const nameSegments = segmentsOf(event.uid);
      const searchNames = [
        event.name,
        eventNames?.get(event.uid)?.japaneseName,
        ...(event.recruitments ?? []).flatMap(({ pickup, student }) =>
          pickup && student ? (studentNames?.searchNames.get(student.uid) ?? []) : [],
        ),
      ].filter((value): value is string => Boolean(value));
      return { ...event, name: contentNameText(nameSegments), nameSegments, searchNames };
    }),
    unavailable,
  };
}

type OverviewRow = Pick<TimelineContent, "uid" | "contentType" | "contentUid" | "nameI18n">;

type OverviewRecruitment = { studentName: string; student: { uid: string; name: string } | null };

/**
 * The names of an event overview. A failed name read leaves the names unavailable; a failed student read leaves
 * `recruitments` null, so the page shows the recruitment as unavailable.
 */
export async function readEnglishEventOverview<Recruitment extends OverviewRecruitment>(
  env: Env,
  content: OverviewRow,
  siblings: readonly OverviewRow[],
  recruitments: readonly Recruitment[],
  ctx?: ExecutionContext,
) {
  const names = createEnglishNameReader(env);
  const [nameRow, students] = await Promise.all([
    names.namer([content, ...siblings]).catch((error) => {
      logFailure(env, ctx, error, "events");
      return null;
    }),
    recruitments.length > 0
      ? names.students().catch((error) => {
          logFailure(env, ctx, error, "students");
          return null;
        })
      : new Map<string, never>(),
  ]);
  const named = (row: OverviewRow) => {
    const nameSegments = nameRow?.(row) ?? [NAME_UNAVAILABLE];
    return { name: contentNameText(nameSegments), nameSegments };
  };

  return {
    content: named(content),
    siblings: siblings.map((sibling) => ({ uid: sibling.uid, ...named(sibling) })),
    recruitments:
      students &&
      recruitments.map((recruitment) => {
        const { studentName, studentNameLanguage } = englishStudentName(
          recruitment.student?.uid,
          recruitment.studentName,
          students,
        );
        return {
          ...recruitment,
          studentName,
          studentNameLanguage,
          student: recruitment.student ? { ...recruitment.student, name: studentName } : null,
        };
      }),
  };
}

/**
 * The names of the recruitment simulator: the event's, and every student of the pool in English, else in Japanese. A
 * student is also found by the Korean name. A failed read of the students rejects, as the read of the pool does: a
 * simulator of unnamed students is of no use. The event's name is for the title only, and is null without one.
 */
export async function readEnglishSimulator(
  env: Env,
  content: OverviewRow,
  snapshot: RecruitmentPoolSnapshot,
  ctx?: ExecutionContext,
): Promise<{ eventName: string | null; snapshot: RecruitmentPoolSnapshot }> {
  const names = createEnglishNameReader(env);
  const [nameRow, students] = await Promise.all([
    names.namer([content]).catch((error) => {
      logFailure(env, ctx, error, "events");
      return null;
    }),
    readStudentNames(env),
  ]);
  const named = <Student extends SimulationStudent>(student: Student): Student => {
    const { studentName, studentNameLanguage } = englishStudentName(
      student.uid,
      student.name,
      students.names,
    );
    return {
      ...student,
      name: studentName,
      nameLanguage: studentNameLanguage,
      searchNames: [student.name, ...(students.searchNames.get(student.uid) ?? [])],
    };
  };
  const { tier1, tier2, tier3 } = snapshot.nonPickupStudentsByTier;

  return {
    eventName: nameRow ? contentNameForMeta(nameRow(content)) : null,
    snapshot: {
      ...snapshot,
      pickupStudents: snapshot.pickupStudents.map(named),
      nonPickupStudentsByTier: { tier1: tier1.map(named), tier2: tier2.map(named), tier3: tier3.map(named) },
    },
  };
}
