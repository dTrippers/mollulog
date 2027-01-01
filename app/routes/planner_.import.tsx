import { ArrowPathIcon, CheckCircleIcon, ExclamationCircleIcon } from "@heroicons/react/20/solid";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useFetcher,
  useLoaderData,
  useLocation,
} from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { GuestPlannerLegacyConflictCallout, useGuestPlanner } from "~/components/features/futures";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import Page from "~/components/features/layout/Page";
import { Button, Callout, Checkbox, ResourceCard, SectionCard } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type { ApPlannerState } from "~/domain/ap-planner";
import { apPlannerStateHasData, formatApShortDate } from "~/domain/ap-planner";
import { type EventShopState, eventShopStatesEqual } from "~/domain/event-shop-state";
import { isDefaultEventShopState } from "~/domain/guest-event-shop-planner";
import {
  clearGuestPlannerItemsIfUnchanged,
  clearGuestPlannerLegacyConflictItemsIfUnchanged,
  clearGuestPlannerLegacyConflictSections,
  createGuestPlannerConflictEnvelope,
  type GuestPlannerEnvelope,
  type GuestPlannerItemReference,
  type GuestPlannerLegacyConflict,
  type GuestPlannerSection,
  guestPlannerEventShopPlans,
  guestPlannerHasData,
  guestPlannerHasPrimaryData,
  guestPlannerPyroxeneDataForLegacyMirror,
  normalizeGuestPlanner,
} from "~/domain/guest-planner";
import {
  type GuestPyroxeneFavorite,
  type GuestPyroxeneRecord,
  pyroxeneTimelineItemFingerprint,
} from "~/domain/guest-pyroxene-planner";
import {
  isEmptyPlannerStateEventData,
  type PlannerStateDocumentV1,
  type PlannerStateTimelineRecord,
} from "~/domain/planner-state";
import type { PyroxenePlannerOptions } from "~/domain/pyroxene-planner";
import { extractPyroxeneTimelineBaseUid, PYROXENE_RESOURCE_UIDS } from "~/domain/pyroxene-sources";
import type { PickupResources } from "~/domain/pyroxene-timeline";
import { ResourceTypeEnum } from "~/graphql/graphql";
import dayjs from "~/lib/dayjs";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { cn } from "~/lib/utils";
import { getLogger } from "~/lib/observability.server";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { NUMBER_LOCALES, parseSiteAddress, type SiteLanguage } from "~/lib/site-language";
import { loadPlannerNamer } from "~/views/planner-namer";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";
import { favoriteStudent, getUserFavoritedStudents } from "~/models/favorite-students";
import { type GuestPlannerImportPlan, importGuestPlannerState } from "~/models/guest-pyroxene-import";
import { getPlannerState } from "~/models/planner-state";
import { getPyroxeneUserState } from "~/models/pyroxene-planner";
import { getTimelineContents } from "~/models/timeline-dates.server";
import { nowUtcIso } from "~/lib/date-time";
import type { EventShopPlanDisplayCatalog, EventShopStateLookupResponse } from "~/routes/api.planner.event-shop-states";
import { getPyroxenePlannerContents } from "~/views/pyroxene";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { messages } from "~/messages/planner-import/page";

type GuestPlannerSelection = {
  resources: boolean;
  options: boolean;
  recordUids: string[];
  sourceKeys: string[];
  eventUids: string[];
  eventShopUids: string[];
  ap: boolean;
  favorites: GuestPyroxeneFavorite[];
};

type GuestImportSource = {
  id: string;
  label: string;
  kind: "current" | "legacyConflict";
  envelope: GuestPlannerEnvelope;
  legacyConflict?: GuestPlannerLegacyConflict;
  conflictSource?: "pyroxene" | "eventShops";
  conflictBaseEnvelope?: GuestPlannerEnvelope;
  conflictResolutionSections?: GuestPlannerSection[];
  /** Event shops whose account plan was not read. They could not be chosen, so an import never removes them. */
  uncomparedEventShopUids?: ReadonlySet<string>;
  conflictDeletionCount?: number;
  conflictDeletionLabels?: string[];
};

type ImportActionResult = {
  success: boolean;
  verified: number;
  failedLabels: string[];
  revisionConflict: boolean;
  cleanupItems?: Record<string, GuestPlannerItemReference[]>;
};

export const MAX_GUEST_PLANNER_IMPORT_REQUEST_BYTES = 2 * 1024 * 1024;
const MAX_GUEST_PLANNER_IMPORT_SOURCES = 41;

