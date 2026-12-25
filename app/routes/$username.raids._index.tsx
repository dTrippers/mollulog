import { PlusIcon, TableCellsIcon } from "@heroicons/react/16/solid";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Link, redirect, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import {
  type ConfirmRankActionData,
  ConfirmRankDialog,
  type ConfirmRankTarget,
} from "~/components/v2/features/raid-records/ConfirmRankDialog";
import {
  DefenseTypeLabel,
  RaidBossBackdrop,
  RaidBossName,
  RaidRankTierBadge,
  RaidRankTierSummary,
  RaidSeasonMeta,
  RaidSeasonTitle,
  RankStatusPill,
} from "~/components/v2/features/raid-records/RaidRecordBits";
import { RaidRecordLoadFailure } from "~/components/v2/features/raid-records/RaidRecordLoadFailure";
import {
  RAID_RECORD_TREND_MIN_POINTS,
  RaidRecordTrendChart,
  type RaidRecordTrendPoint,
} from "~/components/v2/features/raid-records/RaidRecordTrendChart";
import {
  formatRaidClearResult,
  formatRaidDifficulty,
  formatRaidRank,
  formatRaidScore,
  formatRankConfirmAt,
  raidRecordServerLabel,
  raidRecordTypeLabel,
} from "~/components/v2/features/raid-records/raid-record-format";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { SegmentedControl } from "~/components/v2/primitives/SegmentedControl";
import { Select } from "~/components/v2/primitives/Select";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import {
  countRaidRankTiers,
  InvalidRaidRecordError,
  parseRaidRecordRank,
  type RaidRecordDefenseType,
  type RaidRecordRaidType,
  type RaidRecordServer,
} from "~/domain/raid-record";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { confirmRaidRecordRank } from "~/models/raid-record";
import { loadRaidRecordList, type RaidRecordRowView } from "~/views/raid-records";
import { getRouteSensei } from "./$username._components/route-sensei.server";
import { useUserLayout } from "./$username._components/user-layout";
import { parseRaidRecordListScope } from "./$username.raids._components/raid-record-list-query";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    pageTitle: "총력전·대결전 기록",
    description: (username: string) => `${username} 선생님의 총력전·대결전 시즌별 점수와 순위를 확인해 보세요`,
    invalidRequest: "요청을 확인하지 못했어요.",
    rankRequired: "순위를 입력해 주세요.",
    notFound: "기록을 찾을 수 없어요.",
    saveFailed: "저장하지 못했어요. 다시 시도해 주세요.",
    all: "전체",
    server: "서버",
    raid: "레이드",
    tableEntry: "표로 입력",
    addRecord: "기록 추가",
    noRecordsFor: (server: string, raidType: string) => `${server} ${raidType} 기록이 없어요`,
    noServerRecords: (server: string) => `${server} 기록이 없어요`,
    noRecords: "기록이 없어요",
    raidRecords: (raidType: string) => `${raidType} 기록`,
    provisionalRank: (rank: string) => `잠정 ${rank}`,
    seasonUnavailable: "이 기록의 시즌 정보를 확인하지 못했어요.",
    unrecorded: (count: number) => `아직 기록하지 않은 지난 시즌 ${count.toLocaleString("ko-KR")}개`,
    enterRank: "순위 입력",
    noRank: "순위 없음",
    confirmRank: "순위 확정하기",
    confirmsAt: (at: string) => `${at} 확정`,
  },
  en: {
    pageTitle: "Total / Grand Assault Records",
    description: (username: string) =>
      `See Sensei ${username}'s Total Assault and Grand Assault scores and ranks by season.`,
    invalidRequest: "Couldn't read the request.",
    rankRequired: "Enter a rank.",
    notFound: "Record not found.",
    saveFailed: "Couldn't save. Please try again.",
    all: "All",
    server: "Server",
    raid: "Raid",
    tableEntry: "Table entry",
    addRecord: "Add record",
    noRecordsFor: (server: string, raidType: string) => `No ${raidType} records for the ${server} yet.`,
    noServerRecords: (server: string) => `No records for the ${server} yet.`,
    noRecords: "No records yet.",
    raidRecords: (raidType: string) => `${raidType} records`,
    provisionalRank: (rank: string) => `Provisional ${rank}`,
    seasonUnavailable: "Couldn't check this record's season.",
    unrecorded: (count: number) =>
      count === 1 ? "1 past season without a record" : `${count.toLocaleString("en-US")} past seasons without a record`,
    enterRank: "Enter rank",
    noRank: "No rank",
    confirmRank: "Confirm rank",
    confirmsAt: (at: string) => `Confirms ${at}`,
  },
});

