import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Button } from "~/components/primitives";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  createGuestRecord,
  type GuestPyroxeneRecord,
  guestPyroxeneRecordToTimelineItems,
} from "~/domain/guest-pyroxene-planner";
import { sortPlannerStateTimelineRecords } from "~/domain/planner-state";
import {
  createOptimisticBuyTimelineItems,
  createOptimisticOtherTimelineItems,
  DEFAULT_BUY_PYROXENE_QUANTITY,
  extractPyroxeneTimelineBaseUid,
  normalizePyroxeneOneOffGainEditAt,
} from "~/domain/pyroxene-sources";
import { pyroxenePackageNameText } from "~/domain/pyroxene-text";
import type { PickupResources } from "~/domain/pyroxene-timeline";
import dayjs from "~/lib/dayjs";
import { updateGuestPlanner } from "~/lib/guest-planner.client";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { messages } from "~/messages/planner/planner-quick-edit";
import { resourceLabel } from "./PlannerCalendarWeek";

export type PlannerQuickEditEntry = {
  id: string;
  kind: "buy" | "other";
  date: string;
  // The stored instant, sent back unchanged when an edit leaves the date alone.
  eventAt: string;
  description: string;
  quantity: number;
  resources: PickupResources;
};

type PlannerQuickEditProps = {
  date: string;
  timeZone: string;
  entries: readonly PlannerQuickEditEntry[];
  isSignedIn: boolean;
  guestStorageStatus: "ready" | "memory" | "conflict" | "corrupt" | "unavailable" | "loading";
  initialKind?: PlannerQuickEditKind;
  initialEntry?: PlannerQuickEditEntry;
  onSaved?: () => void;
  onCancel?: () => void;
};

type SaveResponse = { success: boolean; error?: string; submissionId?: string };
export type PlannerQuickEditKind = "buy" | "other" | "package";
type PlannerPackageType = "half" | "full" | "ap";