async function readImportRequestText(request: Request): Promise<string> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_GUEST_PLANNER_IMPORT_REQUEST_BYTES) {
    throw new Error("Guest planner import request is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    byteLength += value.byteLength;
    if (byteLength > MAX_GUEST_PLANNER_IMPORT_REQUEST_BYTES) {
      try {
        await reader.cancel();
      } catch {
        // The request is already rejected; cancellation is only a resource optimization.
      }
      throw new Error("Guest planner import request is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export type GuestPlannerCleanupOutcome = {
  deletedCount: number;
  hasRemainingItems: boolean;
};

export function describeImportSelectionSummary(
  selectedCount: number,
  unselectedCleanupCount: number,
  language: SiteLanguage = "ko",
): string {
  return messages[language].selectionSummary({ selected: selectedCount, cleanup: unselectedCleanupCount });
}

export function describeImportCleanup(outcome: GuestPlannerCleanupOutcome, language: SiteLanguage = "ko"): string {
  const t = messages[language];
  const deletion =
    outcome.deletedCount > 0
      ? t.cleanupDeleted({ count: outcome.deletedCount })
      : outcome.hasRemainingItems
        ? ""
        : t.cleanupTidied;
  const remaining = outcome.hasRemainingItems ? t.cleanupRemaining : "";
  return [deletion, remaining].filter(Boolean).join(" ");
}

export function describeImportFailure(
  failedLabels: readonly string[],
  cleanupOutcome: GuestPlannerCleanupOutcome | null = null,
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  const failure = t.failure({ labels: failedLabels.join(", ") });
  const cleanup = cleanupOutcome ? describeImportCleanup(cleanupOutcome, language) : t.checkingCleanup;
  return [failure, cleanup].filter(Boolean).join(" ");
}

export function describeImportSuccess(
  cleanupOutcome: GuestPlannerCleanupOutcome | null,
  language: SiteLanguage = "ko",
): string {
  return cleanupOutcome ? describeImportCleanup(cleanupOutcome, language) : messages[language].savedCheckingCleanup;
}

export function getGuestPlannerImportDisplayState({
  sourceCount,
  totalCount,
  isComparing,
  compareError,
  hasStorageError,
  hasLegacyError,
  successfulSave,
}: {
  sourceCount: number;
  totalCount: number;
  isComparing: boolean;
  compareError: string | null;
  hasStorageError: boolean;
  hasLegacyError: boolean;
  successfulSave: boolean;
}) {
  const hasNoImportItems = sourceCount === 0 || (totalCount === 0 && !isComparing && !compareError);
  return {
    showNoDataCallout: hasNoImportItems && !hasStorageError && !hasLegacyError && !successfulSave,
    showFooter: sourceCount > 0 || successfulSave,
  };
}

const emptySelection = (): GuestPlannerSelection => ({
  resources: false,
  options: false,
  recordUids: [],
  sourceKeys: [],
  eventUids: [],
  eventShopUids: [],
  ap: false,
  favorites: [],
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

// Imports guest data into the signed-in person's account.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const user = await getActiveSensei(env, request);
  if (!user) return redirect("/unauthorized");

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const logger = getLogger(env, ctx, { route: "planner.import.loader" });
  const { namer, namesUnavailable } = await loadPlannerNamer(env, language, (error) =>
    logger.error("Failed to read planner names", error),
  );
  const [contents, pyroxeneState, plannerState, timelineEvents, favorites] = await Promise.all([
    getPyroxenePlannerContents(env, false, ctx, namer),
    getPyroxeneUserState(env, user.id, { ctx }),
    getPlannerState(env, user.id, { ctx }),
    getTimelineContents(env, nowUtcIso(), { ctx }),
    getUserFavoritedStudents(env, user.id, undefined, { ctx }),
  ]);
  return {
    contents,
    resources: pyroxeneState.latestResources,
    options: pyroxeneState.options,
    records: pyroxeneState.timelineItems,
    eventData: pyroxeneState.eventData,
    sourceKeys: [...pyroxeneState.collectedSourceKeys],
    favorites: favorites.map(({ contentId, studentId }) => ({ contentUid: contentId, studentUid: studentId })),
    apPlanner: plannerState.ap,
    timelineEvents: timelineEvents
      .filter((event) => event.contentType === "event")
      .map((event) => ({ uid: event.uid, name: namer.content(event) })),
    namesUnavailable,
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 1_000 &&
    value.every((item) => typeof item === "string" && item.length > 0 && item.length <= 200)
  );
}

function isFavoriteArray(value: unknown): value is GuestPyroxeneFavorite[] {
  return (
    Array.isArray(value) &&
    value.length <= 1_000 &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.contentUid === "string" &&
        item.contentUid.length > 0 &&
        item.contentUid.length <= 200 &&
        typeof item.studentUid === "string" &&
        item.studentUid.length > 0 &&
        item.studentUid.length <= 200,
    )
  );
}

function parseSelection(value: unknown): GuestPlannerSelection | null {
  if (
    !isRecord(value) ||
    typeof value.resources !== "boolean" ||
    typeof value.options !== "boolean" ||
    (value.ap !== undefined && typeof value.ap !== "boolean") ||
    !isStringArray(value.recordUids) ||
    !isStringArray(value.sourceKeys) ||
    !isStringArray(value.eventUids) ||
    !isStringArray(value.eventShopUids) ||
    !isFavoriteArray(value.favorites)
  ) {
    return null;
  }
  return {
    resources: value.resources,
    options: value.options,
    ap: value.ap === true,
    recordUids: value.recordUids,
    sourceKeys: value.sourceKeys,
    eventUids: value.eventUids,
    eventShopUids: value.eventShopUids,
    favorites: value.favorites,
  };
}

function favoriteKey(favorite: GuestPyroxeneFavorite): string {
  return `${favorite.contentUid}\u0000${favorite.studentUid}`;
}

function groupTimelineRecords(records: readonly PlannerStateTimelineRecord[]) {
  const groups = new Map<string, PlannerStateTimelineRecord[]>();
  for (const record of records) {
    const baseUid = extractPyroxeneTimelineBaseUid(record.uid);
    groups.set(baseUid, [...(groups.get(baseUid) ?? []), record]);
  }
  return groups;
}

function timelineGroupFingerprint(records: readonly PlannerStateTimelineRecord[]): string {
  return records
    .map((record) => pyroxeneTimelineItemFingerprint({ ...record, userId: 0 }))
    .sort()
    .join("|");
}

export function guestPyroxeneRecordsById(envelope: GuestPlannerEnvelope): Map<string, GuestPyroxeneRecord> {
  const data = guestPlannerPyroxeneDataForLegacyMirror(envelope);
  return new Map(data.records.map((record) => [record.recordId, record]));
}

export function guestTimelineRecordGroupsById(
  records: readonly PlannerStateTimelineRecord[],
  guestRecordsById: ReadonlyMap<string, GuestPyroxeneRecord>,
): Map<string, PlannerStateTimelineRecord[]> {
  const groups = groupTimelineRecords(records);
  const ordered = new Map<string, PlannerStateTimelineRecord[]>();
  for (const recordId of guestRecordsById.keys()) {
    const group = groups.get(recordId);
    if (group) ordered.set(recordId, group);
  }
  return ordered;
}

export function describeTimelineGroup(
  records: readonly PlannerStateTimelineRecord[],
  guestRecordsById: ReadonlyMap<string, GuestPyroxeneRecord>,
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  const first = records[0];
  if (!first) throw new Error(t.recordUnverified);
  const guestRecord = guestRecordsById.get(extractPyroxeneTimelineBaseUid(first.uid));
  if (!guestRecord) throw new Error(t.recordUnverified);
  const name = (() => {
    switch (guestRecord.kind) {
      case "buy":
        return t.buyRecord;
      case "monthlyPackage":
        return guestRecord.packageType === "full" ? t.monthlyFull : t.monthlyHalf;
      case "apPackage":
        return t.apPackage;
      case "attendance":
        return t.attendanceStart;
      case "other":
        return guestRecord.description || t.otherIncome;
    }
  })();
  const date = guestRecord.kind === "buy" || guestRecord.kind === "other" ? guestRecord.date : guestRecord.startDate;
  return `${name} · ${dayjs(date).format("MM/DD")}`;
}

export function buildSources(
  snapshot: ReturnType<typeof useGuestPlanner>["snapshot"],
  language: SiteLanguage = "ko",
): GuestImportSource[] {
  const t = messages[language];
  if (!snapshot) return [];
  const sources: GuestImportSource[] = [];
  if (snapshot.status === "ready" || snapshot.status === "memory" || snapshot.status === "conflict") {
    if (guestPlannerHasPrimaryData(snapshot.envelope)) {
      sources.push({
        id: "current",
        label: t.guestSource,
        kind: "current",
        envelope: snapshot.envelope,
      });
    }
    for (const conflict of snapshot.envelope.legacyConflicts) {
      for (const conflictSource of ["pyroxene", "eventShops"] as const) {
        const envelope = createGuestPlannerConflictEnvelope(conflict, conflictSource);
        const hasConflictItems =
          conflictSource === "pyroxene"
            ? conflict.keys.pyroxene.resources ||
              conflict.keys.pyroxene.records.length > 0 ||
              conflict.keys.pyroxene.options ||
              conflict.keys.pyroxene.eventTrials.length > 0 ||
              conflict.keys.pyroxene.favorites.length > 0 ||
              conflict.keys.pyroxene.collectedSourceKeys.length > 0 ||
              conflict.keys.removed.resources ||
              conflict.keys.removed.records.length > 0 ||
              conflict.keys.removed.eventTrials.length > 0 ||
              conflict.keys.removed.favorites.length > 0 ||
              conflict.keys.removed.collectedSourceKeys.length > 0
            : conflict.keys.eventShopUids.length > 0 || conflict.keys.removed.eventShopUids.length > 0;
        if (!envelope || (!guestPlannerHasPrimaryData(envelope) && !hasConflictItems)) continue;
        const removed = conflict.keys.removed;
        const resolutionSections: GuestPlannerSection[] = [];
        const deletionLabels: string[] = [];
        let deletionCount = 0;
        if (conflictSource === "pyroxene") {
          if (removed.resources) {
            resolutionSections.push("resources");
            deletionLabels.push(t.currentResources);
            deletionCount += 1;
          }
          if (removed.records.length > 0) {
            resolutionSections.push("records");
            deletionLabels.push(t.deletedRecords({ count: removed.records.length }));
            deletionCount += removed.records.length;
          }
          if (removed.eventTrials.length + removed.favorites.length > 0) {
            resolutionSections.push("recruitment");
            deletionLabels.push(t.deletedRecruitment({ count: removed.eventTrials.length + removed.favorites.length }));
            deletionCount += removed.eventTrials.length + removed.favorites.length;
          }
          if (removed.collectedSourceKeys.length > 0) {
            resolutionSections.push("collectedSourceKeys");
            deletionLabels.push(t.deletedRewards({ count: removed.collectedSourceKeys.length }));
            deletionCount += removed.collectedSourceKeys.length;
          }
        } else if (removed.eventShopUids.length > 0) {
          resolutionSections.push("eventShops");
          deletionLabels.push(t.deletedShopPlans({ count: removed.eventShopUids.length }));
          deletionCount += removed.eventShopUids.length;
        }
        sources.push({
          id: `legacy-conflict-${conflict.id}-${conflictSource}`,
          label: t.legacySource,
          kind: "legacyConflict",
          envelope,
          legacyConflict: conflict,
          conflictSource,
          conflictBaseEnvelope: snapshot.envelope,
          conflictResolutionSections: [...new Set(resolutionSections)],
          conflictDeletionCount: deletionCount,
          conflictDeletionLabels: deletionLabels,
        });
      }
    }
  }
  return sources;
}

export function initialSelection(
  source: GuestImportSource,
  account: {
    resources: (PickupResources & { inputAt: Date | string }) | null;
    records: Array<{ uid: string; [key: string]: unknown }>;
    sourceKeys: string[];
    eventData: Array<{ eventUid: string }>;
    favorites: GuestPyroxeneFavorite[];
    apPlanner?: ApPlannerState | null;
  },
): GuestPlannerSelection {
  const guest = source.envelope;
  const accountRecordGroups = groupTimelineRecords(account.records as unknown as PlannerStateTimelineRecord[]);
  const accountFingerprints = new Set([...accountRecordGroups.values()].map(timelineGroupFingerprint));
  const guestRecordsById = guestPyroxeneRecordsById(guest);
  const guestGroups = guestTimelineRecordGroupsById(guest.document.pyroxene.records, guestRecordsById);
  const accountFavorites = new Set(account.favorites.map(favoriteKey));
  const selectedFavorites = guest.favorites.filter((favorite) => !accountFavorites.has(favoriteKey(favorite)));
  const accountEventUids = new Set(account.eventData.map(({ eventUid }) => eventUid));
  const accountSourceKeys = new Set(account.sourceKeys);
  return {
    resources: Boolean(guest.document.pyroxene.resources && !account.resources),
    options: false,
    recordUids: [...guestGroups.entries()]
      .filter(([uid, records]) => {
        const attendanceConflict =
          guestRecordsById.get(uid)?.kind === "attendance" &&
          account.records.some((record) => (record as { source?: unknown }).source === "attendance");
        return !attendanceConflict && !accountFingerprints.has(timelineGroupFingerprint(records)) && Boolean(uid);
      })
      .map(([uid]) => uid),
    sourceKeys: guest.document.pyroxene.collectedSourceKeys.filter((key) => !accountSourceKeys.has(key)),
    eventUids: Object.keys(guest.document.pyroxene.eventData).filter((uid) => !accountEventUids.has(uid)),
    eventShopUids: Object.keys(guest.document.eventShops),
    ap:
      apPlannerStateHasData(guest.document.ap) &&
      JSON.stringify(guest.document.ap) !== JSON.stringify(account.apPlanner ?? null),
    favorites: selectedFavorites,
  };
}

/** Shops whose account plan was actually read; a successful response can still mark individual shops unavailable. */
export function comparedEventShopStateUids(response: EventShopStateLookupResponse | null): Set<string> {
  if (!response?.success) return new Set();
  return new Set(response.states.filter((row) => row.status === "available").map((row) => row.shopStateUid));
}

/** Event-shop plans can overwrite account plans, so each stays unselected until its account plan has been compared. */
export function withComparedEventShopSelections(
  selectionBySource: Record<string, GuestPlannerSelection>,
  comparedShopStateUids: ReadonlySet<string>,
): Record<string, GuestPlannerSelection> {
  return Object.fromEntries(
    Object.entries(selectionBySource).map(([sourceId, selection]) => [
      sourceId,
      { ...selection, eventShopUids: selection.eventShopUids.filter((uid) => comparedShopStateUids.has(uid)) },
    ]),
  );
}

/** Marks the event shops of each source whose account plan has not been compared, so that an import keeps them. */
export function withUncomparedEventShops<T extends GuestImportSource>(
  sources: readonly T[],
  comparedShopStateUids: ReadonlySet<string>,
): T[] {
  return sources.map((source) => ({
    ...source,
    uncomparedEventShopUids: new Set(
      Object.keys(source.envelope.document.eventShops).filter((uid) => !comparedShopStateUids.has(uid)),
    ),
  }));
}

function isKeptByImport(source: GuestImportSource, item: GuestPlannerItemReference): boolean {
  return item.type === "eventShop" && source.uncomparedEventShopUids?.has(item.key) === true;
}

function initialSelections(
  sources: readonly GuestImportSource[],
  account: Parameters<typeof initialSelection>[1],
): Record<string, GuestPlannerSelection> {
  const selected = new Map<string, GuestPlannerSelection>();
  const seen = new Set<string>();
  for (const source of sources) {
    const selection = initialSelection(source, account);
    const unique = (type: string, key: string) => {
      const identity = `${type}\u0000${key}`;
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    };
    selection.resources = selection.resources && unique("resources", "current");
    selection.options = selection.options && unique("options", "current");
    selection.ap = selection.ap && unique("ap", "current");
    selection.recordUids = selection.recordUids.filter((key) => unique("record", key));
    selection.sourceKeys = selection.sourceKeys.filter((key) => unique("source", key));
    selection.eventUids = selection.eventUids.filter((key) => unique("event", key));
    selection.eventShopUids = selection.eventShopUids.filter((key) => unique("eventShop", key));
    selection.favorites = selection.favorites.filter((favorite) => unique("favorite", favoriteKey(favorite)));
    selected.set(source.id, selection);
  }
  return Object.fromEntries(selected);
}

function countSelection(selection: GuestPlannerSelection): number {
  return (
    Number(selection.resources) +
    Number(selection.options) +
    Number(selection.ap) +
    selection.recordUids.length +
    selection.sourceKeys.length +
    selection.eventUids.length +
    selection.eventShopUids.length +
    selection.favorites.length
  );
}

export function countSourceItems(
  envelope: GuestPlannerEnvelope,
  accountSourceKeys: ReadonlySet<string>,
  seen = new Set<string>(),
): number {
  const before = seen.size;
  const add = (key: string) => seen.add(key);
  if (envelope.document.pyroxene.resources) add("resources");
  if (envelope.pyroxeneOptionsChanged) add("options");
  for (const uid of groupTimelineRecords(envelope.document.pyroxene.records).keys()) add(`record:${uid}`);
  const collectedKeys = envelope.document.pyroxene.collectedSourceKeys;
  if (collectedKeys.some((key) => !accountSourceKeys.has(key))) {
    for (const key of collectedKeys) add(`source:${key}`);
  }
  for (const eventUid of Object.keys(envelope.document.pyroxene.eventData)) add(`event:${eventUid}`);
  for (const favorite of envelope.favorites) add(`favorite:${favoriteKey(favorite)}`);
  for (const shopStateUid of Object.keys(envelope.document.eventShops)) add(`eventShop:${shopStateUid}`);
  if (apPlannerStateHasData(envelope.document.ap)) add("apPlanner");
  return seen.size - before;
}

export function countUnselectedItemsToCleanup(
  sources: readonly (GuestImportSource & { selection: GuestPlannerSelection })[],
): number {
  let count = 0;
  for (const source of sources) {
    const allBySection = importItemsBySection(source.envelope);
    const selectedBySection = selectedImportItemsBySection(source.selection);
    for (const section of Object.keys(allBySection) as GuestPlannerSection[]) {
      const selected = selectedBySection[section];
      if (selected.length === 0) continue;
      const selectedKeys = new Set(selected.map(({ type, key }) => `${type}\u0000${key}`));
      count += allBySection[section].filter(
        (item) => !selectedKeys.has(`${item.type}\u0000${item.key}`) && !isKeptByImport(source, item),
      ).length;
    }
    // Conflict tombstones are explicitly shown as items that are removed after a successful save.
    count += source.conflictDeletionCount ?? 0;
  }
  return count;
}

export function getMissingGuestCollectedSourceKeys(
  guestKeys: readonly string[],
  accountSourceKeys: ReadonlySet<string>,
): string[] {
  return guestKeys.filter((key) => !accountSourceKeys.has(key));
}

function importItemsBySection(
  envelope: GuestPlannerEnvelope,
): Record<GuestPlannerSection, GuestPlannerItemReference[]> {
  const recordIds = new Set(
    envelope.document.pyroxene.records.map((record) => extractPyroxeneTimelineBaseUid(record.uid)),
  );
  return {
    resources: envelope.document.pyroxene.resources ? [{ type: "resources", key: "current" }] : [],
    records: [...recordIds].map((key) => ({ type: "record", key })),
    options: envelope.pyroxeneOptionsChanged ? [{ type: "options", key: "current" }] : [],
    recruitment: [
      ...Object.keys(envelope.document.pyroxene.eventData).map((key) => ({ type: "event" as const, key })),
      ...envelope.favorites.map((favorite) => ({ type: "favorite" as const, key: favoriteKey(favorite) })),
    ],
    collectedSourceKeys: envelope.document.pyroxene.collectedSourceKeys.map((key) => ({ type: "source", key })),
    eventShops: Object.keys(envelope.document.eventShops).map((key) => ({ type: "eventShop", key })),
    ap: apPlannerStateHasData(envelope.document.ap) ? [{ type: "ap", key: "current" }] : [],
  };
}

function selectedImportItemsBySection(
  selection: GuestPlannerSelection,
): Record<GuestPlannerSection, GuestPlannerItemReference[]> {
  return {
    resources: selection.resources ? [{ type: "resources", key: "current" }] : [],
    records: selection.recordUids.map((key) => ({ type: "record", key })),
    options: selection.options ? [{ type: "options", key: "current" }] : [],
    recruitment: [
      ...selection.eventUids.map((key) => ({ type: "event" as const, key })),
      ...selection.favorites.map((favorite) => ({ type: "favorite" as const, key: favoriteKey(favorite) })),
    ],
    collectedSourceKeys: selection.sourceKeys.map((key) => ({ type: "source", key })),
    eventShops: selection.eventShopUids.map((key) => ({ type: "eventShop", key })),
    ap: selection.ap ? [{ type: "ap", key: "current" }] : [],
  };
}

type GuestEventPlan = GuestPlannerEnvelope["document"]["pyroxene"]["eventData"][string];

// Every non-default event entry is listed (completion, expected pulls, calculation basis, or target
// tiers): an unlisted entry cannot be chosen, and a successful import of its section clears it.
function guestEventPlanLabel(state: GuestEventPlan, language: SiteLanguage): string {
  const t = messages[language];
  if (state.completed) return t.recruitmentDone;
  if (state.expectedTrials !== null) return t.pulls({ count: state.expectedTrials });
  return t.recruitmentSettings;
}

function getSourceCleanupItems(
  source: { id: string; envelope: GuestPlannerEnvelope; selection: GuestPlannerSelection },
  verified: readonly { sourceId: string; type: string; key: string }[],
  failed: readonly { sourceId: string; type: string; key: string }[],
): GuestPlannerItemReference[] {
  const allBySection = importItemsBySection(source.envelope);
  const selectedBySection = selectedImportItemsBySection(source.selection);
  const verifiedKeys = new Set(verified.map(({ sourceId, type, key }) => `${sourceId}\u0000${type}\u0000${key}`));
  const failedKeys = new Set(failed.map(({ sourceId, type, key }) => `${sourceId}\u0000${type}\u0000${key}`));
  const cleanup = new Map<string, GuestPlannerItemReference>();
  for (const section of Object.keys(allBySection) as GuestPlannerSection[]) {
    const selected = selectedBySection[section];
    if (selected.length === 0) continue;
    const successful = selected.every((item) => {
      const itemKey = `${source.id}\u0000${item.type}\u0000${item.key}`;
      return verifiedKeys.has(itemKey) && !failedKeys.has(itemKey);
    });
    if (!successful) continue;
    for (const item of allBySection[section]) cleanup.set(`${item.type}\u0000${item.key}`, item);
  }
  return [...cleanup.values()];
}

function hasGuestPlannerItem(envelope: GuestPlannerEnvelope | null, item: GuestPlannerItemReference): boolean {
  if (!envelope) return false;
  switch (item.type) {
    case "resources":
      return envelope.document.pyroxene.resources !== null;
    case "options":
      return envelope.pyroxeneOptionsChanged;
    case "record":
      return groupTimelineRecords(envelope.document.pyroxene.records).has(item.key);
    case "source":
      return envelope.document.pyroxene.collectedSourceKeys.includes(item.key);
    case "event":
      return Object.hasOwn(envelope.document.pyroxene.eventData, item.key);
    case "eventShop":
      return Object.hasOwn(envelope.document.eventShops, item.key);
    case "favorite":
      return envelope.favorites.some((favorite) => favoriteKey(favorite) === item.key);
    case "ap":
      return apPlannerStateHasData(envelope.document.ap);
  }
}

function countRemovedItems(
  before: GuestPlannerEnvelope | null,
  after: GuestPlannerEnvelope | null,
  items: readonly GuestPlannerItemReference[],
): number {
  return items.filter((item) => hasGuestPlannerItem(before, item) && !hasGuestPlannerItem(after, item)).length;
}

function getConflictSourceEnvelope(
  envelope: GuestPlannerEnvelope,
  conflictId: string,
  source: "pyroxene" | "eventShops",
): GuestPlannerEnvelope | null {
  const conflict = envelope.legacyConflicts.find((item) => item.id === conflictId);
  return conflict ? createGuestPlannerConflictEnvelope(conflict, source) : null;
}

function countConflictDeletionItems(
  envelope: GuestPlannerEnvelope,
  conflictId: string,
  source: "pyroxene" | "eventShops",
): number {
  const conflict = envelope.legacyConflicts.find((item) => item.id === conflictId);
  if (!conflict) return 0;
  const removed = conflict.keys.removed;
  if (source === "eventShops") return removed.eventShopUids.length;
  return (
    Number(removed.resources) +
    removed.records.length +
    removed.eventTrials.length +
    removed.favorites.length +
    removed.collectedSourceKeys.length
  );
}

export function applyGuestPlannerImportCleanup(
  current: GuestPlannerEnvelope,
  submitted: readonly GuestImportSource[],
  cleanupItems: Record<string, GuestPlannerItemReference[]>,
  clearConflictTombstones: boolean,
): { envelope: GuestPlannerEnvelope; deletedCount: number } {
  let envelope = current;
  let deletedCount = 0;
  for (const source of submitted) {
    const items = (cleanupItems[source.id] ?? []).filter((item) => !isKeptByImport(source, item));
    if (source.kind === "current") {
      const before = envelope;
      envelope = clearGuestPlannerItemsIfUnchanged(envelope, source.envelope, items);
      deletedCount += countRemovedItems(before, envelope, items);
    } else if (source.legacyConflict && source.conflictSource) {
      const before = envelope;
      const beforeSource = getConflictSourceEnvelope(before, source.legacyConflict.id, source.conflictSource);
      envelope = clearGuestPlannerLegacyConflictItemsIfUnchanged(
        envelope,
        source.legacyConflict.id,
        source.conflictSource,
        source.envelope,
        items,
      );
      const afterSource = getConflictSourceEnvelope(envelope, source.legacyConflict.id, source.conflictSource);
      deletedCount += countRemovedItems(beforeSource, afterSource, items);
      if (clearConflictTombstones && source.conflictResolutionSections?.length) {
        const beforeTombstones = countConflictDeletionItems(envelope, source.legacyConflict.id, source.conflictSource);
        envelope = clearGuestPlannerLegacyConflictSections(
          envelope,
          source.legacyConflict.id,
          source.conflictSource,
          source.conflictResolutionSections,
        );
        const afterTombstones = countConflictDeletionItems(envelope, source.legacyConflict.id, source.conflictSource);
        deletedCount += Math.max(0, beforeTombstones - afterTombstones);
      }
    }
  }
  return { envelope, deletedCount };
}

function hasGuestPlannerItemsRemaining(envelope: GuestPlannerEnvelope): boolean {
  return (
    guestPlannerHasData(envelope) ||
    envelope.legacyUnreadable.pyroxene !== null ||
    envelope.legacyUnreadable.eventShops !== null
  );
}

function accountPyroxeneItems(contents: Awaited<ReturnType<typeof getPyroxenePlannerContents>>) {
  const names = new Map<string, string>();
  for (const content of contents) {
    if (content.kind !== "event") continue;
    names.set(content.uid, content.name);
    for (const recruitment of content.recruitments) {
      if (recruitment.student) {
        names.set(
          `${recruitment.sourceContentUid ?? content.uid}\u0000${recruitment.student.uid}`,
          `${recruitment.student.name} · ${content.name}`,
        );
      }
    }
  }
  return names;
}

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const t = messages[language];
  const user = await getActiveSensei(env, request);
  if (!user) {
    return data<ImportActionResult>(
      {
        success: false,
        verified: 0,
        failedLabels: [t.signInRequired],
        revisionConflict: false,
      },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(await readImportRequestText(request)) as unknown;
  } catch {
    return data<ImportActionResult>(
      {
        success: false,
        verified: 0,
        failedLabels: [t.unreadableData],
        revisionConflict: false,
      },
      { status: 400 },
    );
  }
  if (!isRecord(body) || !Array.isArray(body.sources) || body.sources.length > MAX_GUEST_PLANNER_IMPORT_SOURCES) {
    return data<ImportActionResult>(
      {
        success: false,
        verified: 0,
        failedLabels: [t.unreadableData],
        revisionConflict: false,
      },
      { status: 400 },
    );
  }

  const sources: GuestPlannerImportPlan["sources"] = [];
  const favorites: GuestPlannerImportPlan["favorites"] = [];
  const sourceById = new Map<
    string,
    { id: string; envelope: GuestPlannerEnvelope; selection: GuestPlannerSelection }
  >();
  const labels = new Map<string, string>();
  const uniqueSelectionKeys = new Set<string>();
  for (const rawSource of body.sources) {
    const selection = isRecord(rawSource) ? parseSelection(rawSource.selection) : null;
    if (
      !isRecord(rawSource) ||
      typeof rawSource.id !== "string" ||
      rawSource.id.length === 0 ||
      rawSource.id.length > 200 ||
      !selection
    ) {
      return data<ImportActionResult>(
        {
          success: false,
          verified: 0,
          failedLabels: [t.unreadableData],
          revisionConflict: false,
        },
        { status: 400 },
      );
    }
    const envelope = rawSource.envelope as GuestPlannerEnvelope;
    const validEnvelope = envelope && isRecord(envelope) ? normalizeGuestPlanner(envelope) : null;
    if (!validEnvelope) {
      return data<ImportActionResult>(
        {
          success: false,
          verified: 0,
          failedLabels: [t.unreadableData],
          revisionConflict: false,
        },
        { status: 400 },
      );
    }
    const recordUids = new Set([...groupTimelineRecords(validEnvelope.document.pyroxene.records).keys()]);
    if (
      selection.recordUids.some((key) => !recordUids.has(key)) ||
      selection.sourceKeys.some((key) => !validEnvelope.document.pyroxene.collectedSourceKeys.includes(key)) ||
      selection.eventUids.some((key) => !Object.hasOwn(validEnvelope.document.pyroxene.eventData, key)) ||
      selection.eventShopUids.some((key) => !Object.hasOwn(validEnvelope.document.eventShops, key)) ||
      (selection.ap && !apPlannerStateHasData(validEnvelope.document.ap)) ||
      selection.favorites.some(
        (favorite) => !validEnvelope.favorites.some((candidate) => favoriteKey(candidate) === favoriteKey(favorite)),
      )
    ) {
      return data<ImportActionResult>(
        {
          success: false,
          verified: 0,
          failedLabels: [t.mismatchedSelection],
          revisionConflict: false,
        },
        { status: 400 },
      );
    }
    const itemKeys = [
      ...(selection.resources ? ["resources\u0000current"] : []),
      ...(selection.options ? ["options\u0000current"] : []),
      ...(selection.ap ? ["ap\u0000current"] : []),
      ...selection.recordUids.map((key) => `record\u0000${key}`),
      ...selection.sourceKeys.map((key) => `source\u0000${key}`),
      ...selection.eventUids.map((key) => `event\u0000${key}`),
      ...selection.eventShopUids.map((key) => `eventShop\u0000${key}`),
      ...selection.favorites.map((favorite) => `favorite\u0000${favoriteKey(favorite)}`),
    ];
    if (itemKeys.some((key) => uniqueSelectionKeys.has(key))) {
      return data<ImportActionResult>(
        {
          success: false,
          verified: 0,
          failedLabels: [t.duplicateSelection],
          revisionConflict: false,
        },
        { status: 400 },
      );
    }
    for (const key of itemKeys) uniqueSelectionKeys.add(key);
    if (sourceById.has(rawSource.id)) {
      return data<ImportActionResult>(
        {
          success: false,
          verified: 0,
          failedLabels: [t.unreadableData],
          revisionConflict: false,
        },
        { status: 400 },
      );
    }
    const source = { id: rawSource.id, envelope: validEnvelope, selection };
    sources.push({
      sourceId: rawSource.id,
      datasetId: validEnvelope.datasetId,
      document: { ...validEnvelope.document } satisfies PlannerStateDocumentV1,
      selection: {
        resources: selection.resources,
        options: selection.options,
        recordUids: selection.recordUids,
        sourceKeys: selection.sourceKeys,
        eventUids: selection.eventUids,
        eventShopUids: selection.eventShopUids,
        ap: selection.ap,
      },
    });
    sourceById.set(rawSource.id, source);
    const recordGroups = groupTimelineRecords(validEnvelope.document.pyroxene.records);
    const guestRecordsById = guestPyroxeneRecordsById(validEnvelope);
    const addLabel = (type: string, key: string, label: string) =>
      labels.set(`${rawSource.id}\u0000${type}\u0000${key}`, label);
    if (selection.resources) addLabel("resources", "current", t.currentResources);
    if (selection.options) addLabel("options", "current", t.plannerSettings);
    if (selection.ap) addLabel("ap", "current", t.apPlanner);
    for (const key of selection.recordUids) {
      addLabel("record", key, describeTimelineGroup(recordGroups.get(key) ?? [], guestRecordsById, language));
    }
    for (const key of selection.sourceKeys) addLabel("source", key, t.collectedRewards);
    for (const key of selection.eventUids) addLabel("event", key, t.favoritesAndSettings);
    for (const key of selection.eventShopUids) addLabel("eventShop", key, t.eventShopPlan);
    for (const favorite of selection.favorites) {
      const key = favoriteKey(favorite);
      favorites.push({
        sourceId: rawSource.id,
        datasetId: validEnvelope.datasetId,
        itemKey: key,
        run: () => favoriteStudent(env, user.id, favorite.studentUid, favorite.contentUid, { ctx }),
      });
      addLabel("favorite", key, t.favoriteStudent);
    }
  }

  let result: Awaited<ReturnType<typeof importGuestPlannerState>>;
  try {
    result = await importGuestPlannerState(env, user.id, { sources, favorites }, { ctx });
  } catch {
    return {
      success: false,
      verified: 0,
      failedLabels: [t.importFailed],
      revisionConflict: false,
      cleanupItems: {},
    } satisfies ImportActionResult;
  }

  const cleanupItems: Record<string, GuestPlannerItemReference[]> = {};
  for (const source of sourceById.values()) {
    cleanupItems[source.id] = getSourceCleanupItems(source, result.verified, result.failed);
  }
  const failedLabels = result.failed.map(
    (item) => labels.get(`${item.sourceId}\u0000${item.type}\u0000${item.key}`) ?? t.plannerItem,
  );
  return {
    success: failedLabels.length === 0,
    verified: result.verified.length,
    failedLabels,
    revisionConflict: result.revisionConflict,
    cleanupItems,
  } satisfies ImportActionResult;
};

export default function UnifiedGuestPlannerImportPage() {
  const account = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const t = messages[language];
  const guestPlanner = useGuestPlanner();
  const fetcher = useFetcher<ImportActionResult>();
  const location = useLocation();
  const [selectionBySource, setSelectionBySource] = useState<Record<string, GuestPlannerSelection>>({});
  const [resourceConflictChoice, setResourceConflictChoice] = useState<{
    sourceId: string;
    value: "current" | "legacy" | "account";
  } | null>(null);
  const [comparisonResponse, setComparisonResponse] = useState<EventShopStateLookupResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareAttempt, setCompareAttempt] = useState(0);
  const [cleanupOutcome, setCleanupOutcome] = useState<GuestPlannerCleanupOutcome | null>(null);
  const initializedSignature = useRef<string | null>(null);
  const processedResult = useRef<ImportActionResult | null>(null);
  const submittedSources = useRef<GuestImportSource[]>([]);

  const sources = useMemo(() => buildSources(guestPlanner.snapshot, language), [guestPlanner.snapshot, language]);
  const sourcesSignature = JSON.stringify(
    sources.map(({ id, envelope }) => [id, envelope.datasetId, envelope.revision]),
  );
  const accountNames = useMemo(() => accountPyroxeneItems(account.contents), [account.contents]);
  const accountFavorites = useMemo(() => new Set(account.favorites.map(favoriteKey)), [account.favorites]);
  const accountSourceKeys = useMemo(() => new Set(account.sourceKeys), [account.sourceKeys]);
  const accountRecordsByBaseUid = useMemo(
    () => groupTimelineRecords(account.records as unknown as PlannerStateTimelineRecord[]),
    [account.records],
  );
  const accountRecordFingerprints = useMemo(
    () => new Set([...accountRecordsByBaseUid.values()].map(timelineGroupFingerprint)),
    [accountRecordsByBaseUid],
  );

  useEffect(() => {
    if (sources.length === 0 || initializedSignature.current === sourcesSignature) return;
    initializedSignature.current = sourcesSignature;
    const accountState = {
      resources: account.resources,
      records: account.records as Array<{ uid: string; [key: string]: unknown }>,
      sourceKeys: account.sourceKeys,
      eventData: account.eventData,
      favorites: account.favorites,
      apPlanner: account.apPlanner,
    };
    setSelectionBySource(initialSelections(sources, accountState));
  }, [
    account.eventData,
    account.favorites,
    account.records,
    account.resources,
    account.apPlanner,
    account.sourceKeys,
    sources,
    sourcesSignature,
  ]);

  const eventShopPlans = useMemo(
    () => sources.flatMap((source) => guestPlannerEventShopPlans(source.envelope).map((plan) => ({ source, plan }))),
    [sources],
  );
  const shopNamesUnavailable = Boolean(
    comparisonResponse?.states.some((row) => row.status === "available" && row.displayCatalog?.namesUnavailable),
  );
  const defaultShopPlanKeys = useMemo(() => {
    if (!comparisonResponse?.success) return new Set<string>();
    return new Set(
      eventShopPlans.flatMap(({ source, plan }) => {
        const row = comparisonResponse.states.find((item) => item.shopStateUid === plan.shopStateUid);
        return row?.status === "available" && row.defaultState && isDefaultEventShopState(plan.state, row.defaultState)
          ? [`${source.id}\u0000${plan.shopStateUid}`]
          : [];
      }),
    );
  }, [comparisonResponse, eventShopPlans]);

  useEffect(() => {
    if (eventShopPlans.length === 0) {
      setComparisonResponse(null);
      setCompareError(null);
      setIsComparing(false);
      return;
    }
    const controller = new AbortController();
    const requestId = `guest-import-${Date.now()}-${compareAttempt}`;
    setComparisonResponse(null);
    setCompareError(null);
    setIsComparing(true);
    const compare = async () => {
      try {
        const states: EventShopStateLookupResponse["states"] = [];
        const uniquePlans = [...new Map(eventShopPlans.map(({ plan }) => [plan.shopStateUid, plan])).values()];
        for (let start = 0; start < uniquePlans.length; start += 500) {
          const response = await fetch("/api/planner/event-shop-states", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              requestId,
              language,
              events: uniquePlans
                .slice(start, start + 500)
                .map(({ timelineUid, shopStateUid }) => ({ timelineUid, shopStateUid })),
            }),
            signal: controller.signal,
          });
          const result = (await response.json()) as EventShopStateLookupResponse;
          if (!response.ok || !result.success || result.requestId !== requestId) {
            throw new Error(t.compareFailed);
          }
          states.push(...result.states);
        }
        if (!controller.signal.aborted) setComparisonResponse({ success: true, requestId, states });
      } catch (error) {
        if (!controller.signal.aborted) setCompareError(error instanceof Error ? error.message : t.compareFailed);
      } finally {
        if (!controller.signal.aborted) setIsComparing(false);
      }
    };
    void compare();
    return () => controller.abort();
  }, [eventShopPlans, compareAttempt, language, t]);

  useEffect(() => {
    if (!comparisonResponse?.success || defaultShopPlanKeys.size === 0) return;
    setSelectionBySource((current) =>
      Object.fromEntries(
        Object.entries(current).map(([sourceId, selection]) => [
          sourceId,
          {
            ...selection,
            eventShopUids: selection.eventShopUids.filter((uid) => !defaultShopPlanKeys.has(`${sourceId}\u0000${uid}`)),
          },
        ]),
      ),
    );
  }, [comparisonResponse, defaultShopPlanKeys]);

  useEffect(() => {
    const result = fetcher.data;
    if (!result || result === processedResult.current) return;
    processedResult.current = result;
    if (result.success) {
      const importTarget = new URLSearchParams(location.search).get("from") === "pyroxene" ? "pyroxene" : "planner";
      trackGoogleAnalyticsEvent("planner_guest_imported", { target: importTarget });
    }
    const submitted = submittedSources.current;
    let deletedCount = 0;
    void guestPlanner
      .update((current) => {
        const cleanup = applyGuestPlannerImportCleanup(current, submitted, result.cleanupItems ?? {}, result.success);
        deletedCount = cleanup.deletedCount;
        return cleanup.envelope;
      })
      .then((snapshot) => {
        const storageConfirmed = snapshot.status === "ready";
        setCleanupOutcome({
          deletedCount: storageConfirmed ? deletedCount : 0,
          hasRemainingItems:
            !storageConfirmed || !("envelope" in snapshot) || hasGuestPlannerItemsRemaining(snapshot.envelope),
        });
      })
      .catch(() => setCleanupOutcome({ deletedCount: 0, hasRemainingItems: true }));
  }, [fetcher.data, guestPlanner.update, location.search]);

  const toggleUnique = useCallback(
    (
      sourceId: string,
      field: "resources" | "options" | "ap" | "recordUids" | "sourceKeys" | "eventUids" | "eventShopUids" | "favorites",
      key: string | null,
      checked: boolean,
      favorite?: GuestPyroxeneFavorite,
    ) => {
      setSelectionBySource((current) => {
        const next: Record<string, GuestPlannerSelection> = Object.fromEntries(
          Object.entries(current).map(([id, selection]) => [id, { ...selection, favorites: [...selection.favorites] }]),
        );
        const target = next[sourceId] ?? emptySelection();
        if (field === "resources" || field === "options" || field === "ap") {
          for (const selection of Object.values(next)) selection[field] = false;
          target[field] = checked;
        } else if (field === "favorites") {
          for (const selection of Object.values(next)) {
            selection.favorites = selection.favorites.filter((item) => favoriteKey(item) !== key);
          }
          if (checked && favorite) target.favorites = [...target.favorites, favorite];
        } else {
          for (const selection of Object.values(next)) {
            selection[field] = selection[field].filter((value) => value !== key);
          }
          if (checked && key !== null) target[field] = [...target[field], key];
        }
        next[sourceId] = target;
        return next;
      });
    },
    [],
  );

  const from = new URLSearchParams(location.search).get("from");
  const back =
    from === "pyroxene"
      ? { title: t.pyroxenePlanner, to: "/utils/pyroxene" }
      : { title: t.fullPlanner, to: "/planner" };
  const comparedShopStateUids = comparedEventShopStateUids(comparisonResponse);
  const uncomparedShopPlanCount = comparisonResponse?.success
    ? new Set(eventShopPlans.map(({ plan }) => plan.shopStateUid).filter((uid) => !comparedShopStateUids.has(uid))).size
    : 0;
  const effectiveSelectionBySource = withComparedEventShopSelections(selectionBySource, comparedShopStateUids);
  const countedImportItems = new Set<string>();
  const defaultShopPlanCount = new Set(
    [...defaultShopPlanKeys].map((key) => key.split("\u0000")[1]).filter((key): key is string => Boolean(key)),
  ).size;
  const totalCount = Math.max(
    0,
    sources.reduce(
      (count, source) => count + countSourceItems(source.envelope, accountSourceKeys, countedImportItems),
      0,
    ) -
      defaultShopPlanCount +
      sources.reduce((count, source) => count + (source.conflictDeletionCount ?? 0), 0),
  );
  const selectedCount = sources.reduce(
    (count, source) => count + countSelection(effectiveSelectionBySource[source.id] ?? emptySelection()),
    0,
  );
  const importSources = withUncomparedEventShops(sources, comparedShopStateUids);
  const unselectedCleanupCount = countUnselectedItemsToCleanup(
    importSources.map((source) => ({
      ...source,
      selection: effectiveSelectionBySource[source.id] ?? emptySelection(),
    })),
  );
  const isSubmitting = fetcher.state !== "idle";
  const failedLabels = fetcher.data?.failedLabels ?? [];
  const currentResourceSource = sources.find(
    (source) => source.kind === "current" && source.envelope.document.pyroxene.resources !== null,
  );
  const legacyResourceSource = sources.find(
    (source) =>
      source.kind === "legacyConflict" &&
      source.conflictSource === "pyroxene" &&
      (source.legacyConflict?.keys.pyroxene.resources || source.legacyConflict?.keys.removed.resources),
  );
  const currentResourceConflictValue = legacyResourceSource?.conflictBaseEnvelope?.document.pyroxene.resources ?? null;
  const hasResourceConflict = Boolean(legacyResourceSource?.conflictBaseEnvelope);
  const selectedResourceConflictChoice = hasResourceConflict
    ? resourceConflictChoice?.sourceId === legacyResourceSource?.id
      ? (resourceConflictChoice?.value ?? "account")
      : currentResourceSource && selectionBySource[currentResourceSource.id]?.resources
        ? "current"
        : selectionBySource[legacyResourceSource?.id ?? ""]?.resources
          ? "legacy"
          : "account"
    : null;

  const chooseResourceConflictSource = (value: "current" | "legacy" | "account") => {
    if (!legacyResourceSource) return;
    setResourceConflictChoice({ sourceId: legacyResourceSource.id, value });
    setSelectionBySource((current) => {
      const next = { ...current };
      for (const source of [currentResourceSource, legacyResourceSource]) {
        if (!source) continue;
        next[source.id] = { ...(next[source.id] ?? emptySelection()), resources: false };
      }
      const selectedSource = value === "current" ? currentResourceSource : legacyResourceSource;
      if (value !== "account" && selectedSource?.envelope.document.pyroxene.resources) {
        next[selectedSource.id] = { ...(next[selectedSource.id] ?? emptySelection()), resources: true };
      }
      return next;
    });
  };

  const submit = () => {
    submittedSources.current = importSources;
    setCleanupOutcome(null);
    const bodySources = sources.map((source) => ({
      id: source.id,
      envelope: source.envelope,
      selection: effectiveSelectionBySource[source.id] ?? emptySelection(),
    }));
    fetcher.submit(JSON.stringify({ sources: bodySources }), { method: "POST", encType: "application/json" });
  };

  const snapshotStatus = guestPlanner.snapshot?.status;
  const hasStorageError = snapshotStatus === "corrupt" || snapshotStatus === "unavailable";
  const hasLegacyError = Boolean(
    guestPlanner.snapshot &&
      "legacySources" in guestPlanner.snapshot &&
      (guestPlanner.snapshot.legacySources.pyroxeneCorrupt || guestPlanner.snapshot.legacySources.eventShopsCorrupt),
  );
  const legacyConflicts =
    guestPlanner.snapshot && "envelope" in guestPlanner.snapshot ? guestPlanner.snapshot.envelope.legacyConflicts : [];
  const displayState = getGuestPlannerImportDisplayState({
    sourceCount: sources.length,
    totalCount,
    isComparing,
    compareError,
    hasStorageError,
    hasLegacyError,
    successfulSave: fetcher.data?.success === true,
  });
  const importFooter = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        {describeImportSelectionSummary(selectedCount, unselectedCleanupCount, language)}
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button text={t.backTo({ title: back.title })} to={back.to} variant="secondary" />
        <Button
          variant="primary"
          disabled={isSubmitting || isComparing || (selectedCount === 0 && unselectedCleanupCount === 0)}
          onClick={submit}
        >
          {isSubmitting && <ArrowPathIcon className="size-4 animate-spin" />}
          {isSubmitting ? t.saving : t.save}
        </Button>
      </div>
    </div>
  );

  return (
    <Page title={t.title} description={t.description} backward={back} contentWidth="full">
      <div className="space-y-5 lg:max-w-4xl">
        {account.namesUnavailable ? (
          <NamesUnavailableNotice />
        ) : shopNamesUnavailable ? (
          <NamesUnavailableNotice
            retrying={isComparing}
            onRetry={() => setCompareAttempt((attempt) => attempt + 1)}
          />
        ) : null}
        {snapshotStatus === "memory" && (
          <Callout
            tone="warning"
            Icon={ExclamationCircleIcon}
            title={t.memoryTitle}
            description={t.memoryDescription}
          />
        )}
        {snapshotStatus === "conflict" && (
          <Callout
            tone="warning"
            Icon={ExclamationCircleIcon}
            title={t.tabConflictTitle}
            description={t.tabConflictDescription}
          />
        )}
        {legacyConflicts.length > 0 && <GuestPlannerLegacyConflictCallout />}
        {snapshotStatus === "corrupt" && (
          <Callout
            tone="destructive"
            Icon={ExclamationCircleIcon}
            title={t.corruptTitle}
            description={t.corruptDescription}
          />
        )}
        {snapshotStatus === "unavailable" && (
          <Callout
            tone="destructive"
            Icon={ExclamationCircleIcon}
            title={t.storageTitle}
            description={t.storageDescription}
          />
        )}
        {hasLegacyError && guestPlanner.snapshot && "legacySources" in guestPlanner.snapshot && (
          <>
            {guestPlanner.snapshot.legacySources.pyroxeneCorrupt && (
              <Callout
                tone="destructive"
                Icon={ExclamationCircleIcon}
                title={t.pyroxeneCorruptTitle}
                description={t.corruptDescription}
              />
            )}
            {guestPlanner.snapshot.legacySources.eventShopsCorrupt && (
              <Callout
                tone="destructive"
                Icon={ExclamationCircleIcon}
                title={t.shopCorruptTitle}
                description={t.corruptDescription}
              />
            )}
          </>
        )}
        {compareError && (
          <Callout
            tone="warning"
            Icon={ExclamationCircleIcon}
            title={t.compareErrorTitle}
            description={t.compareErrorDescription({ error: compareError })}
          >
            <Button
              text={t.checkAgain}
              icon={ArrowPathIcon}
              size="sm"
              variant="secondary"
              onClick={() => setCompareAttempt((attempt) => attempt + 1)}
            />
          </Callout>
        )}
        {uncomparedShopPlanCount > 0 && (
          <Callout
            tone="warning"
            Icon={ExclamationCircleIcon}
            title={t.uncomparedTitle({ count: uncomparedShopPlanCount })}
            description={t.uncomparedDescription}
          >
            <Button
              text={t.checkAgain}
              icon={ArrowPathIcon}
              size="sm"
              variant="secondary"
              onClick={() => setCompareAttempt((attempt) => attempt + 1)}
            />
          </Callout>
        )}
        {fetcher.data && (
          <Callout
            tone={fetcher.data.revisionConflict ? "destructive" : failedLabels.length > 0 ? "warning" : "success"}
            Icon={fetcher.data.revisionConflict ? undefined : CheckCircleIcon}
            title={
              fetcher.data.revisionConflict ? t.revisionTitle : failedLabels.length > 0 ? t.partialTitle : t.savedTitle
            }
            description={
              failedLabels.length > 0
                ? describeImportFailure(failedLabels, cleanupOutcome, language)
                : fetcher.data.revisionConflict
                  ? describeImportFailure([t.selectedItems], cleanupOutcome, language)
                  : describeImportSuccess(cleanupOutcome, language)
            }
          />
        )}

        {guestPlanner.snapshot === null ? (
          <div aria-busy="true" className="text-sm text-muted-foreground" role="status">
            {t.loadingGuest}
          </div>
        ) : displayState.showNoDataCallout ? (
          <Callout title={t.noDataTitle} description={t.noDataDescription} />
        ) : (
          <>
            {hasResourceConflict && legacyResourceSource && (
              <SectionCard title={t.currentResources} description={t.chooseValue}>
                <ResourceConflictComparison
                  selected={selectedResourceConflictChoice ?? "account"}
                  guestResources={currentResourceConflictValue}
                  legacyResources={legacyResourceSource.envelope.document.pyroxene.resources}
                  accountResources={account.resources}
                  onChange={chooseResourceConflictSource}
                />
              </SectionCard>
            )}
            {sources.map((source) => {
              const selection = effectiveSelectionBySource[source.id] ?? emptySelection();
              const guest = source.envelope;
              const guestRecordsById = guestPyroxeneRecordsById(guest);
              const recordGroups = guestTimelineRecordGroupsById(guest.document.pyroxene.records, guestRecordsById);
              const guestShopPlans = guestPlannerEventShopPlans(guest).filter(
                (plan) =>
                  (comparisonResponse?.success || Boolean(compareError)) &&
                  !defaultShopPlanKeys.has(`${source.id}\u0000${plan.shopStateUid}`),
              );
              const missingSourceKeys = getMissingGuestCollectedSourceKeys(
                guest.document.pyroxene.collectedSourceKeys,
                accountSourceKeys,
              );
              const existingSourceKeys = guest.document.pyroxene.collectedSourceKeys.filter((key) =>
                accountSourceKeys.has(key),
              );
              const sourceMarker =
                source.kind === "current" ? null : (
                  <p className="mb-2 text-xs font-medium text-muted-foreground">{source.label}</p>
                );
              return (
                <div className="space-y-4" key={source.id}>
                  {source.conflictDeletionLabels && source.conflictDeletionLabels.length > 0 && (
                    <SectionCard title={t.removedTitle} description={t.removedDescription}>
                      {sourceMarker}
                      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                        {source.conflictDeletionLabels.map((label) => (
                          <li key={label}>{label}</li>
                        ))}
                      </ul>
                    </SectionCard>
                  )}
                  {guest.document.pyroxene.resources &&
                    !(
                      hasResourceConflict &&
                      (source.id === currentResourceSource?.id || source.id === legacyResourceSource?.id)
                    ) && (
                      <SectionCard
                        title={t.currentResources}
                        description={account.resources ? t.chooseValue : t.noAccountResources}
                      >
                        {sourceMarker}
                        <ImportSourceComparison
                          name={`resources-${source.id}`}
                          selected={selection.resources ? "guest" : "account"}
                          onChange={(selected) => toggleUnique(source.id, "resources", null, selected === "guest")}
                          guestLabel={source.label}
                          guest={
                            <ResourceSourceSummary
                              resources={guest.document.pyroxene.resources}
                              inputAt={guest.document.pyroxene.resources.inputAt}
                            />
                          }
                          account={
                            account.resources ? (
                              <ResourceSourceSummary
                                resources={account.resources}
                                inputAt={account.resources.inputAt}
                              />
                            ) : (
                              <p className="text-sm text-muted-foreground">{t.noStoredResources}</p>
                            )
                          }
                        />
                      </SectionCard>
                    )}

                  {recordGroups.size > 0 && (
                    <SectionCard title={t.recordsTitle} description={t.recordsDescription}>
                      {sourceMarker}
                      <div className="space-y-3">
                        {[...recordGroups.entries()].map(([uid, records]) => {
                          const fingerprint = timelineGroupFingerprint(records);
                          const exact = accountRecordFingerprints.has(fingerprint);
                          const attendanceConflict =
                            guestRecordsById.get(uid)?.kind === "attendance" &&
                            account.records.some((record) => (record as { source?: unknown }).source === "attendance");
                          return (
                            <ImportCheckbox
                              key={uid}
                              checked={selection.recordUids.includes(uid)}
                              onChange={(checked) => toggleUnique(source.id, "recordUids", uid, checked)}
                              title={describeTimelineGroup(records, guestRecordsById, language)}
                              description={
                                exact ? t.sameRecord : attendanceConflict ? t.replacesAttendance : t.addToAccount
                              }
                            />
                          );
                        })}
                      </div>
                    </SectionCard>
                  )}

                  {guest.pyroxeneOptionsChanged && (
                    <SectionCard title={t.plannerSettings} description={t.chooseSettings}>
                      {sourceMarker}
                      <ImportSourceComparison
                        name={`options-${source.id}`}
                        selected={selection.options ? "guest" : "account"}
                        onChange={(selected) => toggleUnique(source.id, "options", null, selected === "guest")}
                        guestLabel={source.label}
                        guest={<PlannerOptionsSummary options={guest.document.pyroxene.options} />}
                        account={<PlannerOptionsSummary options={account.options} />}
                      />
                    </SectionCard>
                  )}

                  {(guest.favorites.length > 0 || Object.keys(guest.document.pyroxene.eventData).length > 0) && (
                    <SectionCard title={t.favoritesAndSettings} description={t.missingSelected}>
                      {sourceMarker}
                      <div className="space-y-3">
                        {guest.favorites.map((favorite) => {
                          const key = favoriteKey(favorite);
                          return (
                            <ImportCheckbox
                              key={key}
                              checked={selection.favorites.some((item) => favoriteKey(item) === key)}
                              onChange={(checked) => toggleUnique(source.id, "favorites", key, checked, favorite)}
                              title={accountNames.get(key) ?? t.favoriteStudent}
                              description={accountFavorites.has(key) ? t.alreadyFavorite : t.addFavorite}
                            />
                          );
                        })}
                        {Object.entries(guest.document.pyroxene.eventData)
                          .filter(([, state]) => !isEmptyPlannerStateEventData(state))
                          .map(([eventUid, state]) => (
                            <ImportCheckbox
                              key={eventUid}
                              checked={selection.eventUids.includes(eventUid)}
                              onChange={(checked) => toggleUnique(source.id, "eventUids", eventUid, checked)}
                              title={`${accountNames.get(eventUid) ?? t.recruitment} · ${guestEventPlanLabel(state, language)}`}
                              description={
                                account.eventData.some((item) => item.eventUid === eventUid)
                                  ? t.replacesTarget
                                  : t.addToAccount
                              }
                            />
                          ))}
                      </div>
                    </SectionCard>
                  )}

                  {missingSourceKeys.length > 0 && (
                    <SectionCard title={t.collectedRewards} description={t.missingRecordsSelected}>
                      {sourceMarker}
                      <div className="space-y-3">
                        {missingSourceKeys.length > 0 && (
                          <ImportCheckbox
                            checked={missingSourceKeys.every((key) => selection.sourceKeys.includes(key))}
                            onChange={(checked) => {
                              for (const key of missingSourceKeys) toggleUnique(source.id, "sourceKeys", key, checked);
                            }}
                            title={t.newCollected({ count: missingSourceKeys.length })}
                            description={t.addCollected}
                          />
                        )}
                        {existingSourceKeys.length > 0 && (
                          <ImportCheckbox
                            checked={existingSourceKeys.every((key) => selection.sourceKeys.includes(key))}
                            onChange={(checked) => {
                              for (const key of existingSourceKeys) toggleUnique(source.id, "sourceKeys", key, checked);
                            }}
                            title={t.existingCollected({ count: existingSourceKeys.length })}
                            description={t.alreadySaved}
                          />
                        )}
                      </div>
                    </SectionCard>
                  )}

                  {(guestShopPlans.length > 0 ||
                    (isComparing && Object.keys(guest.document.eventShops).length > 0)) && (
                    <SectionCard title={t.eventShopPlan} description={t.shopPlansDescription}>
                      {sourceMarker}
                      {isComparing && (
                        <div
                          aria-busy="true"
                          className="flex items-center gap-2 text-sm text-muted-foreground"
                          role="status"
                        >
                          <ArrowPathIcon className="size-4 animate-spin" /> {t.checkingAccountPlan}
                        </div>
                      )}
                      <div className="space-y-3">
                        {guestShopPlans.map((plan) => {
                          const row = comparisonResponse?.states.find(
                            (item) => item.shopStateUid === plan.shopStateUid,
                          );
                          const accountState = row?.status === "available" ? row.state : null;
                          const eventName = row?.eventName?.trim() || t.unknownEvent;
                          const comparisonStatus =
                            row?.status !== "available"
                              ? t.planUnchecked
                              : !row.state
                                ? t.planMissing
                                : eventShopStatesEqual(row.state, plan.state)
                                  ? t.planSame
                                  : t.planDifferent;
                          return (
                            <article key={plan.shopStateUid} className="space-y-3 rounded-lg border border-border p-4">
                              <h3 className="sr-only">{eventName}</h3>
                              <ImportCheckbox
                                checked={selection.eventShopUids.includes(plan.shopStateUid)}
                                disabled={!comparedShopStateUids.has(plan.shopStateUid)}
                                onChange={(checked) =>
                                  toggleUnique(source.id, "eventShopUids", plan.shopStateUid, checked)
                                }
                                title={`${eventName} · ${comparisonStatus}`}
                                description={
                                  !comparedShopStateUids.has(plan.shopStateUid)
                                    ? t.selectableAfterCheck
                                    : comparisonStatus === t.planSame
                                      ? t.samePlanSaved
                                      : t.savesBrowserPlan
                                }
                              />
                              <div className="grid gap-2 md:grid-cols-2">
                                {accountState && (
                                  <EventShopPlanSummary
                                    title={t.accountPlan}
                                    state={accountState}
                                    catalog={row?.status === "available" ? row.displayCatalog : null}
                                  />
                                )}
                                <EventShopPlanSummary
                                  title={t.browserPlan}
                                  state={plan.state}
                                  catalog={row?.status === "available" ? row.displayCatalog : null}
                                />
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </SectionCard>
                  )}

                  {apPlannerStateHasData(guest.document.ap) && (
                    <SectionCard title={t.apPlanner} description={t.apDescription}>
                      {sourceMarker}
                      <p className="mb-3 text-sm text-muted-foreground">
                        {JSON.stringify(guest.document.ap) === JSON.stringify(account.apPlanner)
                          ? t.apSame
                          : t.apReplaces}
                      </p>
                      <ImportSourceComparison
                        name={`ap-${source.id}`}
                        selected={selection.ap ? "guest" : "account"}
                        onChange={(selected) => toggleUnique(source.id, "ap", null, selected === "guest")}
                        guestLabel={source.label}
                        guest={<ApPlannerSummary state={guest.document.ap} timelineEvents={account.timelineEvents} />}
                        account={<ApPlannerSummary state={account.apPlanner} timelineEvents={account.timelineEvents} />}
                      />
                    </SectionCard>
                  )}
                </div>
              );
            })}

            {displayState.showFooter && importFooter}
          </>
        )}
      </div>
    </Page>
  );
}

function ImportSourceComparison({
  name,
  selected,
  onChange,
  guest,
  account,
  guestLabel,
}: {
  name: string;
  selected: "guest" | "account";
  onChange: (source: "guest" | "account") => void;
  guest: ReactNode;
  account: ReactNode;
  guestLabel?: string;
}) {
  const t = messages[useSiteLanguage()];
  return (
    <fieldset>
      <legend className="sr-only">
        {t.chooseLegend({ name: name.startsWith("resources") ? t.currentResources : t.plannerSettings })}
      </legend>
      <div className="grid gap-3 md:grid-cols-2">
        {(["guest", "account"] as const).map((source) => (
          <label
            key={source}
            className={cn(
              "flex cursor-pointer flex-col gap-3 rounded-lg border p-4 transition-colors",
              selected === source
                ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                : "border-border bg-card hover:bg-muted/50",
            )}
          >
            <span className="flex items-center gap-2 font-medium text-foreground">
              <input
                type="radio"
                name={`planner-import-${name}`}
                checked={selected === source}
                onChange={() => onChange(source)}
                className="size-4 border-input text-primary focus:ring-2 focus:ring-ring/30"
              />
              {source === "guest" ? (guestLabel ?? t.guestSource) : t.accountSource}
            </span>
            {source === "guest" ? guest : account}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ResourceConflictComparison({
  selected,
  guestResources,
  legacyResources,
  accountResources,
  onChange,
}: {
  selected: "current" | "legacy" | "account";
  guestResources: (PickupResources & { inputAt: string }) | null;
  legacyResources: (PickupResources & { inputAt: string }) | null;
  accountResources: (PickupResources & { inputAt: Date | string }) | null;
  onChange: (source: "current" | "legacy" | "account") => void;
}) {
  const t = messages[useSiteLanguage()];
  const resourceNote = (candidate: (PickupResources & { inputAt: string }) | null) => {
    if (!candidate || !accountResources) return undefined;
    const sameAmounts =
      candidate.pyroxene === accountResources.pyroxene &&
      candidate.oneTimeTicket === accountResources.oneTimeTicket &&
      candidate.tenTimeTicket === accountResources.tenTimeTicket;
    const candidateTime = new Date(candidate.inputAt).getTime();
    const accountTime = new Date(accountResources.inputAt).getTime();
    return !sameAmounts && candidateTime < accountTime ? t.olderResources : undefined;
  };
  const choices = [
    {
      id: "current" as const,
      label: t.guestSource,
      note: resourceNote(guestResources),
      content: guestResources ? (
        <ResourceSourceSummary resources={guestResources} inputAt={guestResources.inputAt} />
      ) : (
        <p className="text-sm text-muted-foreground">{t.noGuestResources}</p>
      ),
    },
    {
      id: "legacy" as const,
      label: t.legacySource,
      note: resourceNote(legacyResources),
      content: legacyResources ? (
        <ResourceSourceSummary resources={legacyResources} inputAt={legacyResources.inputAt} />
      ) : (
        <p className="text-sm text-muted-foreground">{t.noLegacyResources}</p>
      ),
    },
    {
      id: "account" as const,
      label: t.accountSource,
      content: accountResources ? (
        <ResourceSourceSummary resources={accountResources} inputAt={accountResources.inputAt} />
      ) : (
        <p className="text-sm text-muted-foreground">{t.noAccountResources}</p>
      ),
    },
  ];
  return (
    <fieldset>
      <legend className="sr-only">{t.resourceLegend}</legend>
      <div className="grid gap-3 md:grid-cols-3">
        {choices.map((choice) => (
          <label
            key={choice.id}
            className={cn(
              "flex cursor-pointer flex-col gap-3 rounded-lg border p-4 transition-colors",
              selected === choice.id
                ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                : "border-border bg-card hover:bg-muted/50",
            )}
          >
            <span className="flex min-h-10 items-start gap-2 text-sm font-medium leading-5 text-foreground">
              <input
                type="radio"
                name="planner-import-resource-conflict"
                checked={selected === choice.id}
                onChange={() => onChange(choice.id)}
                className="mt-0.5 size-4 shrink-0 border-input text-primary focus:ring-2 focus:ring-ring/30"
              />
              <span>
                {choice.label}
                {choice.note && (
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">{choice.note}</span>
                )}
              </span>
            </span>
            {choice.content}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ResourceSourceSummary({ resources, inputAt }: { resources: PickupResources; inputAt: Date | string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const items = [
    {
      resourceType: ResourceTypeEnum.Currency,
      itemUid: PYROXENE_RESOURCE_UIDS.pyroxene,
      label: t.pyroxene,
      value: resources.pyroxene,
      amount: (value: string) => t.pyroxeneAmount({ value }),
    },
    {
      resourceType: ResourceTypeEnum.Item,
      itemUid: PYROXENE_RESOURCE_UIDS.tenTimeTicket,
      label: t.tenTicket,
      value: resources.tenTimeTicket,
      amount: (value: string) => t.ticketAmount({ value }),
    },
    {
      resourceType: ResourceTypeEnum.Item,
      itemUid: PYROXENE_RESOURCE_UIDS.oneTimeTicket,
      label: t.oneTicket,
      value: resources.oneTimeTicket,
      amount: (value: string) => t.ticketAmount({ value }),
    },
  ];
  return (
    <span className="space-y-3">
      <span className="space-y-2">
        {items.map((item) => (
          <span key={item.itemUid} className="flex items-center gap-2.5">
            <ResourceCard resourceType={item.resourceType} itemUid={item.itemUid} name={item.label} size="sm" />
            <span className="min-w-0 flex-1 text-sm text-muted-foreground">{item.label}</span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
              {item.amount(item.value.toLocaleString(NUMBER_LOCALES[language]))}
            </span>
          </span>
        ))}
      </span>
      <span className="mt-2 block text-sm text-muted-foreground">
        {t.enteredAt({ time: dayjs(inputAt).format("MM/DD HH:mm") })}
      </span>
    </span>
  );
}

function PlannerOptionsSummary({ options }: { options: PyroxenePlannerOptions }) {
  const t = messages[useSiteLanguage()];
  const pickupChance = t.pickupChances[options.event.pickupChance];
  const raidTier = t.raidTiers[options.raid.tier];
  const tacticalLevel = t.tacticalLevels[options.tactical.level];
  return (
    <span className="space-y-1 text-sm">
      <span className="block font-medium text-foreground">{t.recruitmentGoal({ chance: pickupChance })}</span>
      <span className="block text-muted-foreground">{t.rankSummary({ raid: raidTier, tactical: tacticalLevel })}</span>
      <span className="block text-muted-foreground">
        {t.chargeSummary({ charges: options.consumption.apChargeCount, timeline: options.timeline.display.length })}
      </span>
      <span className="block text-muted-foreground">
        {t.chargeExceptions({ count: options.consumption.apChargeExceptions.length })}
      </span>
      {options.consumption.apChargeExceptions.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          {options.consumption.apChargeExceptions.map((exception) => (
            <li key={exception.uid}>
              {exception.startDate} ~ {exception.endDate} · {t.chargesPerDay({ count: exception.count })}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}

function ApPlannerSummary({
  state,
  timelineEvents,
}: {
  state: ApPlannerState | null;
  timelineEvents: readonly { uid: string; name: string }[];
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  if (!state || !apPlannerStateHasData(state)) {
    return <p className="text-sm text-muted-foreground">{t.noApState}</p>;
  }
  const names = new Map(timelineEvents.map(({ uid, name }) => [uid, name]));
  const plans = Object.entries(state.eventPlans).sort(([left], [right]) => {
    const leftName = names.get(left) ?? "";
    const rightName = names.get(right) ?? "";
    return leftName.localeCompare(rightName);
  });
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">{t.playConditions}</p>
      <p className="text-muted-foreground">
        {state.accountLevel === null ? t.noAccountLevel : t.accountLevel({ level: state.accountLevel })} ·{" "}
        {state.cafeRank === null ? t.noCafeRank : t.cafeRank({ rank: state.cafeRank })} ·{" "}
        {state.comfort === null ? t.comfortAtMax : t.comfort({ value: state.comfort.toLocaleString(NUMBER_LOCALES[language]) })}
      </p>
      <p className="font-medium">{t.apPlanCount({ count: plans.length })}</p>
      {plans.length > 0 ? (
        <ul className="space-y-1 text-muted-foreground">
          {plans.map(([eventUid, plan]) => (
            <li key={eventUid}>
              <ForeignText>{names.get(eventUid) ?? t.eventSchedulePending}</ForeignText> ·{" "}
              {plan.accessAt ? formatApShortDate(plan.accessAt, language) : t.noAccessTime}
            </li>
          ))}
        </ul>
      ) : null}
      {Object.keys(state).some(
        (key) => !["accountLevel", "cafeRank", "comfort", "tacticalApShopCount", "eventPlans"].includes(key),
      ) ? (
        <p className="text-xs text-muted-foreground">{t.olderInfoKept}</p>
      ) : null}
    </div>
  );
}

function ImportCheckbox({
  checked,
  disabled = false,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description: string;
}) {
  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className={cn(
        "w-full items-start rounded-lg border px-4 py-3 transition-colors",
        checked ? "border-primary/50 bg-primary/5" : "border-border bg-card hover:bg-muted/50",
      )}
      aria-label={title}
      label={
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">
            <ForeignText>{title}</ForeignText>
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>
        </span>
      }
    />
  );
}

type PlanReviewSection = { title: string; lines: string[] };

export function formatMinigamePlanSummary(
  state: Pick<EventShopState, "minigamePaymentQuantityMode" | "minigamePlayCount" | "minigameStartRound">,
  minigameType: EventShopPlanDisplayCatalog["minigameType"],
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  const treasureHunt = minigameType === "treasure_hunt";
  const paymentMode = (treasureHunt ? t.treasureCosts : t.minigameCosts)[state.minigamePaymentQuantityMode];
  return t.minigameSummary({ plays: state.minigamePlayCount.toLocaleString(NUMBER_LOCALES[language]), startRound: state.minigameStartRound.toLocaleString(NUMBER_LOCALES[language]), treasureHunt, cost: paymentMode }
  );
}

function visibleName(names: Record<string, string> | undefined, uid: string, fallback: string): string {
  return names?.[uid]?.trim() || fallback;
}

export function formatStudents(
  uids: readonly string[],
  catalog: EventShopPlanDisplayCatalog | null,
  language: SiteLanguage = "ko",
): string {
  const t = messages[language];
  if (uids.length === 0) return t.noStudentSelected;
  if (!catalog) return t.shopStudentsUnavailable;

  const names: string[] = [];
  let nonBonusStudentCount = 0;
  for (const uid of new Set(uids)) {
    const name = catalog.studentNamesByUid[uid]?.trim();
    if (name) names.push(name);
    else nonBonusStudentCount += 1;
  }
  if (names.length === 0) return t.onlyOtherStudents({ count: nonBonusStudentCount });
  return [names.join(" · "), ...(nonBonusStudentCount > 0 ? [t.otherStudents({ count: nonBonusStudentCount })] : [])].join(" · ");
}

function getPlanReviewSections(
  state: EventShopState,
  catalog: EventShopPlanDisplayCatalog | null,
  language: SiteLanguage,
): PlanReviewSection[] {
  const t = messages[language];
  const format = (value: number) => value.toLocaleString(NUMBER_LOCALES[language]);
  const itemUids = new Set([...Object.keys(state.itemQuantities), ...Object.keys(state.itemPurchaseDays)]);
  const purchases = [...itemUids]
    .filter((uid) => (state.itemQuantities[uid] ?? 0) > 0 || (state.itemPurchaseDays[uid] ?? 0) > 0)
    .map((uid) => {
      const name = visibleName(catalog?.shopItemNamesByUid, uid, t.unknownShopItem);
      const quantity = state.itemQuantities[uid] ?? 0;
      const days = state.itemPurchaseDays[uid] ?? 0;
      return `${name}: ${days > 0 ? t.dailyPurchase({ quantity: format(quantity), days: format(days) }) : t.purchaseCount({ quantity: format(quantity) })}`;
    });
  const owned = Object.entries(state.existingPaymentItemQuantities)
    .filter(([, quantity]) => quantity > 0)
    .map(
      ([uid, quantity]) =>
        `${visibleName(catalog?.resourceNamesByUid, uid, t.unknownResource)}: ${t.resourceCount({ quantity: format(quantity) })}`,
    );
  const overrides = Object.entries(state.overriddenRequiredQuantities).map(
    ([uid, quantity]) =>
      `${visibleName(catalog?.resourceNamesByUid, uid, t.unknownTargetResource)}: ${t.resourceCount({ quantity: format(quantity) })}`,
  );
  const bonusItems = [
    ...new Set([
      ...(catalog?.bonusResourceUids ?? []),
      ...Object.keys(state.selectedBonusStudentUidsByItem),
    ]),
  ];
  const bonuses =
    state.bonusStudentSelectionMode === "shared" || bonusItems.length === 0
      ? [formatStudents(state.selectedBonusStudentUids, catalog, language)]
      : bonusItems.map(
          (uid) =>
            `${visibleName(catalog?.bonusResourceNamesByUid, uid, t.unknownBonusResource)}: ${formatStudents(state.selectedBonusStudentUidsByItem[uid] ?? state.selectedBonusStudentUids, catalog, language)}`,
        );
  const stages = (catalog?.sweepStageUids ?? []).map(
    (uid) =>
      `${visibleName(catalog?.stageLabelsByUid, uid, t.unknownStage)}: ${state.enabledStages[uid] ? t.stageOn : t.stageOff}`,
  );
  const unknownStageCount = Object.keys(state.enabledStages).filter((uid) => !catalog?.stageLabelsByUid[uid]).length;
  if (unknownStageCount > 0) stages.push(t.unknownStages({ count: unknownStageCount }));
  const extraRuns = Object.entries(state.extraStageRuns)
    .filter(([, runs]) => runs > 0)
    .map(
      ([uid, runs]) => `${visibleName(catalog?.stageLabelsByUid, uid, t.unknownStage)}: ${t.extraRuns({ runs: format(runs) })}`,
    );
  const minigame =
    catalog && !catalog.hasMinigame
      ? state.minigamePlayCount > 0
        ? t.unknownMinigame({ plays: format(state.minigamePlayCount) })
        : t.noMinigame
      : formatMinigamePlanSummary(state, catalog?.minigameType, language);
  return [
    { title: t.purchaseTargetsTitle, lines: purchases.length ? purchases : [t.noPurchaseTargets] },
    { title: t.currentResources, lines: owned.length ? owned : [t.noOwnedResources] },
    { title: t.overridesTitle, lines: overrides.length ? overrides : [t.noOverrides] },
    {
      title: t.bonusStudentsTitle,
      lines: [
        t.selectionMode({ shared: state.bonusStudentSelectionMode === "shared" }),
        t.recruitedApplied({ applied: state.includeRecruitedStudents }),
        ...bonuses,
      ],
    },
    {
      title: t.stagePlanTitle,
      lines: [
        t.firstClear({ included: state.includeFirstClear }),
        ...(stages.length ? stages : [t.noQuestStages]),
        ...(extraRuns.length ? extraRuns : [t.noExtraRuns]),
      ],
    },
    { title: t.minigameTitle, lines: [minigame] },
  ];
}

function EventShopPlanSummary({
  title,
  state,
  catalog,
}: {
  title: string;
  state: EventShopState;
  catalog: EventShopPlanDisplayCatalog | null;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const sections = getPlanReviewSections(state, catalog, language);
  const itemCount = Object.values(state.itemQuantities).filter((quantity) => quantity > 0).length;
  const stageCount = Object.values(state.enabledStages).filter(Boolean).length;
  const currencyCount = Object.values(state.existingPaymentItemQuantities).filter((quantity) => quantity > 0).length;
  return (
    <details open className="rounded-md bg-muted/40 p-3">
      <summary className="cursor-pointer list-inside list-disc">
        <span className="font-medium text-foreground">{title}</span>
        <span className="ml-2 text-xs text-muted-foreground">{t.planCounts({ items: itemCount, stages: stageCount, currencies: currencyCount })}</span>
      </summary>
      {(!catalog || catalog.namesUnavailable) && <p className="mt-2 text-xs text-muted-foreground">{t.catalogUnavailable}</p>}
      <div className="mt-3 space-y-3 text-sm">
        {sections.map((section) => (
          <SummaryList key={section.title} title={section.title} lines={section.lines} empty={t.nothingEntered} />
        ))}
      </div>
    </details>
  );
}

function SummaryList({ title, lines, empty }: { title: string; lines: string[]; empty: string }) {
  const occurrences = new Map<string, number>();
  const keyedLines = (lines.length ? lines : [empty]).map((line) => {
    const occurrence = occurrences.get(line) ?? 0;
    occurrences.set(line, occurrence + 1);
    return { line, occurrence };
  });
  return (
    <section>
      <h4 className="text-xs font-semibold text-muted-foreground">{title}</h4>
      <ul className="mt-1 space-y-1 text-sm text-foreground">
        {keyedLines.map(({ line, occurrence }) => (
          <li key={`${title}:${line}:${occurrence}`} className="break-words">
            <ForeignText>{line}</ForeignText>
          </li>
        ))}
      </ul>
    </section>
  );
}