export const meta: MetaFunction = ({ params, location, matches }) => {
  const language = metaSiteLanguage(matches);
  const text = messages[language];
  const title = `${params.username || ""} - ${text.pageTitle} | ${SITE_NAMES[language]}`.trim();
  const description = text.description(params.username ?? "");
  return [
    { title },
    { name: "description", content: description },
    ...socialMeta({ title, description, pathname: location.pathname, language }),
  ];
};

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  const sensei = await getRouteSensei(env, params, currentUser?.id, { ctx });
  const { server, raidType } = parseRaidRecordListScope(new URL(request.url).searchParams);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const list = await loadRaidRecordList(env, sensei.id, server, raidType, ctx, language);
  return { ...list, isOwner: currentUser?.id === sensei.id };
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const currentUser = await getActiveSensei(env, request, ctx);
  if (!currentUser) {
    return redirect("/unauthorized");
  }
  const sensei = await getRouteSensei(env, params, currentUser.id, { ctx });
  if (sensei.id !== currentUser.id) {
    return data({ error: "Forbidden" }, { status: 403 });
  }

  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const text = messages[language];
  const formData = await request.formData();
  const uid = formData.get("uid");
  if (formData.get("intent") !== "confirm-rank" || typeof uid !== "string" || uid === "") {
    return data({ ok: false, uid: "", error: text.invalidRequest } satisfies ConfirmRankActionData, {
      status: 400,
    });
  }
  let rank: number | null;
  try {
    rank = parseRaidRecordRank(formData.get("rank"));
  } catch (error) {
    if (!(error instanceof InvalidRaidRecordError)) throw error;
    return data({ ok: false, uid, error: error.messageFor(language) } satisfies ConfirmRankActionData, {
      status: 400,
    });
  }
  if (rank === null) {
    return data({ ok: false, uid, error: text.rankRequired } satisfies ConfirmRankActionData, { status: 400 });
  }
  try {
    const record = await confirmRaidRecordRank(env, currentUser.id, uid, rank, { ctx });
    if (!record) {
      return data({ ok: false, uid, error: text.notFound } satisfies ConfirmRankActionData, {
        status: 404,
      });
    }
  } catch (error) {
    getLogger(env, ctx, { route: "$username.raids" }).error("Raid record rank confirm failed", error, { uid });
    return data({ ok: false, uid, error: text.saveFailed } satisfies ConfirmRankActionData, {
      status: 500,
    });
  }
  return { ok: true, uid } satisfies ConfirmRankActionData;
};

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  return <RaidRecordLoadFailure onRetry={() => revalidator.revalidate()} retrying={revalidator.state !== "idle"} />;
}

// The list's raid filter: both raid types together (the default), or one of them.
type RaidFilter = RaidRecordRaidType | "all";

const RAID_FILTER_OPTIONS: readonly RaidFilter[] = ["all", "total_assault", "elimination"];

