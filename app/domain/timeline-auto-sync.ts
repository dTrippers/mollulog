import type { RunType, TimelineContentType } from "~/domain/timeline-content";
import type { TimelineContentNameI18n } from "~/domain/timeline-content-name-i18n";
import { isInstantAfter, toUtcIso, type UtcIsoString } from "~/lib/date-time";

/** What identifies the content a timeline row shows. Row uids are irregular, so rows are matched by this. */
export type TimelineAutoSyncContentKey = {
  contentType: TimelineContentType;
  contentUid: string;
  runType: RunType;
  occurrence: number | null;
};

/** The fields a row created for a candidate gets. */
export type TimelineAutoSyncCreateFields = {
  uid: string;
  nameI18n: TimelineContentNameI18n;
  confirmed: boolean;
};

export type TimelineAutoSyncCandidate = TimelineAutoSyncContentKey & {
  startAt: UtcIsoString;
  /** When the content itself ends at the source. Not the same as `end_at`; see `toUpdatedSchedule`. */
  contentEndAt: UtcIsoString | null;
  /** Null when the source may only update an existing row; an admin creates those rows. */
  create: TimelineAutoSyncCreateFields | null;
};

export type TimelineAutoSyncExistingRow = {
  uid: string;
  contentType: string;
  contentUid: string | null;
  runType: string;
  occurrence: number | null;
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
  endless: boolean;
};

export type TimelineAutoSyncSchedule = {
  startAt: UtcIsoString;
  endAt: UtcIsoString | null;
  endless: boolean;
};

export type TimelineAutoSyncCreate = TimelineAutoSyncContentKey & TimelineAutoSyncCreateFields & TimelineAutoSyncSchedule;

/**
 * The content key the row was found by. The write changes the row only while it still has this key, because an admin
 * may change the row between the read and the write.
 */
export type TimelineAutoSyncUpdateMatch = TimelineAutoSyncContentKey;

export type TimelineAutoSyncUpdate = TimelineAutoSyncSchedule & {
  uid: string;
  match: TimelineAutoSyncUpdateMatch;
  /** The row's schedule as read. The write changes the row only while it still has it, so an admin's edit wins. */
  readSchedule: TimelineAutoSyncSchedule;
};

/** How a source's existing rows are updated. */
export type TimelineAutoSyncUpdatePolicy = {
  /**
   * Campaigns also update a matched row that has started: BAQL lists them until they end, and a running campaign's end
   * can still change. Otherwise only rows that start after now are touched.
   */
  updateStartedRows: boolean;
  /**
   * When the source knows no end, keep the row's own end and length instead of making the row endless with no end
   * (campaigns, as before).
   */
  keepOwnEndWithoutSourceEnd: boolean;
};

export const DEFAULT_TIMELINE_AUTO_SYNC_UPDATE_POLICY: TimelineAutoSyncUpdatePolicy = {
  updateStartedRows: false,
  keepOwnEndWithoutSourceEnd: true,
};

export type TimelineAutoSyncPlan = {
  /** Whether `updates` may hold rows that have started; the write keeps the same rule. */
  updateStartedRows: boolean;
  creates: TimelineAutoSyncCreate[];
  updates: TimelineAutoSyncUpdate[];
  /** A new row's uid is taken by a row for a different content, so neither side is touched. */
  conflictUids: string[];
  /** Rows sharing one content key with another row. None of them is touched. */
  duplicateUids: string[];
  /** Future rows of this content type that the source does not list. Reported, never changed. */
  missingUids: string[];
};

export function formatTimelineAutoSyncContentKey(
  key: TimelineAutoSyncContentKey | TimelineAutoSyncExistingRow,
): string {
  return JSON.stringify([key.contentType, key.contentUid, key.runType, key.occurrence]);
}

function rowMatchKey(row: TimelineAutoSyncExistingRow) {
  return row.contentUid === null ? null : formatTimelineAutoSyncContentKey(row);
}

function toCreatedSchedule(candidate: TimelineAutoSyncCandidate): TimelineAutoSyncSchedule {
  return { startAt: candidate.startAt, endAt: candidate.contentEndAt, endless: candidate.contentEndAt === null };
}

/** Moves the row to the new start and keeps its own length and `endless`. */
function toShiftedSchedule(candidate: TimelineAutoSyncCandidate, existing: TimelineAutoSyncExistingRow) {
  if (existing.endAt === null) return { startAt: candidate.startAt, endAt: null, endless: existing.endless };

  const shiftMs = Date.parse(candidate.startAt) - Date.parse(existing.startAt);
  return {
    startAt: candidate.startAt,
    endAt: toUtcIso(Date.parse(existing.endAt) + shiftMs),
    endless: existing.endless,
  };
}

