import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useFetcher, useNavigate } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  computeRaidClearResult,
  type RaidRecordDefenseType,
  type RaidRecordRaidType,
  type RaidRecordScoreMode,
  type RaidRecordServer,
} from "~/domain/raid-record";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import type { RaidRecordTableRowView, RaidRecordTableView } from "~/views/raid-records";
import { PageActionBar } from "../../layout/PageActionBar";
import { v2FocusRing } from "../../layout/styles";
import { useV2Page } from "../../layout/V2Page";
import { Button, v2ButtonClassName } from "../../primitives/Button";
import { Checkbox } from "../../primitives/Checkbox";
import { Dialog } from "../../primitives/Dialog";
import { SegmentedControl } from "../../primitives/SegmentedControl";
import { Select } from "../../primitives/Select";
import { StatusNotice } from "../../primitives/StatusNotice";
import {
  type NumberInputFlowNavigationInputProps,
  useNumberInputFlowNavigation,
} from "../../primitives/use-number-input-flow-navigation";
import { DigitsInput } from "./DigitsInput";
import {
  DefenseTypeLabel,
  LiveLabel,
  RaidBossBackdrop,
  RaidBossName,
  RaidRankTierBadge,
  RankStatusPill,
  rankStatusLabel,
} from "./RaidRecordBits";
import {
  formatRaidClearResult,
  formatRaidRank,
  formatRaidScore,
  raidRecordServerLabel,
  raidRecordTypeLabel,
} from "./raid-record-format";
import {
  forgetStoredRaidTableDrafts,
  initialRaidTableDraft,
  isRaidTableRankChanged,
  isRaidTableRowChanged,
  isRaidTableScoreChanged,
  isRaidTableTotalScoreChanged,
  mergeStoredRaidTableDrafts,
  type RaidTableCellError,
  type RaidTableDraft,
  type RaidTableRowStatus,
  raidTableDraftStorageKey,
  raidTableErrorLabel,
  raidTableRowErrors,
  raidTableRowStatus,
  raidTableShowsTotal,
  restoreRaidTableDrafts,
  type StoredRaidTableDrafts,
  toRaidTableSubmissionRow,
} from "./raid-record-table-state";

export type RaidRecordTableRowError = {
  seasonIndex: number;
  field: "score" | "totalScore" | "rank";
  defenseType?: RaidRecordDefenseType;
  message: string;
};

export type RaidRecordTableActionData =
  | {
      ok: false;
      // A failure of the whole table, shown above it.
      message: string | null;
      rowErrors: RaidRecordTableRowError[];
    }
  | { ok: true; redirectTo: string };

function serverOptions(language: SiteLanguage) {
  return (["kr", "jp"] as const).map((value) => ({ value, label: raidRecordServerLabel(value, language) }));
}

const messages = defineMessages({
  ko: {
    server: "서버",
    raid: "레이드",
    unrecordedOnly: "기록하지 않은 시즌만",
    undo: "되돌리기",
    restored: (count: number) => `저장하지 않은 기록 ${count}개를 불러왔어요.`,
    noUnrecorded: "기록하지 않은 시즌이 없어요",
    noSeasons: "기록할 수 있는 시즌이 없어요",
    caption: (raidType: string) => `${raidType} 시즌별 점수와 순위`,
    season: "시즌",
    boss: "보스",
    rank: "순위",
    rankSuffix: "위",
    rankPlaceholder: "",
    score: "점수",
    difficultyAndTime: "난이도 · 클리어 시간",
    defenseTypeColumn: (number: number) => `방어 타입 ${number}`,
    total: "합산",
    status: "상태",
    details: "상세",
    edited: (count: number) => `수정한 기록 ${count}개`,
    errorCount: (count: number) => `오류 ${count}개`,
    moreErrors: " 외",
    cancel: "취소",
    saving: "저장 중…",
    save: "저장",
    leaveTitle: "저장하지 않고 나갈까요?",
    leaveDescription: "저장하지 않은 기록이 있어요.",
    keepEditing: "계속 편집",
    leave: "저장하지 않고 나가기",
    totalScoreInput: (season: number) => `#${season} 합산 점수`,
    rankInput: (season: number) => `#${season} 순위`,
    scoreInput: (season: number) => `#${season} 점수`,
    defenseScoreInput: (season: number, defenseType: string) => `#${season} ${defenseType} 점수`,
    switchToDefenseTypes: "방어 타입별로 입력",
    switchToTotal: "합산 점수로 입력",
    switchToDefenseTypesLabel: (season: number) => `#${season} 방어 타입별로 입력`,
    switchToTotalLabel: (season: number) => `#${season} 합산 점수로 입력`,
    previousRank: (rank: string) => `이전 ${rank}`,
    newRecord: "새 기록",
    changed: "바뀐 값",
    statusChange: (from: string, to: string) => `${from}에서 ${to}으로`,
    notEditable: "표에서 고칠 수 없는 기록이에요.",
    openEditor: "수정 화면에서 보기",
    loadMore: "아래로 스크롤하면 이전 시즌을 더 불러와요",
  },
  en: {
    server: "Server",
    raid: "Raid",
    unrecordedOnly: "Unrecorded seasons only",
    undo: "Undo",
    restored: (count: number) => (count === 1 ? "Restored 1 unsaved record." : `Restored ${count} unsaved records.`),
    noUnrecorded: "Every season has a record.",
    noSeasons: "No seasons to record yet.",
    caption: (raidType: string) => `${raidType} scores and ranks by season`,
    season: "Season",
    boss: "Boss",
    rank: "Rank",
    // English writes "#" before a rank, so the field has no unit after it.
    rankSuffix: "",
    // Without a unit inside the field, the empty field says what it takes.
    rankPlaceholder: "Rank",
    score: "Score",
    difficultyAndTime: "Difficulty · Clear Time",
    defenseTypeColumn: (number: number) => `Defense Type ${number}`,
    total: "Total",
    status: "Status",
    details: "Details",
    edited: (count: number) => `Edited records: ${count}`,
    errorCount: (count: number) => `Errors: ${count}`,
    moreErrors: ", and more",
    cancel: "Cancel",
    saving: "Saving…",
    save: "Save",
    leaveTitle: "Leave without saving?",
    leaveDescription: "You have unsaved records.",
    keepEditing: "Keep editing",
    leave: "Leave without saving",
    totalScoreInput: (season: number) => `#${season} total score`,
    rankInput: (season: number) => `#${season} rank`,
    scoreInput: (season: number) => `#${season} score`,
    defenseScoreInput: (season: number, defenseType: string) => `#${season} ${defenseType} score`,
    // Short enough for the total column, which is as narrow as in Korean.
    switchToDefenseTypes: "By defense type",
    switchToTotal: "Enter total",
    switchToDefenseTypesLabel: (season: number) => `#${season} Enter scores by defense type`,
    switchToTotalLabel: (season: number) => `#${season} Enter total score`,
    previousRank: (rank: string) => `Was ${rank}`,
    newRecord: "New record",
    changed: "Changed",
    statusChange: (from: string, to: string) => `${from} to ${to}`,
    notEditable: "This record can't be edited in the table.",
    openEditor: "Open its edit screen",
    loadMore: "Scroll down to load earlier seasons",
  },
});