export default function PlannerQuickEdit({
  date: selectedDate,
  timeZone,
  isSignedIn,
  guestStorageStatus,
  initialKind,
  initialEntry,
  onSaved,
  onCancel,
}: PlannerQuickEditProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const initialEntryId = initialEntry?.id ?? null;
  const initialEntryKind = initialEntry?.kind ?? null;
  const initialEntryDate = initialEntry?.date ?? null;
  const initialEntryEventAt = initialEntry?.eventAt ?? null;
  const initialEntryDescription = initialEntry?.description ?? null;
  const initialEntryQuantity = initialEntry?.quantity ?? null;
  const initialEntryPyroxene = initialEntry?.resources.pyroxene ?? null;
  const initialEntryOneTimeTicket = initialEntry?.resources.oneTimeTicket ?? null;
  const initialEntryTenTimeTicket = initialEntry?.resources.tenTimeTicket ?? null;
  const initialEntrySnapshot = useMemo(() => {
    if (
      initialEntryId === null ||
      initialEntryKind === null ||
      initialEntryDate === null ||
      initialEntryEventAt === null ||
      initialEntryDescription === null ||
      initialEntryQuantity === null ||
      initialEntryPyroxene === null ||
      initialEntryOneTimeTicket === null ||
      initialEntryTenTimeTicket === null
    ) {
      return null;
    }

    return {
      id: initialEntryId,
      kind: initialEntryKind,
      date: initialEntryDate,
      eventAt: initialEntryEventAt,
      description: initialEntryDescription,
      quantity: initialEntryQuantity,
      resources: {
        pyroxene: initialEntryPyroxene,
        oneTimeTicket: initialEntryOneTimeTicket,
        tenTimeTicket: initialEntryTenTimeTicket,
      },
    };
  }, [
    initialEntryId,
    initialEntryKind,
    initialEntryDate,
    initialEntryEventAt,
    initialEntryDescription,
    initialEntryQuantity,
    initialEntryPyroxene,
    initialEntryOneTimeTicket,
    initialEntryTenTimeTicket,
  ]);
  const fetcher = useFetcher();
  const submissionIdRef = useRef<string | null>(null);
  const pendingAnalyticsAction = useRef<"create" | "create_package" | "update" | null>(null);
  const [kind, setKind] = useState<PlannerQuickEditKind>(() => initialEntrySnapshot?.kind ?? initialKind ?? "buy");
  const [packageType, setPackageType] = useState<PlannerPackageType>("half");
  const [editingId, setEditingId] = useState<string | null>(() => initialEntrySnapshot?.id ?? null);
  const [date, setDate] = useState(() => initialEntrySnapshot?.date ?? selectedDate);
  const [quantity, setQuantity] = useState(() =>
    String(initialEntrySnapshot?.quantity ?? DEFAULT_BUY_PYROXENE_QUANTITY),
  );
  const [description, setDescription] = useState(() => initialEntrySnapshot?.description ?? "");
  const [resources, setResources] = useState<PickupResources>(
    () => initialEntrySnapshot?.resources ?? { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 },
  );
  const [savingGuest, setSavingGuest] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const response = fetcher.data as SaveResponse | undefined;

  const resetForm = useCallback(
    (nextKind: PlannerQuickEditKind = kind) => {
      setEditingId(null);
      setKind(nextKind);
      setPackageType("half");
      setDate(selectedDate);
      setQuantity(String(DEFAULT_BUY_PYROXENE_QUANTITY));
      setDescription("");
      setResources({ pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 });
      setMessage("");
      setMessageIsError(false);
    },
    [kind, selectedDate],
  );

  useEffect(() => {
    const nextKind = initialEntrySnapshot?.kind ?? initialKind ?? "buy";
    setEditingId(initialEntrySnapshot?.id ?? null);
    setKind(nextKind);
    setPackageType("half");
    setDate(initialEntrySnapshot?.date ?? selectedDate);
    setQuantity(String(initialEntrySnapshot?.quantity ?? DEFAULT_BUY_PYROXENE_QUANTITY));
    setDescription(initialEntrySnapshot?.kind === "other" ? initialEntrySnapshot.description : "");
    setResources(initialEntrySnapshot?.resources ?? { pyroxene: 0, oneTimeTicket: 0, tenTimeTicket: 0 });
    setMessage("");
    setMessageIsError(false);
  }, [initialEntrySnapshot, initialKind, selectedDate]);

  useEffect(() => {
    if (!isSignedIn || fetcher.state !== "idle" || !response || response.submissionId !== submissionIdRef.current) {
      return;
    }
    submissionIdRef.current = null;
    setMessage(response.success ? t.saved : (response.error ?? t.saveFailed));
    setMessageIsError(!response.success);
    if (response.success) {
      if (pendingAnalyticsAction.current) {
        trackGoogleAnalyticsEvent("planner_saved", { action: pendingAnalyticsAction.current });
      }
      pendingAnalyticsAction.current = null;
      resetForm(kind);
      setMessage(t.saved);
      onSaved?.();
    }
  }, [fetcher.state, isSignedIn, kind, onSaved, resetForm, response, t]);

  function handleCancel() {
    if (fetcher.state !== "idle" || savingGuest) return;
    if (onCancel) {
      onCancel();
      return;
    }
    resetForm(initialEntrySnapshot?.kind ?? initialKind ?? "buy");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    if (isSignedIn && fetcher.state !== "idle") return;
    if (!isSignedIn && savingGuest) return;
    if (!isSignedIn && guestStorageStatus !== "ready" && guestStorageStatus !== "memory") {
      setMessage(t.unreadable);
      setMessageIsError(true);
      return;
    }

    const numericQuantity = Number(quantity);
    const numericResources: PickupResources = {
      pyroxene: Number(resources.pyroxene),
      oneTimeTicket: Number(resources.oneTimeTicket),
      tenTimeTicket: Number(resources.tenTimeTicket),
    };
    if (
      kind === "buy" &&
      (!Number.isSafeInteger(numericQuantity) || numericQuantity < 1 || numericQuantity > 10_000_000)
    ) {
      setMessage(t.checkQuantity);
      setMessageIsError(true);
      return;
    }
    if (
      kind === "other" &&
      (!description.trim() ||
        description.trim().length > 200 ||
        Object.values(numericResources).some(
          (value) => !Number.isSafeInteger(value) || value < 0 || value > 10_000_000,
        ) ||
        Object.values(numericResources).every((value) => value === 0))
    ) {
      setMessage(t.checkNameAndResources);
      setMessageIsError(true);
      return;
    }

    const dateAtDisplayNoon = dayjs.tz(`${date}T12:00:00`, timeZone);
    if (!dateAtDisplayNoon.isValid()) {
      setMessage(t.checkDate);
      setMessageIsError(true);
      return;
    }
    // An edit that leaves the date alone sends the stored instant, so the entry keeps its recorded time whatever the
    // display time zone (see normalizePyroxeneOneOffGainEditAt).
    const dateInstant =
      editingId !== null && initialEntrySnapshot?.id === editingId && date === initialEntrySnapshot.date
        ? initialEntrySnapshot.eventAt
        : dateAtDisplayNoon.toISOString();
    const submissionId = crypto.randomUUID();
    const analyticsAction = editingId ? "update" : kind === "package" ? "create_package" : "create";
    const formData = new FormData(form);
    formData.set("intent", editingId ? "update" : kind === "package" ? "create-package" : "create");
    formData.set("kind", kind);
    formData.set("dateInstant", dateInstant);
    formData.set("submissionId", submissionId);
    if (editingId) formData.set("uid", editingId);
    if (kind === "package") formData.set("packageType", packageType);

    if (isSignedIn) {
      submissionIdRef.current = submissionId;
      pendingAnalyticsAction.current = analyticsAction;
      setMessage("");
      fetcher.submit(formData, { method: "post" });
      return;
    }

    setSavingGuest(true);
    setMessage("");
    let changed = false;
    try {
      const newRecord: GuestPyroxeneRecord | null = editingId
        ? null
        : kind === "buy"
          ? (createGuestRecord({
              kind: "buy",
              quantity: numericQuantity,
              date: dateInstant,
              repeatType: "fixed_days",
              monthlyCount: 1,
            }) as GuestPyroxeneRecord)
          : kind === "other"
            ? (createGuestRecord({
                kind: "other",
                resources: numericResources,
                description: description.trim(),
                date: dateInstant,
              }) as GuestPyroxeneRecord)
            : packageType === "ap"
              ? (createGuestRecord({
                  kind: "apPackage",
                  startDate: dateInstant,
                  autoRepurchase: false,
                }) as GuestPyroxeneRecord)
              : (createGuestRecord({
                  kind: "monthlyPackage",
                  startDate: dateInstant,
                  packageType,
                  autoRepurchase: false,
                }) as GuestPyroxeneRecord);
      const snapshot = await updateGuestPlanner((current) => {
        const currentRecords = current.document.pyroxene.records;
        if (!editingId && newRecord) {
          changed = true;
          return {
            ...current,
            document: {
              ...current.document,
              pyroxene: {
                ...current.document.pyroxene,
                records: sortPlannerStateTimelineRecords([
                  ...currentRecords,
                  ...guestPyroxeneRecordToTimelineItems(newRecord).map(({ userId: _userId, ...item }) => item),
                ]),
              },
            },
          };
        }
        const baseRecords = currentRecords.filter((record) => extractPyroxeneTimelineBaseUid(record.uid) === editingId);
        const untouchedRecords = currentRecords.filter(
          (record) => extractPyroxeneTimelineBaseUid(record.uid) !== editingId,
        );
        const records = baseRecords.map((record) => {
          // Keeps the recorded instant while the date stays on the same game day, as the account edit does.
          const eventAt = normalizePyroxeneOneOffGainEditAt(dateInstant, record.eventAt);
          if (kind === "buy" && record.source === "buy") {
            changed = true;
            const [item] = createOptimisticBuyTimelineItems(numericQuantity, new Date(dateInstant), {
              uid: record.uid,
              repeatType: "fixed_days",
            });
            return { ...item, eventAt };
          }
          if (kind === "other" && record.source === "other") {
            changed = true;
            const [item] = createOptimisticOtherTimelineItems(
              numericResources,
              description.trim(),
              new Date(dateInstant),
              record.uid,
            );
            return { ...item, eventAt };
          }
          return record;
        });
        return changed
          ? {
              ...current,
              document: {
                ...current.document,
                pyroxene: {
                  ...current.document.pyroxene,
                  records: sortPlannerStateTimelineRecords([...untouchedRecords, ...records]),
                },
              },
            }
          : current;
      });

      if (snapshot.status === "corrupt") {
        setMessage(t.notSavedUnreadable);
        setMessageIsError(true);
        return;
      }
      if (snapshot.status === "conflict") {
        setMessage(t.changedElsewhere);
        setMessageIsError(true);
        return;
      }
      if (snapshot.status === "unavailable") {
        setMessage(t.storageUnavailable);
        setMessageIsError(true);
        return;
      }
      if (!changed) {
        setMessage(t.entryMissing);
        setMessageIsError(true);
        return;
      }
      if (snapshot.status === "memory") {
        trackGoogleAnalyticsEvent("planner_saved", { action: analyticsAction });
        if (newRecord) setEditingId(newRecord.recordId);
        setMessage(t.memoryOnly);
        setMessageIsError(false);
        return;
      }
      trackGoogleAnalyticsEvent("planner_saved", { action: analyticsAction });
      setMessage(t.saved);
      setMessageIsError(false);
      resetForm(kind);
      setMessage(t.saved);
      onSaved?.();
    } catch {
      setMessage(t.planSaveFailed);
      setMessageIsError(true);
    } finally {
      setSavingGuest(false);
    }
  }

  const pending = savingGuest || fetcher.state !== "idle";
  const guestCanSave = isSignedIn || guestStorageStatus === "ready" || guestStorageStatus === "memory";
  const formTitle = editingId
    ? kind === "buy"
      ? t.editBuy
      : t.editCustom
    : kind === "buy"
      ? t.buy
      : kind === "other"
        ? t.addCustom
        : t.startPackage;

  return (
    <section aria-labelledby="planner-quick-edit-title" className="space-y-4">
      <div>
        <h3 id="planner-quick-edit-title" className="text-base font-semibold">
          {formTitle}
        </h3>
      </div>

      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        {kind === "package" ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t.packageProduct}</legend>
            <input type="hidden" name="packageType" value={packageType} />
            <div className="grid gap-2 sm:grid-cols-3 sm:[&:lang(en)>button]:px-1 sm:[&:lang(en)>button]:text-xs">
              {(
                [
                  ["half", "하프 패키지"],
                  ["full", "청휘석 패키지"],
                  ["ap", "AP 패키지"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  text={pyroxenePackageNameText(label, language)}
                  variant={packageType === value ? "primary" : "secondary"}
                  size="sm"
                  fullWidth
                  pressed={packageType === value}
                  disabled={pending}
                  onClick={() => setPackageType(value)}
                  className="min-h-11 whitespace-normal"
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{t.renewalHint}</p>
          </fieldset>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>{kind === "package" ? t.startDate : t.date}</span>
            <input
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              type="date"
              name="date"
              value={date}
              required
              onChange={(event) => setDate(event.currentTarget.value)}
            />
          </label>
          {kind === "buy" ? (
            <label className="block space-y-1 text-sm">
              <span>{t.quantity}</span>
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="number"
                name="quantity"
                min={1}
                max={10_000_000}
                step={1}
                value={quantity}
                required
                onChange={(event) => setQuantity(event.currentTarget.value)}
              />
            </label>
          ) : kind === "other" ? (
            <label className="block space-y-1 text-sm">
              <span>{t.entryName}</span>
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="text"
                name="description"
                maxLength={200}
                value={description}
                required
                onChange={(event) => setDescription(event.currentTarget.value)}
              />
            </label>
          ) : (
            <div className="hidden sm:block" aria-hidden="true" />
          )}
        </div>
        {kind === "other" ? (
          <div className="grid gap-3 sm:grid-cols-3 sm:[&:lang(en)_span]:flex sm:[&:lang(en)_span]:min-h-8 sm:[&:lang(en)_span]:items-end sm:[&:lang(en)_span]:text-xs">
            {(["pyroxene", "oneTimeTicket", "tenTimeTicket"] as const).map((resource) => (
              <label key={resource} className="block space-y-1 text-sm">
                <span>{resourceLabel(resource, language)}</span>
                <input
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  type="number"
                  name={resource}
                  min={0}
                  max={10_000_000}
                  step={1}
                  value={resources[resource]}
                  required
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    setResources((current) => ({ ...current, [resource]: value }));
                  }}
                />
              </label>
            ))}
          </div>
        ) : null}
        {!isSignedIn && !guestCanSave ? (
          <p className="text-sm text-destructive" role="alert">
            {guestStorageStatus === "loading" ? t.loadingPlan : t.unreadable}
          </p>
        ) : null}
        {message ? (
          <p
            className={`text-sm ${messageIsError ? "text-destructive" : "text-muted-foreground"}`}
            role={messageIsError ? "alert" : "status"}
          >
            {message}
          </p>
        ) : null}
        <div data-page-bottom-bar="" className="sticky bottom-0 z-layer-navigation flex flex-col-reverse gap-2 border-t border-border bg-[var(--planner-detail-bg)] py-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            text={t.cancel}
            variant="default"
            size="sm"
            disabled={pending}
            onClick={handleCancel}
            fullWidth
            className="sm:w-fit"
          />
          <Button
            type="submit"
            text={pending ? t.saving : editingId ? t.saveChanges : t.save}
            variant="primary"
            size="sm"
            disabled={pending || !guestCanSave}
            fullWidth
            className="sm:w-fit"
          />
        </div>
      </form>
    </section>
  );
}
