import { ArrowPathIcon } from "@heroicons/react/20/solid";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useV2Page } from "~/components/v2/layout/V2Page";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { serializeStudentStateDraftValue } from "~/domain/student-state";
import { studentStateMessage } from "~/domain/student-state-messages";
import { parseStudentStateImport } from "~/domain/student-state-serialization";
import { defineMessages } from "~/lib/messages";
import { getLogger } from "~/lib/observability.server";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { NUMBER_LOCALES, parseSiteAddress } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { getAllStudentsMap } from "~/models/student";
import {
  createSyncDraft,
  getSyncDraftEntryCounts,
  listPendingSyncDrafts,
  SyncDraftPersistenceError,
} from "~/models/sync-draft";
import { ConnectScreenLayout } from "./connect._components/connect-navigation";
import PendingSyncDraftList from "./connect._components/PendingSyncDraftList";

type ActionData = {
  error?: string;
  input?: string;
};

const MAX_IMPORT_STUDENT_ENTRIES = 5000;
const IMPORT_DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const messages = defineMessages({
  ko: {
    title: "데이터 가져오기",
    description: "현재 SchaleDB와 Justin163 플래너를 지원해요",
    pending: "검토 대상 데이터 목록",
    input: "가져올 데이터",
    placeholder: "SchaleDB 또는 Justin163 플래너에서 내보낸 데이터를 이곳에 입력해주세요",
    importing: "처리 중…",
    submit: "가져오기",
    signInRequired: "로그인이 필요해요",
    failed: "데이터를 가져오지 못했어요. 잠시 후 다시 시도해주세요.",
    tooMany: (max: number) =>
      `한 번에 최대 ${max.toLocaleString(NUMBER_LOCALES.ko)}명의 학생 데이터만 가져올 수 있어요.`,
    unknownStudents: (count: number) =>
      `데이터를 가져오지 못했어요. 몰루로그에서 찾을 수 없는 학생 ${count.toLocaleString(NUMBER_LOCALES.ko)}명이 들어 있어요.`,
  },
  en: {
    title: "Import Data",
    description: "SchaleDB and Justin163's planner are supported for now.",
    pending: "Data Waiting for Review",
    input: "Data to import",
    placeholder: "Paste the data exported from SchaleDB or Justin163's planner here",
    importing: "Processing…",
    submit: "Import",
    signInRequired: "Please sign in.",
    failed: "Couldn't import the data. Please try again in a moment.",
    tooMany: (max: number) => `You can import up to ${max.toLocaleString(NUMBER_LOCALES.en)} students at a time.`,
    unknownStudents: (count: number) =>
      `Couldn't import the data. It contains ${count.toLocaleString(NUMBER_LOCALES.en)} ${
        count === 1 ? "student" : "students"
      } that MolluLog doesn't know.`,
  },
});

const PLACEHOLDER_WIDE = '{"characters":[{"id":10145,"star":3,"level":1,...}],"owned":{...}}';

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

// Imports into the signed-in person's own data.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export const loader = async ({ context, request }: LoaderFunctionArgs) => {
  const env = context.cloudflare.env;
  const sensei = await getActiveSensei(env, request);
  if (!sensei) {
    return redirect("/unauthorized");
  }

  const drafts = await listPendingSyncDrafts(env, sensei.id);
  const entryCounts = await getSyncDraftEntryCounts(
    env,
    drafts.map((draft) => draft.uid),
  );
  const draftsWithEntryCounts = drafts.map((draft) => ({
    ...draft,
    entryCount: entryCounts[draft.uid] ?? 0,
  }));

  return { drafts: draftsWithEntryCounts };
};

