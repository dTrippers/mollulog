import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { RaidRecordForm } from "~/components/v2/features/raid-records/RaidRecordForm";
import { PageHeader, PageMain, V2Page } from "~/components/v2/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { defineMessages } from "~/lib/messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import { loadRaidRecordFormData } from "~/views/raid-records";
import { RaidRecordPageError } from "./$username.raids._components/RaidRecordPageError";
import { handleRaidRecordFormAction } from "./$username.raids._components/raid-record-form.server";
import { parseRaidRecordListQuery, raidRecordListTo } from "./$username.raids._components/raid-record-list-query";
import { requireRaidRecordOwner } from "./$username.raids._components/raid-record-owner.server";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: { documentTitle: "총력전·대결전 기록 추가", list: "총력전·대결전 기록", title: "기록 추가" },
  en: { documentTitle: "Add Record", list: "Total / Grand Assault Records", title: "Add Record" },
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
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, `raids/new${url.search}`);
  const query = parseRaidRecordListQuery(url.searchParams);
  const { language } = parseSiteAddress(url.pathname);
  const form = await loadRaidRecordFormData(env, sensei.id, undefined, ctx, language);
  return { username: sensei.username, ...query, ...form };
};

export const action = async ({ context, request, params }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireRaidRecordOwner(env, ctx, request, params, "raids/new");
  return handleRaidRecordFormAction({
    env,
    ctx,
    request,
    userId: sensei.id,
    username: sensei.username,
    existing: null,
  });
};

export function ErrorBoundary() {
  return <RaidRecordPageError title={messages[useSiteLanguage()].title} />;
}

export default function NewRaidRecord() {
  const { username, server, raidType, seasonsByServer, students, recruited, now, namesUnavailable } =
    useLoaderData<typeof loader>();
  const text = messages[useSiteLanguage()];
  const timeZone = useDisplayTimeZone();
  const listTo = raidRecordListTo(username, server);
  return (
    <V2Page width="wide">
      <PageHeader back={{ title: text.list, to: listTo }} title={text.title} />
      <PageMain>
        {namesUnavailable ? <NamesUnavailableNotice className="mb-3" /> : null}
        <RaidRecordForm
          mode={{ kind: "new", seasonsByServer, initialServer: server, initialRaidType: raidType }}
          students={students}
          recruited={recruited}
          now={now}
          timeZone={timeZone}
          cancelTo={listTo}
        />
      </PageMain>
    </V2Page>
  );
}
