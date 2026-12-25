import { ArchiveBoxIcon, HomeModernIcon, KeyIcon, Squares2X2Icon } from "@heroicons/react/16/solid";
import { useId, useState } from "react";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { API_AUDIT_HISTORY_DIRECT_SOURCES, type InventoryAuditChange } from "~/domain/api-audit-history";
import { type Change, getChangedValues } from "~/domain/data-history";
import { type ApiScope, getDeveloperScopeSummary, getUserScopeSummary } from "~/domain/mollulog-api-spec";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getApiScopeText } from "~/locales/api-scope-messages";
import { messages } from "~/messages/data-connection/history-list";
import type { ApiAuditEvent } from "~/models/mollulog-api";
import { TierFace } from "../connect._components/TierFace";

/** A change row whose label is a game name, which can be in another language than the page. */
type HistoryChange = Change & { labelLang?: GameTextLanguage };

export default function HistoryList({
  events,
  studentsByUid,
  itemNamesByUid,
  inventoryNamesByKey,
  apiKeysByUid,
}: {
  events: ApiAuditEvent[];
  studentsByUid: Record<string, GameText>;
  itemNamesByUid: Record<string, GameText>;
  inventoryNamesByKey: Record<string, GameText>;
  apiKeysByUid: Record<string, KeyMetadata>;
}) {
  const t = messages[useSiteLanguage()];
  const displayTimeZone = useDisplayTimeZone();

  return (
    <div className="flex flex-col gap-v2-block-gap">
      {groupEventsByDate(events, displayTimeZone).map(({ date, events: groupedEvents }) => (
        <section key={date} className="flex flex-col gap-1">
          <h2 className="px-1 text-xs font-semibold tabular-nums text-v2-fg-secondary">{date}</h2>
          <ol className="rounded-lg bg-v2-surface py-0.5" aria-label={t.listLabel({ date })}>
            {groupedEvents.map((event) => (
              <HistoryEvent
                key={`${event.kind}-${event.id}`}
                event={event}
                timeZone={displayTimeZone}
                studentName={event.studentUid ? (studentsByUid[event.studentUid] ?? null) : null}
                itemNamesByUid={itemNamesByUid}
                inventoryNamesByKey={inventoryNamesByKey}
                apiKeysByUid={apiKeysByUid}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function formatDate(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}/${part("month")}/${part("day")}`;
}

function groupEventsByDate(events: ApiAuditEvent[], timeZone: string) {
  const dates = new Map<string, ApiAuditEvent[]>();
  for (const event of events) {
    const date = formatDate(event.createdAt, timeZone);
    const group = dates.get(date) ?? [];
    group.push(event);
    dates.set(date, group);
  }
  return [...dates].map(([date, groupedEvents]) => ({ date, events: groupedEvents }));
}

type KeyMetadata = {
  scopes: ApiScope[];
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

function HistoryEvent({
  event,
  timeZone,
  studentName,
  itemNamesByUid,
  inventoryNamesByKey,
  apiKeysByUid,
}: {
  event: ApiAuditEvent;
  timeZone: string;
  studentName: GameText | null;
  itemNamesByUid: Record<string, GameText>;
  inventoryNamesByKey: Record<string, GameText>;
  apiKeysByUid: Record<string, KeyMetadata>;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const inventoryTitle =
    event.inventory === "resource" ? t.ownedResources : event.inventory === "furniture" ? t.ownedFurniture : null;
  const changes: HistoryChange[] =
    event.kind === "student"
      ? getChangedValues(event.beforeState, event.afterState, language)
      : event.kind === "inventory"
        ? getInventoryChanges(event, inventoryTitle ?? "", inventoryNamesByKey, language)
        : [];
  const groups = [...new Set(changes.map(({ group }) => group))];
  const recruitmentChange = changes.find(({ key }) => key === "recruited");
  const subject =
    event.kind === "connection"
      ? event.action === "connected"
        ? t.connected
        : event.action === "scopes_expanded"
          ? t.scopesExpanded
          : event.action === "disconnected"
            ? t.disconnected
            : t.unknownAction
      : event.kind === "key"
        ? event.action === "issued"
          ? t.keyIssued
          : event.action === "updated"
            ? t.keyUpdated
            : event.action === "revoked"
              ? t.keyRevoked
              : t.unknownKeyAction
        : recruitmentChange
          ? recruitmentChange.after
            ? t.recruitedAdded
            : t.recruitedRemoved
          : event.kind === "inventory"
            ? t.itemsChanged({ count: changes.length })
            : groups.join(" · ");
  const writtenName =
    event.kind === "connection" ? event.oauthApplicationName : event.kind === "key" ? event.apiKeyName : null;
  const title =
    event.kind === "connection" ? (
      writtenName ? (
        <ForeignText>{writtenName}</ForeignText>
      ) : (
        t.noApplicationName
      )
    ) : event.kind === "key" ? (
      writtenName ? (
        <ForeignText>{writtenName}</ForeignText>
      ) : (
        t.noKeyName
      )
    ) : event.kind === "inventory" ? (
      (inventoryTitle ?? t.noDataName)
    ) : studentName ? (
      <span lang={gameTextLang(studentName)}>{gameTextValue(studentName)}</span>
    ) : (
      t.noStudent
    );
  const actorName = event.oauthApplicationName ?? event.apiKeyName;
  const time = new Intl.DateTimeFormat(NUMBER_LOCALES[language], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(new Date(event.createdAt));

  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-1 px-3 py-2.5 sm:grid-cols-[2.5rem_2rem_minmax(0,1fr)_auto]">
      <div className="col-start-2 row-start-1 flex items-start justify-between gap-3 sm:contents">
        <time
          dateTime={event.createdAt}
          className="shrink-0 text-xs tabular-nums text-v2-fg-tertiary sm:col-start-1 sm:row-start-1 sm:pt-1.5"
        >
          {time}
        </time>
        <div className="flex min-w-0 max-w-40 flex-col items-end gap-1 text-right sm:col-start-4 sm:row-start-1">
          <span className="rounded-md bg-v2-inset px-2 py-0.5 text-xs text-v2-fg-secondary">
            {event.kind === "key" ? t.keyManagement : getHistorySource(event.source, language)}
          </span>
          {(event.kind === "student" || event.kind === "inventory") && event.source === "api" ? (
            <p className="flex min-w-0 items-center justify-end gap-1 break-words text-xs text-v2-fg-tertiary">
              {event.oauthApplicationUid ? (
                <Squares2X2Icon className="size-3.5 shrink-0" aria-hidden="true" />
              ) : event.apiKeyUid ? (
                <KeyIcon className="size-3.5 shrink-0" aria-hidden="true" />
              ) : null}
              {actorName ? <ForeignText>{actorName}</ForeignText> : t.noActor}
            </p>
          ) : null}
        </div>
      </div>
      <div className="col-start-1 row-start-2 shrink-0 sm:col-start-2 sm:row-start-1">
        {event.kind === "connection" ? (
          <SubjectIcon Icon={Squares2X2Icon} />
        ) : event.kind === "key" ? (
          <SubjectIcon Icon={KeyIcon} />
        ) : event.kind === "inventory" ? (
          <SubjectIcon Icon={event.inventory === "furniture" ? HomeModernIcon : ArchiveBoxIcon} />
        ) : (
          <StudentThumb
            studentUid={event.studentUid && studentName ? event.studentUid : null}
            name={gameTextValue(studentName) ?? ""}
            nameLanguage={gameTextLang(studentName)}
            variant={null}
            small
            showCaption={false}
            showRecruitmentLabel={false}
          />
        )}
      </div>
      <div className="col-start-2 row-start-2 min-w-0 sm:col-start-3 sm:row-start-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="break-words text-sm font-semibold text-v2-fg">{title}</h3>
          <span className="text-xs text-v2-fg-tertiary">{subject}</span>
        </div>
        {event.kind === "connection" ? (
          <ConnectionSummary event={event} timeZone={timeZone} />
        ) : event.kind === "key" ? (
          <KeySummary
            event={event}
            metadata={event.apiKeyUid ? apiKeysByUid[event.apiKeyUid] : undefined}
            timeZone={timeZone}
          />
        ) : (
          <ChangedValues changes={changes} itemNamesByUid={itemNamesByUid} />
        )}
      </div>
    </li>
  );
}

function getHistorySource(source: string, language: SiteLanguage) {
  const { sources } = messages[language];
  if (source === "api") return sources.api;
  if (source === "oauth_connection") return sources.connection;
  if (source === "sync_draft") return sources.draft;
  if (source === "recruitment_result") return sources.recruitment;
  if ((API_AUDIT_HISTORY_DIRECT_SOURCES as readonly string[]).includes(source)) return sources.direct;
  return sources.unknown;
}

// The scopes the event stored; rows written before events stored scopes fall back to the key's current scopes.
function KeySummary({ event, metadata, timeZone }: { event: ApiAuditEvent; metadata?: KeyMetadata; timeZone: string }) {
  const isKnownAction = event.action === "issued" || event.action === "updated" || event.action === "revoked";
  const language = useSiteLanguage();
  const t = messages[language];
  const eventScopes = event.scopes ?? metadata?.scopes;
  const scopes =
    isKnownAction && eventScopes ? getDeveloperScopeSummary(eventScopes, getApiScopeText(language).names) : null;
  const date = !metadata
    ? null
    : event.action === "revoked"
      ? t.issuedAt({ date: formatDate(metadata.createdAt, timeZone) })
      : t.expiresAt({ date: formatDate(metadata.expiresAt, timeZone) });
  return (
    <p className="mt-1 break-words text-sm text-v2-fg-secondary">
      {scopes ? (date ? `${scopes} · ${date}` : scopes) : t.noKeyInfo}
    </p>
  );
}

function ConnectionSummary({ event, timeZone }: { event: ApiAuditEvent; timeZone: string }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const scopes = event.scopes ? getUserScopeSummary(event.scopes, getApiScopeText(language).userLabel) : null;
  return (
    <p className="mt-1 break-words text-sm text-v2-fg-secondary">
      {scopes || t.noScopes}
      {event.action === "disconnected" && event.grantCreatedAt
        ? ` · ${t.connectedAt({ date: formatDate(event.grantCreatedAt, timeZone) })}`
        : null}
      {event.disconnectReason === "application_deleted" ? ` · ${t.applicationDeleted}` : null}
    </p>
  );
}

function SubjectIcon({ Icon }: { Icon: React.ElementType }) {
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-v2-inset">
      <Icon className="size-4 text-v2-fg-secondary" aria-hidden="true" />
    </span>
  );
}

function ChangedValues({
  changes,
  itemNamesByUid,
}: {
  changes: HistoryChange[];
  itemNamesByUid: Record<string, GameText>;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  if (changes.length === 0) return <p className="mt-1 text-sm text-v2-fg-secondary">{t.noChanges}</p>;
  const multipleGroups = new Set(changes.map(({ group }) => group)).size > 1;
  return (
    <div className="mt-1">
      <p className="break-words text-sm leading-6">
        {changes.slice(0, 2).map((change, index) => (
          <span key={change.key}>
            {index > 0 ? <span className="mx-1.5 text-v2-fg-tertiary">·</span> : null}
            <span className="text-v2-fg-secondary">
              {multipleGroups ? `${change.group} · ` : ""}
              {changeLabel(change, itemNamesByUid, language)}{" "}
            </span>
            <span className="text-v2-fg-secondary">
              <span className="sr-only">{t.before}</span>
              {renderAuditValue(change.key, change.before, language)}
            </span>
            <span className="text-v2-fg-tertiary"> → </span>
            <span className="font-semibold text-v2-fg">
              <span className="sr-only">{t.after}</span>
              {renderAuditValue(change.key, change.after, language)}
            </span>
          </span>
        ))}
      </p>
      {changes.length > 2 ? (
        <>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded(!expanded)}
            className={cn(
              "mt-1 cursor-pointer rounded-sm text-xs text-v2-fg-secondary underline hover:text-v2-fg v2-interaction-transition",
              v2FocusRing,
            )}
          >
            {expanded ? t.collapse : t.showChanges({ count: changes.length })}
          </button>
          {expanded ? (
            <div id={detailsId} className="mt-2 rounded-md bg-v2-inset p-3">
              <table className="w-full table-fixed text-left text-xs sm:text-sm">
                <caption className="sr-only">{t.allChanges}</caption>
                <thead className="text-xs text-v2-fg-tertiary">
                  <tr>
                    <th scope="col" className="w-1/2 pb-2 pr-3 font-normal">
                      {t.fieldColumn}
                    </th>
                    <th scope="col" className="pb-2 pr-2 font-normal">
                      {t.beforeColumn}
                    </th>
                    <th scope="col" className="pb-2 font-normal">
                      {t.afterColumn}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((change) => (
                    <tr key={change.key}>
                      <th scope="row" className="break-words py-1 pr-3 align-top font-normal text-v2-fg">
                        {multipleGroups ? (
                          <span className="block text-xs text-v2-fg-tertiary">{change.group}</span>
                        ) : null}
                        {changeLabel(change, itemNamesByUid, language)}
                      </th>
                      <td className="break-words py-1 pr-2 align-top text-v2-fg-secondary">
                        {renderAuditValue(change.key, change.before, language)}
                      </td>
                      <td className="break-words py-1 align-top font-semibold text-v2-fg">
                        {renderAuditValue(change.key, change.after, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function changeLabel(change: HistoryChange, itemNamesByUid: Record<string, GameText>, language: SiteLanguage) {
  if (!change.key.startsWith("gift:")) {
    return change.labelLang ? <span lang={change.labelLang}>{change.label}</span> : change.label;
  }
  const name = itemNamesByUid[change.label];
  if (!name) return messages[language].noGift;
  const nameLang = gameTextLang(name);
  return nameLang ? <span lang={nameLang}>{gameTextValue(name)}</span> : gameTextValue(name);
}

/** An inventory change as rows of the change table: a quantity the Sensei did not hold counts as 0. */
function getInventoryChanges(
  event: ApiAuditEvent,
  group: string,
  inventoryNamesByKey: Record<string, GameText>,
  language: SiteLanguage,
): HistoryChange[] {
  const t = messages[language];
  return (event.inventoryChanges ?? []).map((change: InventoryAuditChange) => {
    const key = `${event.inventory === "furniture" ? "furniture" : change.type}:${change.uid}`;
    return {
      key: `inventory:${key}`,
      group,
      label:
        gameTextValue(inventoryNamesByKey[key] ?? null) ??
        (event.inventory === "furniture" ? t.noFurniture : t.noResource),
      labelLang: gameTextLang(inventoryNamesByKey[key]),
      before: change.before ?? 0,
      after: change.after ?? 0,
    };
  });
}

function renderAuditValue(key: string, value: unknown, language: SiteLanguage): React.ReactNode {
  const t = messages[language];
  if (value === null || value === undefined) return t.notSet;
  if (key === "recruited" && typeof value === "boolean") return value ? t.recruited : t.notRecruited;
  if ((key === "tier" || key === "targetTier") && typeof value === "number") {
    return <TierFace tier={Math.min(value, 5)} />;
  }
  if ((key === "weaponTier" || key === "targetWeaponTier") && typeof value === "number") {
    return value === 0 ? t.notEquipped : <TierFace tier={5 + value} />;
  }
  if (typeof value !== "number" && typeof value !== "string") return t.unreadableValue;
  return key.startsWith("gift:") || key.startsWith("inventory:") ? t.quantity({ value }) : String(value);
}