export const action = async ({ context, request }: ActionFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const logger = getLogger(env, ctx, { route: "connect.import" });
  const language = parseSiteAddress(new URL(request.url).pathname).language;
  const text = messages[language];
  const sensei = await getActiveSensei(env, request);
  if (!sensei) {
    return data<ActionData>({ error: text.signInRequired }, { status: 401 });
  }

  const formData = await request.formData();
  const input = String(formData.get("payload") ?? "");
  const formError = (error: string) => data<ActionData>({ error, input }, { status: 400 });

  // Parsing and the import limits are pure user-input validation; every error
  // they produce is a user-facing message that names no ids.
  let parsed: ReturnType<typeof parseStudentStateImport>;
  try {
    parsed = parseStudentStateImport(input);
  } catch (error) {
    return formError(error instanceof Error ? studentStateMessage(error.message, language, text.failed) : text.failed);
  }
  if (parsed.entries.length > MAX_IMPORT_STUDENT_ENTRIES) {
    return formError(text.tooMany(MAX_IMPORT_STUDENT_ENTRIES));
  }

  // The student catalog lookup hits the cache/PostgreSQL layer, so its failures
  // are infrastructure failures and must not reach the user verbatim.
  let studentUids: Set<string>;
  try {
    studentUids = new Set(Object.keys(await getAllStudentsMap(env, true)));
  } catch (error) {
    logger.error("connect import student catalog lookup failed", error);
    return formError(text.failed);
  }

  const unknownStudentIds = parsed.entries.flatMap((entry) =>
    studentUids.has(entry.studentId) ? [] : [entry.studentId],
  );
  if (unknownStudentIds.length > 0) {
    return formError(text.unknownStudents(unknownStudentIds.length));
  }

  const entries = parsed.entries.map((entry) => {
    const value = Number(entry.current?.tier ?? entry.target?.targetTier ?? 1);
    const valueJson = serializeStudentStateDraftValue(entry);
    return { entryKey: entry.studentId, value, valueJson };
  });

  // createSyncDraft reports validation failures as plain errors (safe to show)
  // and unexpected persistence failures as SyncDraftPersistenceError.
  let draftUid: string;
  try {
    draftUid = await createSyncDraft(env, sensei.id, {
      source: "web",
      type: "student_state",
      toolName: parsed.format === "schaledb" ? "SchaleDB 데이터 가져오기" : "Justin163 데이터 가져오기",
      expiresAt: new Date(Date.now() + IMPORT_DRAFT_TTL_MS).toISOString(),
      entries,
    });
  } catch (error) {
    if (error instanceof SyncDraftPersistenceError) {
      logger.error("connect import draft persistence failed", error.cause);
      return formError(text.failed);
    }
    return formError(error instanceof Error ? studentStateMessage(error.message, language, text.failed) : text.failed);
  }

  return redirect(`/connect/import/${draftUid}`);
};

export default function ConnectImportIndexPage() {
  const { drafts } = useLoaderData<typeof loader>();
  const text = messages[useSiteLanguage()];

  return (
    <ConnectScreenLayout current="import" title={text.title} description={text.description}>
      <div className="flex flex-col gap-8">
        <ImportForm />
        <section aria-labelledby="pending-drafts-heading" className="flex flex-col gap-3">
          <h2 id="pending-drafts-heading" className="text-base font-semibold text-v2-fg">
            {text.pending}
          </h2>
          <PendingSyncDraftList drafts={drafts} />
        </section>
      </div>
    </ConnectScreenLayout>
  );
}

function ImportForm() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const { stacked } = useV2Page();
  const isImporting = navigation.state === "submitting";
  const errorId = "import-payload-error";
  const text = messages[useSiteLanguage()];

  return (
    <Form method="post" className="flex flex-col gap-3 rounded-lg bg-v2-surface p-v2-block-p">
      <textarea
        name="payload"
        aria-label={text.input}
        rows={6}
        defaultValue={actionData?.input}
        placeholder={stacked ? text.placeholder : PLACEHOLDER_WIDE}
        aria-invalid={actionData?.error ? true : undefined}
        aria-describedby={actionData?.error ? errorId : undefined}
        className={cn(
          "min-h-32 w-full resize-y rounded-md border border-v2-control-border bg-v2-surface px-3 py-2 font-mono text-sm text-v2-fg placeholder:text-v2-fg-tertiary focus:border-v2-control-border-strong aria-invalid:border-v2-danger aria-invalid:ring-1 aria-invalid:ring-v2-danger",
          v2FocusRing,
        )}
      />
      {actionData?.error ? (
        <div id={errorId}>
          <StatusNotice tone="danger">{actionData.error}</StatusNotice>
        </div>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={isImporting}>
          {isImporting ? <ArrowPathIcon className="size-4 animate-spin" aria-hidden="true" /> : null}
          {isImporting ? text.importing : text.submit}
        </Button>
      </div>
    </Form>
  );
}