/**
 * `end_at` means the content's end only on a non-endless row. An endless row's `end_at` is when it leaves the
 * timeline, which the source knows nothing about, so it keeps its exposure length and moves with the start. Under
 * `keepOwnEndWithoutSourceEnd`, a source that knows no end never clears the row's own end either.
 */
function toUpdatedSchedule(
  candidate: TimelineAutoSyncCandidate,
  existing: TimelineAutoSyncExistingRow,
  policy: TimelineAutoSyncUpdatePolicy,
): TimelineAutoSyncSchedule {
  const keepOwnEnd = candidate.contentEndAt === null && policy.keepOwnEndWithoutSourceEnd;
  if (keepOwnEnd || existing.endless) {
    return toShiftedSchedule(candidate, existing);
  }
  return toCreatedSchedule(candidate);
}

function isSameInstant(a: UtcIsoString | null, b: UtcIsoString | null): boolean {
  if (a === null || b === null) return a === b;
  return Date.parse(a) === Date.parse(b);
}

function isSameSchedule(existing: TimelineAutoSyncExistingRow, schedule: TimelineAutoSyncSchedule): boolean {
  return (
    isSameInstant(existing.startAt, schedule.startAt) &&
    isSameInstant(existing.endAt, schedule.endAt) &&
    existing.endless === schedule.endless
  );
}

function updateMatch(candidate: TimelineAutoSyncCandidate): TimelineAutoSyncUpdateMatch {
  const { contentType, contentUid, runType, occurrence } = candidate;
  return { contentType, contentUid, runType, occurrence };
}

/**
 * Plans the writes for one content type. `existingRows` holds every row of the type, whatever its period, plus the
 * rows holding the uids of rows the candidates would create. Only rows starting after `now` are changed, unless the
 * policy also updates started rows. Which candidates may create a row is the source's choice (`create`).
 */
export function planTimelineAutoSync(
  contentType: TimelineContentType,
  candidates: readonly TimelineAutoSyncCandidate[],
  existingRows: readonly TimelineAutoSyncExistingRow[],
  now: UtcIsoString,
  policy: TimelineAutoSyncUpdatePolicy = DEFAULT_TIMELINE_AUTO_SYNC_UPDATE_POLICY,
): TimelineAutoSyncPlan {
  const isFuture = (row: TimelineAutoSyncExistingRow) => isInstantAfter(row.startAt, now);
  const isUpdatable = (row: TimelineAutoSyncExistingRow) => policy.updateStartedRows || isFuture(row);

  const rowsOfType = existingRows.filter((row) => row.contentType === contentType);
  const rowsByKey = new Map<string, TimelineAutoSyncExistingRow[]>();
  for (const row of rowsOfType) {
    const key = rowMatchKey(row);
    if (key !== null) rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), row]);
  }
  const existingUids = new Set(existingRows.map((row) => row.uid));
  const candidateKeys = new Set<string>();
  const plan: TimelineAutoSyncPlan = {
    updateStartedRows: policy.updateStartedRows,
    creates: [],
    updates: [],
    conflictUids: [],
    duplicateUids: [],
    missingUids: [],
  };

  for (const candidate of candidates) {
    const key = formatTimelineAutoSyncContentKey(candidate);
    candidateKeys.add(key);
    const matches = rowsByKey.get(key) ?? [];

    if (matches.length > 1) {
      if (matches.some(isUpdatable)) plan.duplicateUids.push(...matches.map((row) => row.uid));
      continue;
    }

    const [existing] = matches;
    if (existing) {
      // Past and ongoing rows are history unless the source's policy says otherwise.
      if (!isUpdatable(existing)) continue;

      const schedule = toUpdatedSchedule(candidate, existing, policy);
      if (!isSameSchedule(existing, schedule)) {
        plan.updates.push({
          uid: existing.uid,
          ...schedule,
          match: updateMatch(candidate),
          readSchedule: { startAt: existing.startAt, endAt: existing.endAt, endless: existing.endless },
        });
      }
      continue;
    }

    if (!candidate.create) continue;
    if (existingUids.has(candidate.create.uid)) {
      plan.conflictUids.push(candidate.create.uid);
      continue;
    }
    existingUids.add(candidate.create.uid);
    plan.creates.push({
      contentType: candidate.contentType,
      contentUid: candidate.contentUid,
      runType: candidate.runType,
      occurrence: candidate.occurrence,
      ...candidate.create,
      ...toCreatedSchedule(candidate),
    });
  }

  for (const row of rowsOfType) {
    const key = rowMatchKey(row);
    if (key !== null && isFuture(row) && !candidateKeys.has(key)) {
      plan.missingUids.push(row.uid);
    }
  }

  return plan;
}