export default function UserRaidRecords() {
  const { server, raidType, counts, rows, unavailableRecords, unrecordedPastSeasonCount, isOwner, namesUnavailable } =
    useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const text = messages[language];
  const { username, setMobileActions } = useUserLayout();
  const [, setSearchParams] = useSearchParams();
  const timeZone = useDisplayTimeZone();
  const [confirmTarget, setConfirmTarget] = useState<ConfirmRankTarget | null>(null);
  const closeConfirm = useCallback(() => setConfirmTarget(null), []);

  const scopeQuery = raidType ? `server=${server}&type=${raidType}` : `server=${server}`;
  const newLink = `/@${username}/raids/new?${scopeQuery}`;
  const tableLink = `/@${username}/raids/table?${scopeQuery}`;

  useEffect(() => {
    if (!isOwner) return;
    setMobileActions({
      links: [
        { key: "table", title: text.tableEntry, Icon: TableCellsIcon, to: tableLink, transition: "forward" },
        { key: "new", title: text.addRecord, Icon: PlusIcon, to: newLink, transition: "forward" },
      ],
    });
    return () => setMobileActions(null);
  }, [isOwner, setMobileActions, tableLink, newLink, text]);

  const filter: RaidFilter = raidType ?? "all";
  const changeScope = (next: { server?: RaidRecordServer; filter?: RaidFilter }) => {
    const nextFilter = next.filter ?? filter;
    setSearchParams(
      { server: next.server ?? server, ...(nextFilter === "all" ? {} : { type: nextFilter }) },
      { preventScrollReset: true, replace: true },
    );
  };

  const trendPoints = useMemo(
    () =>
      rows.flatMap((row): RaidRecordTrendPoint[] =>
        row.rank === null
          ? []
          : [
              {
                key: row.uid,
                server: row.season.server,
                raidType: row.season.raidType,
                seasonIndex: row.season.seasonIndex,
                bossName: row.season.boss.name,
                bossNameLang: row.season.boss.nameLanguage,
                startAt: row.season.startAt,
                score: row.totalScore,
                rank: row.rank,
                rankStatus: row.rankStatus,
              },
            ],
      ),
    [rows],
  );

  const tierCounts = useMemo(
    () =>
      countRaidRankTiers(
        rows.map((row) => ({
          server: row.season.server,
          raidType: row.season.raidType,
          seasonIndex: row.season.seasonIndex,
          rank: row.rank,
        })),
      ),
    [rows],
  );
  const hasTier = Object.values(tierCounts).some((count) => count > 0);

  const raidLabel = raidType ? raidRecordTypeLabel(raidType, language) : null;
  const serverOptions = (["kr", "jp"] as const).map((value) => ({
    value,
    label: raidRecordServerLabel(value, language),
  }));
  const empty = rows.length === 0 && unavailableRecords.length === 0;

  return (
    <section aria-labelledby="raid-records-title" className="flex flex-col gap-v2-block-gap">
      <h2 id="raid-records-title" className="sr-only">
        {text.pageTitle}
      </h2>
      {namesUnavailable ? <NamesUnavailableNotice /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label={text.server}
          value={server}
          options={serverOptions}
          onChange={(value) => changeScope({ server: value })}
        />
        <SegmentedControl
          label={text.raid}
          wrap
          value={filter}
          onChange={(value) => changeScope({ filter: value })}
          options={RAID_FILTER_OPTIONS.map((option) => ({
            value: option,
            label: (
              <>
                {option === "all" ? text.all : raidRecordTypeLabel(option, language)}
                <span className="text-xs font-medium text-v2-fg-tertiary tabular-nums">{counts[option]}</span>
              </>
            ),
          }))}
        />
        {isOwner ? (
          <div className="ml-auto hidden items-center gap-2 @min-[48rem]/page-available:flex">
            <Link to={tableLink} className={v2ButtonClassName({ variant: "secondary" })}>
              <TableCellsIcon className="size-4" aria-hidden="true" />
              {text.tableEntry}
            </Link>
            <Link to={newLink} className={v2ButtonClassName({ variant: "primary" })}>
              <PlusIcon className="size-4" aria-hidden="true" />
              {text.addRecord}
            </Link>
          </div>
        ) : null}
      </div>

      {hasTier ? <RaidRankTierSummary counts={tierCounts} /> : null}

      {trendPoints.length >= RAID_RECORD_TREND_MIN_POINTS ? <RaidRecordTrendChart points={trendPoints} /> : null}

      {empty ? (
        <div className="rounded-lg bg-v2-surface px-v2-block-p py-10 text-center">
          {isOwner ? (
            <>
              <p className="text-sm font-semibold text-v2-fg">
                {raidLabel
                  ? text.noRecordsFor(raidRecordServerLabel(server, language), raidLabel)
                  : text.noServerRecords(raidRecordServerLabel(server, language))}
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <Link to={tableLink} className={v2ButtonClassName({ variant: "secondary" })}>
                  {text.tableEntry}
                </Link>
                <Link to={newLink} className={v2ButtonClassName({ variant: "primary" })}>
                  {text.addRecord}
                </Link>
              </div>
            </>
          ) : (
            <p className="text-sm font-semibold text-v2-fg">{text.noRecords}</p>
          )}
        </div>
      ) : (
        <ul
          aria-label={raidLabel ? text.raidRecords(raidLabel) : text.pageTitle}
          className="@container flex flex-col gap-1.5"
        >
          {rows.map((row) => (
            <RaidRecordRow
              key={row.uid}
              row={row}
              showRaidType={raidType === null}
              isOwner={isOwner}
              to={isOwner ? `/@${username}/raids/${row.uid}/edit` : `/@${username}/raids/${row.uid}`}
              timeZone={timeZone}
              onConfirm={() =>
                setConfirmTarget({
                  uid: row.uid,
                  rank: row.rank ?? 0,
                  season: row.season,
                  summary: (
                    <>
                      {raidRecordTypeLabel(row.season.raidType, language)} #{row.season.seasonIndex}{" "}
                      <RaidBossName boss={row.season.boss} /> · {raidRecordServerLabel(row.season.server, language)} ·{" "}
                      {text.provisionalRank(formatRaidRank(row.rank ?? 0, language))}
                    </>
                  ),
                })
              }
            />
          ))}
          {unavailableRecords.map((record) => (
            <li key={record.uid} className="rounded-lg bg-v2-surface px-4 py-3.5">
              <p className="text-sm font-semibold text-v2-fg tabular-nums">#{record.seasonIndex}</p>
              <p role="alert" className="mt-0.5 text-xs text-v2-danger">
                {text.seasonUnavailable}
              </p>
            </li>
          ))}
        </ul>
      )}

      {isOwner && !empty && unrecordedPastSeasonCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-v2-surface px-4 py-3">
          <p className="text-sm text-v2-fg-secondary tabular-nums">{text.unrecorded(unrecordedPastSeasonCount)}</p>
          <Link to={tableLink} className={v2ButtonClassName({ variant: "secondary", size: "sm" })}>
            {text.tableEntry}
          </Link>
        </div>
      ) : null}

      {isOwner ? (
        <ConfirmRankDialog target={confirmTarget} action={`/@${username}/raids?index`} onClose={closeConfirm} />
      ) : null}
    </section>
  );
}