// Rows render in pages, so a server with a hundred seasons does not mount a hundred rows of inputs at once.
const ROWS_PER_PAGE = 30;
// Below these widths the columns no longer fit, and each season becomes a card.
// The fixed columns plus room for the boss column (thumbnail and a short name) and the box padding.
const TABLE_MIN_WIDTH: Record<RaidRecordRaidType, number> = { total_assault: 840, elimination: 960 };

function useWidthAtLeast(minWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const apply = (width: number) => setWide(width >= minWidth);
    apply(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => apply(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [minWidth]);
  return { ref, wide };
}

type RowModel = {
  row: RaidRecordTableRowView;
  draft: RaidTableDraft;
  changed: boolean;
  errors: RaidTableCellError[];
  status: RaidTableRowStatus;
};

function cellError(model: RowModel, field: "score" | "totalScore" | "rank", defenseType?: RaidRecordDefenseType) {
  const firstDefenseType = model.row.season.scoreDefenseTypes[0]?.defenseType;
  return model.errors.find(
    (error) =>
      error.field === field &&
      (field !== "score" ||
        error.defenseType === defenseType ||
        (error.defenseType === undefined && defenseType === firstDefenseType)),
  );
}

function tableTo(username: string, server: RaidRecordServer, raidType: RaidRecordRaidType) {
  return `/@${username}/raids/table?server=${server}&type=${raidType}`;
}

// "표로 입력": every started season of one server and raid type, with the score and rank of each, saved all at once.
export function RaidRecordTable({
  view,
  username,
  listTo,
}: {
  view: RaidRecordTableView;
  username: string;
  listTo: string;
}) {
  const { server, raidType, rows, now } = view;
  const language = useSiteLanguage();
  const text = messages[language];
  const { stacked } = useV2Page();
  const navigate = useNavigate();
  const fetcher = useFetcher<RaidRecordTableActionData>();
  const { getInputProps } = useNumberInputFlowNavigation({ enterMovesDown: true });
  const { ref: layoutRef, wide } = useWidthAtLeast(TABLE_MIN_WIDTH[raidType]);
  const filterId = useId();

  const [drafts, setDrafts] = useState<Record<number, RaidTableDraft>>({});
  const [serverErrors, setServerErrors] = useState<RaidRecordTableRowError[]>([]);
  const [onlyUnrecorded, setOnlyUnrecorded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ROWS_PER_PAGE);
  const savingRef = useRef(false);
  // Drafts are written to the browser only after the kept ones are read, so the first empty render never erases them.
  const [draftsLoaded, setDraftsLoaded] = useState(false);
  // The seasons restored on opening, which 되돌리기 puts back to what is saved.
  const [restoredSeasons, setRestoredSeasons] = useState<number[]>([]);
  // The seasons edited in this tab. Only these are written to the browser, so a row restored here but changed later in
  // another tab is never overwritten with the copy this tab read.
  const editedSeasonsRef = useRef(new Set<number>());
  // The drafts of the save in flight, forgotten in the browser once it succeeds.
  const submittedDraftsRef = useRef<Record<number, RaidTableDraft>>({});
  const storageKey = raidTableDraftStorageKey(username, server, raidType);

  // Every access to the kept drafts goes through here: unreadable storage or a malformed entry keeps nothing, and the
  // table still works without the copy kept across reloads.
  const updateStoredDrafts = useCallback(
    (update: (stored: unknown) => StoredRaidTableDrafts | null) => {
      try {
        const current = window.localStorage.getItem(storageKey);
        const next = update(current ? JSON.parse(current) : null);
        if (next) window.localStorage.setItem(storageKey, JSON.stringify(next));
        else window.localStorage.removeItem(storageKey);
      } catch {
        // Nothing kept, or nothing to keep.
      }
    },
    [storageKey],
  );

  // Read once per table: the page remounts the table for another server or raid type, and a revalidation after a failed
  // save must not announce the drafts on screen as restored. Kept rows that no longer apply are dropped here.
  const initialRowsRef = useRef(rows);
  useEffect(() => {
    let restored: Record<number, RaidTableDraft> = {};
    updateStoredDrafts((stored) => {
      restored = restoreRaidTableDrafts(initialRowsRef.current, stored);
      return mergeStoredRaidTableDrafts(null, initialRowsRef.current, restored);
    });
    setDrafts(restored);
    setRestoredSeasons(Object.keys(restored).map(Number));
    setDraftsLoaded(true);
  }, [updateStoredDrafts]);

  // Writes only the rows edited in this tab, so a second tab on the same table keeps its own rows.
  useEffect(() => {
    if (!draftsLoaded) return;
    const edited = Object.fromEntries(
      Object.entries(drafts).filter(([seasonIndex]) => editedSeasonsRef.current.has(Number(seasonIndex))),
    );
    updateStoredDrafts((stored) => mergeStoredRaidTableDrafts(stored, rows, edited));
  }, [draftsLoaded, updateStoredDrafts, rows, drafts]);

  useEffect(() => {
    if (fetcher.state !== "idle") return;
    if (fetcher.data?.ok) {
      // Forgotten before leaving, so a saved row is never offered again, even after its record is deleted. The save
      // flag stays set, so the leave guard lets the move through.
      updateStoredDrafts((stored) => forgetStoredRaidTableDrafts(stored, submittedDraftsRef.current));
      navigate(fetcher.data.redirectTo);
      return;
    }
    savingRef.current = false;
    if (fetcher.data) setServerErrors(fetcher.data.rowErrors);
  }, [fetcher.state, fetcher.data, updateStoredDrafts, navigate]);

  const models = useMemo(
    () =>
      rows.map((row): RowModel => {
        const draft = drafts[row.season.seasonIndex] ?? initialRaidTableDraft(row);
        const changed = isRaidTableRowChanged(row, draft);
        const errors = [
          ...raidTableRowErrors(row, draft, language),
          ...serverErrors
            .filter((error) => error.seasonIndex === row.season.seasonIndex)
            .map(({ field, defenseType, message }) => ({ field, defenseType, message })),
        ];
        return { row, draft, changed, errors, status: raidTableRowStatus(row, draft, now) };
      }),
    [rows, drafts, serverErrors, now, language],
  );

  const changedModels = models.filter((model) => model.changed);
  const errorEntries = changedModels.flatMap((model) =>
    model.errors.map((error) => raidTableErrorLabel(model.row, error, language)),
  );
  const uniqueErrorLabels = [...new Set(errorEntries)];
  const dirty = changedModels.length > 0;

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !savingRef.current &&
      `${currentLocation.pathname}${currentLocation.search}` !== `${nextLocation.pathname}${nextLocation.search}`,
  );
  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const updateDraft = useCallback((row: RaidRecordTableRowView, change: (draft: RaidTableDraft) => RaidTableDraft) => {
    const seasonIndex = row.season.seasonIndex;
    editedSeasonsRef.current.add(seasonIndex);
    // An edited row is the Sensei's input now, so 되돌리기 leaves it as it is.
    setRestoredSeasons((current) =>
      current.includes(seasonIndex) ? current.filter((s) => s !== seasonIndex) : current,
    );
    setDrafts((current) => ({ ...current, [seasonIndex]: change(current[seasonIndex] ?? initialRaidTableDraft(row)) }));
    setServerErrors((current) => current.filter((error) => error.seasonIndex !== seasonIndex));
  }, []);
  const setScore = (row: RaidRecordTableRowView, defenseType: RaidRecordDefenseType, score: number | null) =>
    updateDraft(row, (draft) => ({ ...draft, scores: { ...draft.scores, [defenseType]: score } }));
  const setRank = (row: RaidRecordTableRowView, rank: number | null) =>
    updateDraft(row, (draft) => ({ ...draft, rank }));
  const setTotalScore = (row: RaidRecordTableRowView, totalScore: number | null) =>
    updateDraft(row, (draft) => ({ ...draft, totalScore }));
  const setScoreMode = (row: RaidRecordTableRowView, scoreMode: RaidRecordScoreMode) =>
    updateDraft(row, (draft) => ({ ...draft, scoreMode }));

  const filtered = onlyUnrecorded
    ? models.filter((model) => (!model.row.record && !model.row.unavailableRecordUid) || model.changed)
    : models;
  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.slice(visibleCount);

  const saving = fetcher.state !== "idle";
  const canSave = dirty && uniqueErrorLabels.length === 0 && !saving;
  const save = () => {
    if (!canSave) return;
    savingRef.current = true;
    submittedDraftsRef.current = Object.fromEntries(
      changedModels.map((model) => [model.row.season.seasonIndex, model.draft]),
    );
    fetcher.submit(
      { server, raidType, rows: changedModels.map((model) => toRaidTableSubmissionRow(model.row, model.draft)) },
      { method: "post", encType: "application/json" },
    );
  };

  const cellProps: CellContext = { username, getInputProps, setScore, setTotalScore, setScoreMode, setRank };
  const pageMessage = fetcher.state === "idle" && fetcher.data && !fetcher.data.ok ? fetcher.data.message : null;

  return (
    <div className={cn("flex flex-col gap-v2-block-gap", stacked && "pb-28")}>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label={text.server}
          value={server}
          options={serverOptions(language)}
          onChange={(value) => navigate(tableTo(username, value, raidType))}
        />
        <SegmentedControl
          label={text.raid}
          value={raidType}
          onChange={(value) => navigate(tableTo(username, server, value))}
          options={(["total_assault", "elimination"] as const).map((type) => ({
            value: type,
            label: raidRecordTypeLabel(type, language),
          }))}
        />
        <span className="ml-auto">
          <Checkbox id={filterId} checked={onlyUnrecorded} onCheckedChange={setOnlyUnrecorded}>
            <span className="text-v2-fg-secondary">{text.unrecordedOnly}</span>
          </Checkbox>
        </span>
      </div>

      {restoredSeasons.length > 0 && dirty ? (
        <StatusNotice
          tone="neutral"
          className="items-center"
          action={
            <Button
              size="sm"
              onClick={() => {
                // Only the restored rows go back; a row typed since the notice keeps its value.
                updateStoredDrafts((stored) =>
                  forgetStoredRaidTableDrafts(
                    stored,
                    Object.fromEntries(
                      restoredSeasons.flatMap((seasonIndex) => {
                        const draft = drafts[seasonIndex];
                        return draft ? [[seasonIndex, draft]] : [];
                      }),
                    ),
                  ),
                );
                setDrafts((current) =>
                  Object.fromEntries(
                    Object.entries(current).filter(([seasonIndex]) => !restoredSeasons.includes(Number(seasonIndex))),
                  ),
                );
                setRestoredSeasons([]);
              }}
            >
              {text.undo}
            </Button>
          }
        >
          {text.restored(restoredSeasons.length)}
        </StatusNotice>
      ) : null}

      {pageMessage ? (
        <StatusNotice tone="danger" boxed>
          {pageMessage}
        </StatusNotice>
      ) : null}

      <div ref={layoutRef} className="min-w-0">
        {visible.length === 0 ? (
          <p className="rounded-lg bg-v2-surface px-v2-block-p py-10 text-center text-sm text-v2-fg-secondary">
            {onlyUnrecorded ? text.noUnrecorded : text.noSeasons}
          </p>
        ) : wide ? (
          <div className="rounded-lg bg-v2-surface px-2 py-1">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">{text.caption(raidRecordTypeLabel(raidType, language))}</caption>
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-v2-divider [&>th]:px-2 [&>th]:py-2 [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-v2-fg-secondary">
                  <th scope="col" className="w-px text-left">
                    {text.season}
                  </th>
                  <th scope="col" className="text-left">
                    {text.boss}
                  </th>
                  <th scope="col" className="w-36 text-right">
                    {text.rank}
                  </th>
                  {raidType === "total_assault" ? (
                    <>
                      <th scope="col" className="w-40 text-right">
                        {text.score}
                      </th>
                      <th scope="col" className="w-40 text-left">
                        {text.difficultyAndTime}
                      </th>
                    </>
                  ) : (
                    <>
                      {[1, 2, 3].map((index) => (
                        <th key={index} scope="col" className="w-28 text-left">
                          {text.defenseTypeColumn(index)}
                        </th>
                      ))}
                      <th scope="col" className="w-28 text-right">
                        {text.total}
                      </th>
                    </>
                  )}
                  <th scope="col" className="w-28 text-left">
                    {text.status}
                  </th>
                  <th scope="col" className="w-14">
                    <span className="sr-only">{text.details}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((model) => (
                  <TableRow key={model.row.season.seasonIndex} model={model} context={cellProps} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="flex flex-col gap-2" aria-label={text.caption(raidRecordTypeLabel(raidType, language))}>
            {visible.map((model) => (
              <SeasonCard key={model.row.season.seasonIndex} model={model} context={cellProps} />
            ))}
          </ul>
        )}
        {remaining.length > 0 ? (
          <LoadMore
            from={remaining[0].row.season.seasonIndex}
            to={remaining[remaining.length - 1].row.season.seasonIndex}
            onLoad={() => setVisibleCount((count) => count + ROWS_PER_PAGE)}
          />
        ) : null}
      </div>

      <PageActionBar
        placement={stacked ? "fixed" : "sticky"}
        summary={text.edited(changedModels.length)}
        note={
          uniqueErrorLabels.length > 0 ? (
            <span className="text-v2-danger">
              {text.errorCount(uniqueErrorLabels.length)}
              {stacked
                ? ""
                : ` · ${uniqueErrorLabels.slice(0, 3).join(", ")}${uniqueErrorLabels.length > 3 ? text.moreErrors : ""}`}
            </span>
          ) : null
        }
      >
        <Link to={listTo} className={v2ButtonClassName()}>
          {text.cancel}
        </Link>
        <Button variant="primary" disabled={!canSave} onClick={save}>
          {saving ? text.saving : text.save}
        </Button>
      </PageActionBar>

      <Dialog open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title={text.leaveTitle} size="sm">
        <p className="text-sm text-v2-fg-secondary">{text.leaveDescription}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => blocker.reset?.()}>{text.keepEditing}</Button>
          <Button
            variant="danger"
            onClick={() => {
              // Forgotten here: the page leaves before the effect that writes the drafts would run. Rows another tab
              // keeps stay.
              updateStoredDrafts((stored) => forgetStoredRaidTableDrafts(stored, drafts));
              setDrafts({});
              blocker.proceed?.();
            }}
          >
            {text.leave}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------------

type CellContext = {
  username: string;
  getInputProps: (options?: { disabled?: boolean }) => NumberInputFlowNavigationInputProps;
  setScore: (row: RaidRecordTableRowView, defenseType: RaidRecordDefenseType, score: number | null) => void;
  setTotalScore: (row: RaidRecordTableRowView, totalScore: number | null) => void;
  setScoreMode: (row: RaidRecordTableRowView, scoreMode: RaidRecordScoreMode) => void;
  setRank: (row: RaidRecordTableRowView, rank: number | null) => void;
};

function editTo(username: string, uid: string) {
  return `/@${username}/raids/${uid}/edit`;
}

function CellHint({ id, children, danger = false }: { id?: string; children: ReactNode; danger?: boolean }) {
  return (
    <span
      id={id}
      className={cn(
        // Wraps inside its column: a long message must not widen the column and squeeze the boss column.
        "mt-0.5 block text-right text-[0.6875rem] leading-[0.875rem] whitespace-normal",
        danger ? "font-semibold text-v2-danger" : "text-v2-fg-tertiary",
      )}
    >
      {children}
    </span>
  );
}

function ScoreCell({
  model,
  defenseType,
  context,
  label,
}: {
  model: RowModel;
  defenseType: RaidRecordDefenseType;
  context: CellContext;
  label: string;
}) {
  const errorId = useId();
  const language = useSiteLanguage();
  const text = messages[language];
  const { row, draft } = model;
  const error = cellError(model, "score", defenseType);
  const disabled = row.unavailableRecordUid !== null;
  return (
    <span className="block">
      <DigitsInput
        aria-label={label}
        placeholder={text.score}
        value={draft.scores[defenseType] ?? null}
        onValueChange={(value) => context.setScore(row, defenseType, value)}
        changed={isRaidTableScoreChanged(row, draft, defenseType)}
        invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        disabled={disabled}
        {...context.getInputProps({ disabled })}
      />
      {error ? (
        <CellHint id={errorId} danger>
          {error.message}
        </CellHint>
      ) : null}
    </span>
  );
}

// The total of an elimination row that shows it alone.
function TotalScoreCell({ model, context }: { model: RowModel; context: CellContext }) {
  const errorId = useId();
  const language = useSiteLanguage();
  const text = messages[language];
  const { row, draft } = model;
  const error = cellError(model, "totalScore");
  const disabled = row.unavailableRecordUid !== null;
  return (
    <span className="block">
      <DigitsInput
        aria-label={text.totalScoreInput(row.season.seasonIndex)}
        value={draft.totalScore}
        onValueChange={(value) => context.setTotalScore(row, value)}
        changed={isRaidTableTotalScoreChanged(row, draft)}
        invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        disabled={disabled}
        {...context.getInputProps({ disabled })}
      />
      {error ? (
        <CellHint id={errorId} danger>
          {error.message}
        </CellHint>
      ) : null}
    </span>
  );
}

// Switches an elimination row between the scores per defense type and the total alone. The other side keeps its values.
function ScoreModeSwitch({ model, context }: { model: RowModel; context: CellContext }) {
  const { row, draft } = model;
  const showsTotal = raidTableShowsTotal(row, draft);
  const text = messages[useSiteLanguage()];
  return (
    <button
      type="button"
      onClick={() => context.setScoreMode(row, showsTotal ? "defense_type" : "total")}
      disabled={row.unavailableRecordUid !== null}
      aria-label={
        showsTotal
          ? text.switchToDefenseTypesLabel(row.season.seasonIndex)
          : text.switchToTotalLabel(row.season.seasonIndex)
      }
      className={cn(
        "cursor-pointer rounded-sm text-[0.6875rem] leading-4 font-medium whitespace-nowrap text-v2-link underline decoration-transparent hover:decoration-current disabled:cursor-not-allowed disabled:text-v2-fg-disabled disabled:no-underline v2-interaction-transition",
        v2FocusRing,
      )}
    >
      {showsTotal ? text.switchToDefenseTypes : text.switchToTotal}
    </button>
  );
}

// A card leads with the rank, so its badge follows the input and the input lines up with the card's left edge.
function RankCell({
  model,
  context,
  badgeAfter = false,
}: {
  model: RowModel;
  context: CellContext;
  badgeAfter?: boolean;
}) {
  const errorId = useId();
  const language = useSiteLanguage();
  const text = messages[language];
  const { row, draft } = model;
  const error = cellError(model, "rank");
  const changed = isRaidTableRankChanged(row, draft);
  const disabled = row.unavailableRecordUid !== null;
  const previous = changed && row.record?.rank != null ? row.record.rank : null;
  return (
    <span className="block">
      <span className={cn("flex items-center gap-1.5", badgeAfter && "flex-row-reverse")}>
        {/* A fixed slot, so the input keeps its width while the typed rank moves in and out of a tier. */}
        <span className="flex w-6.5 shrink-0 justify-center">
          <RaidRankTierBadge
            server={row.season.server}
            raidType={row.season.raidType}
            seasonIndex={row.season.seasonIndex}
            rank={draft.rank}
          />
        </span>
        <DigitsInput
          aria-label={text.rankInput(row.season.seasonIndex)}
          suffix={text.rankSuffix}
          placeholder={text.rankPlaceholder || undefined}
          value={draft.rank}
          onValueChange={(value) => context.setRank(row, value)}
          changed={changed}
          invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          disabled={disabled}
          containerClassName="min-w-0 flex-1"
          {...context.getInputProps({ disabled })}
        />
      </span>
      {error ? (
        <CellHint id={errorId} danger>
          {error.message}
        </CellHint>
      ) : previous !== null ? (
        <CellHint>{text.previousRank(formatRaidRank(previous, language))}</CellHint>
      ) : null}
    </span>
  );
}

// The difficulty and clear time of a total assault row's score, saved or changed.
function ClearResult({ model }: { model: RowModel }) {
  const language = useSiteLanguage();
  const { row, draft } = model;
  const defenseType = row.season.scoreDefenseTypes[0]?.defenseType;
  if (!defenseType) return <span className="text-v2-fg-tertiary">–</span>;
  const score = draft.scores[defenseType] ?? null;
  if (score === null) return <span className="text-v2-fg-tertiary">–</span>;
  const result = computeRaidClearResult(row.season, score);
  return <span>{result ? formatRaidClearResult(result.difficulty, result.clearTimeMs, language) : "–"}</span>;
}

function NeutralPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-h-5 items-center rounded bg-v2-inset px-1.5 text-xs font-semibold whitespace-nowrap text-v2-fg-secondary">
      {children}
    </span>
  );
}

function StatusCell({ status }: { status: RaidTableRowStatus }) {
  const language = useSiteLanguage();
  const text = messages[language];
  switch (status.kind) {
    case "none":
      return null;
    case "saved":
      return <RankStatusPill status={status.status} />;
    case "new":
      return <NeutralPill>{text.newRecord}</NeutralPill>;
    case "changed":
      return <NeutralPill>{text.changed}</NeutralPill>;
    case "transition":
      return (
        <span className="inline-flex items-center gap-1 text-xs text-v2-fg-tertiary">
          <span className="sr-only">
            {text.statusChange(rankStatusLabel(status.from, language), rankStatusLabel(status.to, language))}
          </span>
          {/* The English statuses are wider than the column, so they wrap. */}
          <span aria-hidden="true" className={cn("inline-flex items-center gap-1", language === "en" && "flex-wrap")}>
            <RankStatusPill status={status.from} />→<RankStatusPill status={status.to} />
          </span>
        </span>
      );
  }
}

// An elimination row shows each defense type above its score input, so its boss line leaves them out.
function SeasonBoss({ row, showDefenseTypes = true }: { row: RaidRecordTableRowView; showDefenseTypes?: boolean }) {
  const language = useSiteLanguage();
  const { season } = row;
  return (
    <span className="relative flex min-w-0 items-center gap-2">
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-2 font-semibold text-v2-fg">
          <span className="truncate">
            <RaidBossName boss={season.boss} />
          </span>
          {season.ongoing ? <LiveLabel /> : null}
        </span>
        <span className="flex min-w-0 items-center gap-x-2 overflow-hidden text-[0.6875rem] whitespace-nowrap text-v2-fg-tertiary">
          {season.terrain ? <span>{gameTerms[language].terrain[season.terrain]}</span> : null}
          {showDefenseTypes
            ? season.displayDefenseTypes.map((defenseType) => (
                <DefenseTypeLabel key={defenseType} defenseType={defenseType} />
              ))
            : null}
        </span>
      </span>
    </span>
  );
}

// An elimination row puts each defense type above its score input. The cells right of the scores leave the same space
// above themselves, so every number in the row sits on the input line.
const DEFENSE_LABEL_SLOT = "block h-4 text-[0.6875rem] leading-4";
// The height of a score input with its border, for text that sits beside one.
const INPUT_LINE = "flex min-h-[calc(var(--spacing-v2-input-min)+2px)] items-center";

// The sum of an elimination row's scores.
function EliminationTotal({ model }: { model: RowModel }) {
  const language = useSiteLanguage();
  const entered = model.row.season.scoreDefenseTypes.flatMap(({ defenseType }) => {
    const score = model.draft.scores[defenseType];
    return score == null ? [] : [score];
  });
  return (
    <span className="block text-right">
      {entered.length === 0 ? (
        <span className={cn(INPUT_LINE, "justify-end text-v2-fg-tertiary")}>–</span>
      ) : (
        <span className={cn(INPUT_LINE, "justify-end font-semibold text-v2-fg tabular-nums")}>
          {formatRaidScore(
            entered.reduce((sum, score) => sum + score, 0),
            language,
          )}
        </span>
      )}
    </span>
  );
}

function UnavailableNote({ username, uid }: { username: string; uid: string }) {
  const text = messages[useSiteLanguage()];
  return (
    <span className="text-xs text-v2-fg-tertiary">
      {text.notEditable}{" "}
      <Link
        to={editTo(username, uid)}
        className="font-medium text-v2-link underline-offset-2 underline decoration-transparent hover:decoration-current v2-interaction-transition"
      >
        {text.openEditor}
      </Link>
    </span>
  );
}

// Leaves the defense-type label space above a cell of an elimination row.
function InputLine({ aligned, children }: { aligned: boolean; children: ReactNode }) {
  if (!aligned) return <>{children}</>;
  return (
    <span className="flex flex-col gap-0.5">
      <span aria-hidden="true" className={DEFENSE_LABEL_SLOT} />
      {children}
    </span>
  );
}

function TableRow({ model, context }: { model: RowModel; context: CellContext }) {
  const language = useSiteLanguage();
  const text = messages[language];
  const { row } = model;
  const { season } = row;
  const empty = !row.record && !model.changed;
  const recordUid = row.record?.uid ?? row.unavailableRecordUid;
  const elimination = season.raidType === "elimination";
  // Cells that line up with the score inputs: top-aligned, below the defense-type label space.
  const inputLineCell = elimination ? "align-top!" : undefined;
  return (
    <tr
      className={cn(
        "[&>td]:border-b [&>td]:border-v2-divider [&>td]:px-2 [&>td]:py-1.5 [&>td]:align-middle [&>td]:whitespace-nowrap [&>td]:tabular-nums last:[&>td]:border-b-0",
        "[&:has(input:focus)>td]:bg-v2-accent-subtle",
      )}
    >
      <td className={cn("font-semibold", empty ? "text-v2-fg-tertiary" : "text-v2-fg")}>#{season.seasonIndex}</td>
      <td className="relative max-w-0 overflow-hidden">
        <RaidBossBackdrop bossUid={season.boss.uid} />
        <SeasonBoss row={row} showDefenseTypes={season.raidType === "total_assault"} />
        {row.unavailableRecordUid ? (
          <span className="relative block">
            <UnavailableNote username={context.username} uid={row.unavailableRecordUid} />
          </span>
        ) : null}
      </td>
      <td className={inputLineCell}>
        <InputLine aligned={elimination}>
          <RankCell model={model} context={context} />
        </InputLine>
      </td>
      {season.raidType === "total_assault" ? (
        <>
          <td>
            {season.scoreDefenseTypes[0] ? (
              <ScoreCell
                model={model}
                defenseType={season.scoreDefenseTypes[0].defenseType}
                context={context}
                label={text.scoreInput(season.seasonIndex)}
              />
            ) : null}
          </td>
          <td className="text-xs text-v2-fg-secondary">
            <ClearResult model={model} />
          </td>
        </>
      ) : (
        <>
          {raidTableShowsTotal(row, model.draft) ? (
            <td colSpan={3} className="align-top!">
              <InputLine aligned>
                <span className={INPUT_LINE}>
                  <ScoreModeSwitch model={model} context={context} />
                </span>
              </InputLine>
            </td>
          ) : (
            [0, 1, 2].map((index) => {
              const entry = season.scoreDefenseTypes[index];
              return (
                <td key={index} className="align-top!">
                  {entry ? (
                    <span className="flex flex-col gap-0.5">
                      <DefenseTypeLabel
                        defenseType={entry.defenseType}
                        className={cn(DEFENSE_LABEL_SLOT, "flex text-v2-fg-secondary")}
                      />
                      <ScoreCell
                        model={model}
                        defenseType={entry.defenseType}
                        context={context}
                        label={text.defenseScoreInput(
                          season.seasonIndex,
                          gameTerms[language].defenseType[entry.defenseType],
                        )}
                      />
                    </span>
                  ) : null}
                </td>
              );
            })
          )}
          <td className={inputLineCell}>
            {raidTableShowsTotal(row, model.draft) ? (
              <InputLine aligned>
                <TotalScoreCell model={model} context={context} />
              </InputLine>
            ) : (
              <span className="flex flex-col gap-0.5">
                <span className={cn(DEFENSE_LABEL_SLOT, "flex justify-end")}>
                  <ScoreModeSwitch model={model} context={context} />
                </span>
                <EliminationTotal model={model} />
              </span>
            )}
          </td>
        </>
      )}
      <td className={inputLineCell}>
        <InputLine aligned={elimination}>
          <span className={cn(elimination && INPUT_LINE)}>
            <StatusCell status={model.status} />
          </span>
        </InputLine>
      </td>
      <td className={inputLineCell}>
        <InputLine aligned={elimination}>
          {recordUid ? (
            <span className={cn(elimination && INPUT_LINE)}>
              <Link
                to={editTo(context.username, recordUid)}
                className={v2ButtonClassName({ variant: "text", size: "sm" })}
              >
                {text.details}
                <span className="sr-only"> #{season.seasonIndex}</span>
              </Link>
            </span>
          ) : null}
        </InputLine>
      </td>
    </tr>
  );
}

function SeasonCard({ model, context }: { model: RowModel; context: CellContext }) {
  const language = useSiteLanguage();
  const text = messages[language];
  const { row } = model;
  const { season } = row;
  const empty = !row.record && !model.changed;
  return (
    <li className="relative flex flex-col gap-2 overflow-hidden rounded-lg bg-v2-surface px-3 py-2.5 has-[input:focus]:ring-[1.5px] has-[input:focus]:ring-v2-accent [&>*:not(img)]:relative">
      <RaidBossBackdrop bossUid={season.boss.uid} />
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn("min-w-0 truncate text-sm font-semibold", empty ? "text-v2-fg-secondary" : "text-v2-fg")}>
          <span className="tabular-nums">#{season.seasonIndex}</span> <RaidBossName boss={season.boss} />
        </span>
        {season.ongoing ? <LiveLabel /> : null}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <StatusCell status={model.status} />
          {row.record ? (
            <Link
              to={editTo(context.username, row.record.uid)}
              className={v2ButtonClassName({ variant: "text", size: "sm", className: "-mr-1.5" })}
            >
              {text.details}
              <span className="sr-only"> #{season.seasonIndex}</span>
            </Link>
          ) : null}
        </span>
      </span>
      {row.unavailableRecordUid ? <UnavailableNote username={context.username} uid={row.unavailableRecordUid} /> : null}
      {season.raidType === "total_assault" ? (
        <span className="grid grid-cols-[8.5rem_1fr] items-start gap-2">
          <RankCell model={model} context={context} badgeAfter />
          <span className="flex flex-col gap-0.5">
            {season.scoreDefenseTypes[0] ? (
              <ScoreCell
                model={model}
                defenseType={season.scoreDefenseTypes[0].defenseType}
                context={context}
                label={text.scoreInput(season.seasonIndex)}
              />
            ) : null}
            <span className="text-xs text-v2-fg-tertiary">
              <ClearResult model={model} />
            </span>
          </span>
        </span>
      ) : (
        <span className="flex flex-col gap-1.5">
          <span className="w-[8.5rem]">
            <RankCell model={model} context={context} badgeAfter />
          </span>
          <span className="flex flex-col items-start">
            <ScoreModeSwitch model={model} context={context} />
          </span>
          {raidTableShowsTotal(row, model.draft)
            ? null
            : season.scoreDefenseTypes.map(({ defenseType }) => (
                <span key={defenseType} className="grid grid-cols-[6rem_1fr] items-start gap-2">
                  <DefenseTypeLabel defenseType={defenseType} className="min-h-7 text-xs text-v2-fg-secondary" />
                  <ScoreCell
                    model={model}
                    defenseType={defenseType}
                    context={context}
                    label={text.defenseScoreInput(season.seasonIndex, gameTerms[language].defenseType[defenseType])}
                  />
                </span>
              ))}
          {raidTableShowsTotal(row, model.draft) ? (
            <span className="grid grid-cols-[6rem_1fr] items-start gap-2">
              <span className="flex min-h-7 items-center text-xs text-v2-fg-secondary">{text.total}</span>
              <TotalScoreCell model={model} context={context} />
            </span>
          ) : (
            <span className="flex min-h-7 items-start justify-between gap-2 text-xs text-v2-fg-secondary">
              <span className="flex min-h-7 shrink-0 items-center">{text.total}</span>
              <EliminationTotal model={model} />
            </span>
          )}
        </span>
      )}
    </li>
  );
}

// "#78 ~ #1 · 아래로 스크롤하면 이전 시즌을 더 불러와요". Scrolling to it loads the next page; it is also a button.
function LoadMore({ from, to, onLoad }: { from: number; to: number; onLoad: () => void }) {
  const text = messages[useSiteLanguage()];
  const ref = useRef<HTMLButtonElement>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) onLoadRef.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onLoad}
      className="mt-2 w-full cursor-pointer rounded-md py-2.5 text-center text-xs text-v2-fg-tertiary hover:bg-v2-hover v2-interaction-transition"
    >
      <span className="tabular-nums">
        #{from} ~ #{to}
      </span>{" "}
      · {text.loadMore}
    </button>
  );
}
