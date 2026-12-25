import { type ReactNode, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { RaidBossName } from "~/components/v2/features/raid-records/RaidRecordBits";
import type { RaidRecordFormActionData } from "~/components/v2/features/raid-records/RaidRecordForm";
import { RaidRecordForm } from "~/components/v2/features/raid-records/RaidRecordForm";
import { formatRaidScore } from "~/components/v2/features/raid-records/raid-record-format";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { Button } from "~/components/v2/primitives/Button";
import { Dialog } from "~/components/v2/primitives/Dialog";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { getRaidRecordRankStatus, getRaidRecordShownTotalScore } from "~/domain/raid-record";
import { routeError } from "~/lib/http-errors";
import { defineMessages } from "~/lib/messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { getRaidRecord } from "~/models/raid-record";
import { loadRaidRecordFormData } from "~/views/raid-records";
import { RaidRecordPageError } from "./$username.raids._components/RaidRecordPageError";
import { handleRaidRecordFormAction, raidRecordListPath } from "./$username.raids._components/raid-record-form.server";
import { requireRaidRecordOwner } from "./$username.raids._components/raid-record-owner.server";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    documentTitle: "총력전·대결전 기록 수정",
    list: "총력전·대결전 기록",
    title: "기록 수정",
    deleteRecord: "기록 삭제",
    score: (score: string) => `${score}점`,
    confirmation: " 기록을 삭제할까요? 점수·순위·메모·편성이 모두 사라지고 되돌릴 수 없어요.",
    confirmationStart: "",
    cancel: "취소",
    deleting: "삭제 중…",
    delete: "삭제",
  },
  en: {
    documentTitle: "Edit Record",
    list: "Total / Grand Assault Records",
    title: "Edit Record",
    deleteRecord: "Delete record",
    score: (score: string) => `${score} points`,
    confirmationStart: "Delete this record (",
    confirmation: ")? Its score, rank, memo and teams will be removed for good.",
    cancel: "Cancel",
    deleting: "Deleting…",
    delete: "Delete",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].documentTitle} | ${SITE_NAMES[language]}` }];
};

async function loadOwnRecord(env: Env, userId: number, uid: string | undefined, ctx: ExecutionContext) {
  const record = uid ? await getRaidRecord(env, userId, uid, { ctx }) : null;
  if (!record) throw routeError(404, "raid_record.not_found", "기록을 찾을 수 없어요");
  return record;
}

// An editor of the signed-in person's own records; anyone else is sent elsewhere.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, `raids/${params.id ?? ""}/edit`);
  const record = await loadOwnRecord(env, sensei.id, params.id, ctx);
  const { language } = parseSiteAddress(new URL(request.url).pathname);
  const form = await loadRaidRecordFormData(env, sensei.id, [record.server], ctx, language);
  const season = form.seasonsByServer[record.server].find(
    (option) => option.raidType === record.raidType && option.seasonIndex === record.seasonIndex,
  );
  const seasonDefenseTypes = new Set(season?.scoreDefenseTypes.map(({ defenseType }) => defenseType));
  // A record whose season BAQL no longer lists, or lists with other defense types, cannot be edited truthfully.
  if (!season || record.scores.some((entry) => !seasonDefenseTypes.has(entry.defenseType))) {
    throw routeError(500, "raid_record.season_unavailable");
  }
  return {
    username: sensei.username,
    season,
    record: {
      uid: record.uid,
      scoreMode: record.scoreMode,
      scores: record.scores,
      totalScore: record.totalScore,
      rank: record.rank,
      rankStatus: getRaidRecordRankStatus(record, season.rankConfirmAt),
      memo: record.memo,
      parties: record.parties,
    },
    listTo: raidRecordListPath(sensei.username, record),
    students: form.students,
    recruited: form.recruited,
    now: form.now,
    namesUnavailable: form.namesUnavailable,
  };
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, `raids/${params.id ?? ""}/edit`);
  const record = await loadOwnRecord(env, sensei.id, params.id, ctx);
  return handleRaidRecordFormAction({
    env,
    ctx,
    request,
    userId: sensei.id,
    username: sensei.username,
    existing: record,
  });
};

export function ErrorBoundary() {
  return <RaidRecordPageError title={messages[useSiteLanguage()].title} />;
}

export default function EditRaidRecord() {
  const { season, record, listTo, students, recruited, now, namesUnavailable } = useLoaderData<typeof loader>();
  const language = useSiteLanguage();
  const text = messages[language];
  const timeZone = useDisplayTimeZone();
  const [deleteOpen, setDeleteOpen] = useState(false);
  return (
    <V2Page width="wide">
      <PageHeader
        back={{ title: text.list, to: listTo }}
        title={text.title}
        trailing={
          <Button variant="danger-subtle" onClick={() => setDeleteOpen(true)}>
            {text.deleteRecord}
          </Button>
        }
        trailingInline
      />
      <PageMain>
        {namesUnavailable ? <NamesUnavailableNotice className="mb-3" /> : null}
        <RaidRecordForm
          mode={{ kind: "edit", season, record }}
          students={students}
          recruited={recruited}
          now={now}
          timeZone={timeZone}
          cancelTo={listTo}
        />
      </PageMain>
      <DeleteRecordDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        summary={
          <>
            #{season.seasonIndex} <RaidBossName boss={season.boss} /> ·{" "}
            {text.score(formatRaidScore(getRaidRecordShownTotalScore(record), language))}
          </>
        }
      />
    </V2Page>
  );
}

function DeleteRecordDialog({ open, onClose, summary }: { open: boolean; onClose: () => void; summary: ReactNode }) {
  const text = messages[useSiteLanguage()];
  const fetcher = useFetcher<RaidRecordFormActionData>();
  const deleting = fetcher.state !== "idle";
  const error = fetcher.state === "idle" && fetcher.data && !fetcher.data.ok ? fetcher.data.error.message : null;
  return (
    <Dialog open={open} onClose={deleting ? () => {} : onClose} title={text.deleteRecord} size="sm">
      <div className="flex flex-col gap-v2-block-gap">
        <p className="text-sm text-v2-fg">
          {text.confirmationStart}
          {summary}
          {text.confirmation}
        </p>
        {error ? <StatusNotice tone="danger">{error}</StatusNotice> : null}
        <div className="flex justify-end gap-2">
          <Button variant="text" onClick={onClose} disabled={deleting}>
            {text.cancel}
          </Button>
          <Button
            variant="danger"
            disabled={deleting}
            onClick={() => fetcher.submit({ intent: "delete" }, { method: "post", encType: "application/json" })}
          >
            {deleting ? text.deleting : text.delete}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
