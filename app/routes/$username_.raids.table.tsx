import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction, ShouldRevalidateFunction } from "react-router";
import { useLoaderData } from "react-router";
import { RaidRecordTable } from "~/components/v2/features/raid-records/RaidRecordTable";
import { RaidRecordTrophyHelp } from "~/components/v2/features/raid-records/RaidRecordTrophyHelp";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { defineMessages } from "~/lib/messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { loadRaidRecordTable } from "~/views/raid-records";
import { RaidRecordPageError } from "./$username.raids._components/RaidRecordPageError";
import { parseRaidRecordListQuery, raidRecordListTo } from "./$username.raids._components/raid-record-list-query";
import { requireRaidRecordOwner } from "./$username.raids._components/raid-record-owner.server";
import { handleRaidRecordTableAction } from "./$username.raids._components/raid-record-table.server";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: { documentTitle: "총력전·대결전 기록 표로 입력", list: "총력전·대결전 기록", title: "표로 입력" },
  en: { documentTitle: "Table Entry", list: "Total / Grand Assault Records", title: "Table Entry" },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].documentTitle} | ${SITE_NAMES[language]}` }];
};

// An editor of the signed-in person's own records; anyone else is sent elsewhere.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const url = new URL(request.url);
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, `raids/table${url.search}`);
  const { server, raidType } = parseRaidRecordListQuery(url.searchParams);
  const { language } = parseSiteAddress(url.pathname);
  const table = await loadRaidRecordTable(env, sensei.id, server, raidType, ctx, language);
  return { username: sensei.username, table };
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, "raids/table");
  return handleRaidRecordTableAction({ env, ctx, request, userId: sensei.id, username: sensei.username });
};

// A save that went through leaves the table for the list, so the table is not loaded again first: a failed reload would
// show the error screen over a save that was kept, before the table forgets the saved drafts and moves on.
export const shouldRevalidate: ShouldRevalidateFunction = ({ actionResult, defaultShouldRevalidate }) =>
  isSavedTableResult(actionResult) ? false : defaultShouldRevalidate;

function isSavedTableResult(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { ok?: unknown }).ok === true &&
    typeof (value as { redirectTo?: unknown }).redirectTo === "string"
  );
}

export function ErrorBoundary() {
  return <RaidRecordPageError title={messages[useSiteLanguage()].title} />;
}

export default function RaidRecordTablePage() {
  const { username, table } = useLoaderData<typeof loader>();
  const listTo = raidRecordListTo(username, table.server);
  const text = messages[useSiteLanguage()];
  return (
    <V2Page width="wide">
      <PageHeader
        back={{ title: text.list, to: listTo }}
        title={text.title}
        trailing={<RaidRecordTrophyHelp />}
        trailingInline
      />
      <PageMain>
        {table.namesUnavailable ? <NamesUnavailableNotice className="mb-3" /> : null}
        {/* A new scope starts from what is saved, so drafts of the previous scope never carry over. */}
        <RaidRecordTable key={`${table.server}:${table.raidType}`} view={table} username={username} listTo={listTo} />
      </PageMain>
    </V2Page>
  );
}