// The four-letter defense types, whose widest label sets the width of every label in a row's score list.
const LABEL_WIDTH_DEFENSE_TYPES = [
  "special",
  "elastic",
  "composite",
] as const satisfies readonly RaidRecordDefenseType[];

function RaidRecordRow({
  row,
  showRaidType,
  isOwner,
  to,
  timeZone,
  onConfirm,
}: {
  row: RaidRecordRowView;
  showRaidType: boolean;
  isOwner: boolean;
  to: string;
  timeZone: string;
  onConfirm: () => void;
}) {
  const language = useSiteLanguage();
  const { season } = row;
  const elimination = season.raidType === "elimination";
  const single = row.scores[0];
  const clearResult =
    !elimination && single ? formatRaidClearResult(single.difficulty, single.clearTimeMs, language) : null;
  const titleId = `raid-record-${row.uid}`;

  return (
    <li className="relative overflow-hidden rounded-lg bg-v2-surface">
      <RaidBossBackdrop bossUid={season.boss.uid} />
      <Link
        to={to}
        aria-labelledby={titleId}
        className={cn("absolute inset-0 z-[1] rounded-lg hover:bg-v2-hover v2-interaction-transition", v2FocusRing)}
      />
      <div className="pointer-events-none relative z-[2] grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 @min-[40rem]:grid-cols-[minmax(0,1fr)_10rem_11rem_1.25rem]">
        <div className="col-span-2 flex min-w-0 flex-col gap-0.5 @min-[40rem]:col-span-1">
          {/* On a narrow row the rank status sits on the title line, above the rank, and takes only its own width. */}
          <div className="flex items-start justify-between gap-2">
            <span id={titleId} className="min-w-0 text-sm font-semibold text-v2-fg">
              <RaidSeasonTitle
                server={season.server}
                raidType={showRaidType ? season.raidType : undefined}
                seasonIndex={season.seasonIndex}
                counterpartSeasonIndex={season.counterpartSeasonIndex}
                bossName={season.boss.name}
                bossNameLang={season.boss.nameLanguage}
                ongoing={season.ongoing}
              />
            </span>
            {rankStatusShown(row, isOwner) ? (
              <RankStatusPill status={row.rankStatus} className="shrink-0 @min-[40rem]:hidden" />
            ) : null}
          </div>
          <RaidSeasonMeta
            terrain={season.terrain}
            defenseTypes={elimination ? [] : season.displayDefenseTypes}
            startAt={season.startAt}
            endAt={season.endAt}
            timeZone={timeZone}
            className="text-v2-fg-tertiary"
          />
        </div>
        <div className="min-w-0 @min-[40rem]:text-right">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[0.9375rem] font-bold text-v2-fg tabular-nums @min-[40rem]:justify-end">
            {formatRaidScore(row.totalScore, language)}
          </p>
          {clearResult ? <p className="text-xs text-v2-fg-secondary tabular-nums">{clearResult}</p> : null}
        </div>
        <div className="flex flex-col items-end gap-1">
          <RankCell row={row} isOwner={isOwner} timeZone={timeZone} onConfirm={onConfirm} editTo={to} />
        </div>
        <ChevronRightIcon className="hidden size-5 text-v2-fg-tertiary @min-[40rem]:block" aria-hidden="true" />
        {elimination && row.scoreMode === "defense_type" ? (
          <p className="col-span-2 flex flex-col gap-y-0.5 text-xs text-v2-fg-secondary tabular-nums @min-[40rem]:col-span-4 @min-[40rem]:flex-row @min-[40rem]:flex-wrap @min-[40rem]:gap-x-3">
            {row.scores.map((entry) => (
              <span key={entry.defenseType} className="inline-flex items-center gap-1.5">
                {/* Every label takes the width of the widest four-letter one, so the scores line up across 경장갑 and 탄력장갑. */}
                <span className="inline-grid">
                  {LABEL_WIDTH_DEFENSE_TYPES.map((defenseType) => (
                    <DefenseTypeLabel
                      key={defenseType}
                      defenseType={defenseType}
                      className="invisible col-start-1 row-start-1"
                    />
                  ))}
                  <DefenseTypeLabel defenseType={entry.defenseType} className="col-start-1 row-start-1" />
                </span>
                {entry.score === null ? (
                  <span className="text-v2-fg-disabled">–</span>
                ) : (
                  <>
                    <span className="text-v2-fg">{formatRaidScore(entry.score, language)}</span>
                    {entry.difficulty ? <span>{formatRaidDifficulty(entry.difficulty, language)}</span> : null}
                  </>
                )}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </li>
  );
}

// Whether the row shows a rank status pill: always beside a rank, and to the owner for a record without one.
function rankStatusShown(row: RaidRecordRowView, isOwner: boolean): boolean {
  return row.rank !== null || isOwner;
}

function RankCell({
  row,
  isOwner,
  timeZone,
  onConfirm,
  editTo,
}: {
  row: RaidRecordRowView;
  isOwner: boolean;
  timeZone: string;
  onConfirm: () => void;
  editTo: string;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  if (row.rank === null) {
    return isOwner ? (
      <>
        <RankStatusPill status="missing" className="hidden @min-[40rem]:inline-flex" />
        <Link
          to={editTo}
          className={v2ButtonClassName({ variant: "secondary", size: "sm", className: "pointer-events-auto" })}
        >
          {text.enterRank}
        </Link>
      </>
    ) : (
      <span className="text-sm font-medium text-v2-fg-tertiary">{text.noRank}</span>
    );
  }
  return (
    <>
      <span className="flex items-center gap-1.5 text-[0.9375rem] font-bold text-v2-fg tabular-nums">
        <RaidRankTierBadge
          server={row.season.server}
          raidType={row.season.raidType}
          seasonIndex={row.season.seasonIndex}
          rank={row.rank}
        />
        {formatRaidRank(row.rank, language)}
        <RankStatusPill status={row.rankStatus} className="hidden @min-[40rem]:inline-flex" />
      </span>
      {isOwner && row.canConfirmRank ? (
        <Button size="sm" className="pointer-events-auto" onClick={onConfirm}>
          {text.confirmRank}
        </Button>
      ) : null}
      {isOwner && row.rankStatus === "provisional" && !row.canConfirmRank && row.season.rankConfirmAt ? (
        <span className="text-xs text-v2-fg-tertiary tabular-nums">
          {text.confirmsAt(formatRankConfirmAt(row.season.rankConfirmAt, timeZone, language))}
        </span>
      ) : null}
    </>
  );
}
