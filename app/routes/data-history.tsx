import { ClockIcon, ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, redirect, useFetcher, useLoaderData, useNavigate, useNavigation, useRevalidator } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { Button } from "~/components/v2/primitives/Button";
import { Skeleton } from "~/components/v2/primitives/Skeleton";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { API_AUDIT_HISTORY_FILTERS, type ApiAuditHistoryFilter } from "~/domain/api-audit-history";
import type { ApiScope } from "~/domain/mollulog-api-spec";
import type { GameText } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";
import { sanitizeErrorForLogging } from "~/lib/privacy-scrub";
import { metaSiteLanguage, SITE_NAMES } from "~/lib/seo";
import { parseSiteAddress } from "~/lib/site-language";
import type { ApiAuditEvent } from "~/models/mollulog-api";
import { getDataHistoryView } from "~/views/data-history.server";
import { ConnectStateMessage } from "./connect._components/ConnectStateMessage";
import { ConnectScreenLayout } from "./connect._components/connect-navigation";
import HistoryList from "./data-history._components/HistoryList";
import { NamesUnavailableNotice } from "./students.$id._components/NamesUnavailableNotice";

const messages = defineMessages({
  ko: {
    title: "데이터 변경 이력",
    description: "최근 1년간의 이력을 확인할 수 있어요.",
    filtersLabel: "변경 경로",
    filters: {
      all: "전체",
      direct: "웹에서 수정",
      data: "데이터 반영",
      recruitment: "모집 결과 기록",
      api: "API",
    } satisfies Record<ApiAuditHistoryFilter, string>,
    loadFailed: "데이터 변경 이력을 불러오지 못했어요",
    retry: "다시 시도",
    loading: "불러오는 중…",
    empty: "표시할 데이터 변경 이력이 없어요",
    emptyDescription: "최근 1년간 선택한 경로로 변경한 내역이 없어요.",
    olderFailed: "이전 이력을 불러오지 못했어요.",
    older: "이전 이력 보기",
    loadingHistory: "데이터 변경 이력을 불러오는 중",
  },
  en: {
    title: "Data Change History",
    description: "You can see the history of the past year.",
    filtersLabel: "Change source",
    filters: {
      all: "All",
      direct: "Edited on Web",
      data: "Applied Data",
      recruitment: "Recruitment Results",
      api: "API",
    } satisfies Record<ApiAuditHistoryFilter, string>,
    loadFailed: "Couldn't load your data change history",
    retry: "Try again",
    loading: "Loading…",
    empty: "No data changes to show",
    emptyDescription: "No changes were made from the selected source in the past year.",
    olderFailed: "Couldn't load older history.",
    older: "Show older history",
    loadingHistory: "Loading data change history",
  },
});

export const meta: MetaFunction = ({ matches }) => {
  const language = metaSiteLanguage(matches);
  return [{ title: `${messages[language].title} | ${SITE_NAMES[language]}` }];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

const historyFilters = API_AUDIT_HISTORY_FILTERS;

// The signed-in person's own data change history.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  if (!sensei) return redirect("/unauthorized", { headers: privateHeaders });

  const url = new URL(request.url);
  const requestedFilter = url.searchParams.get("filter");
  const filter = historyFilters.includes(requestedFilter as ApiAuditHistoryFilter)
    ? (requestedFilter as ApiAuditHistoryFilter)
    : "all";
  try {
    const history = await getDataHistoryView(env, sensei.id, {
      cursor: url.searchParams.get("cursor"),
      filter,
      language: parseSiteAddress(url.pathname).language,
      ctx,
    });
    return data({ ...history, loadError: false }, { headers: privateHeaders });
  } catch (error) {
    console.error("[data-history] failed to load personal data history", sanitizeErrorForLogging(error));
    return data(
      {
        events: [] as ApiAuditEvent[],
        nextCursor: null,
        filter,
        studentsByUid: {} as Record<string, GameText>,
        itemNamesByUid: {} as Record<string, GameText>,
        inventoryNamesByKey: {} as Record<string, GameText>,
        namesFailed: false,
        apiKeysByUid: {} as Record<
          string,
          { scopes: ApiScope[]; createdAt: string; expiresAt: string; revokedAt: string | null }
        >,
        loadError: true,
      },
      { headers: privateHeaders },
    );
  }
}

type HistoryKeyMetadata = {
  scopes: ApiScope[];
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export default function DataHistory() {
  const { filter } = useLoaderData<typeof loader>();
  const t = messages[useSiteLanguage()];
  return (
    <ConnectScreenLayout current="history" title={t.title} description={t.description}>
      {/* Keyed by the filter, so the pages loaded for one filter never carry over to another. */}
      <HistoryContent key={filter} />
    </ConnectScreenLayout>
  );
}

function HistoryContent() {
  const t = messages[useSiteLanguage()];
  const first = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const fetcher = useFetcher<typeof loader>();
  const [olderPages, setOlderPages] = useState<Array<typeof first>>([]);
  const lastPage = olderPages[olderPages.length - 1] ?? first;
  const nextCursor = lastPage.nextCursor;
  const filter = first.filter;
  const switchingFilter =
    navigation.state === "loading" &&
    parseSiteAddress(navigation.location.pathname).sitePath === "/data-history" &&
    !navigation.formData;

  // The fetcher returns the page that follows the last one shown, or a page read again for its names. A page is shown
  // once, and a failed page is not added.
  useEffect(() => {
    const page = fetcher.data;
    if (fetcher.state !== "idle" || !page || page.loadError) return;
    setOlderPages((pages) => {
      const shown = pages.findIndex(
        (entry) => entry.nextCursor === page.nextCursor && entry.events[0]?.id === page.events[0]?.id,
      );
      return shown < 0 ? [...pages, page] : pages.map((entry, index) => (index === shown ? page : entry));
    });
  }, [fetcher.data, fetcher.state]);

  const loadingOlder = fetcher.state !== "idle";
  const olderFailed = fetcher.state === "idle" && Boolean(fetcher.data?.loadError);
  const requestedCursor = useRef<string | null>(null);
  const loadPage = (cursor: string | null) => {
    if (!cursor) return;
    requestedCursor.current = cursor;
    fetcher.load(`/data-history?${new URLSearchParams({ filter, cursor })}`);
  };
  const loadOlder = () => loadPage(nextCursor);

  const pages = [first, ...olderPages];
  // Reads the pages without names again: the first page with the route, an older one by the cursor that led to it.
  const retryNames = () => {
    if (first.namesFailed) revalidator.revalidate();
    const older = olderPages.findIndex((page) => page.namesFailed);
    if (older >= 0) loadPage(pages[older].nextCursor);
  };
  const events = pages.flatMap((page) => page.events);
  const studentsByUid = Object.assign({}, ...pages.map((page) => page.studentsByUid)) as Record<string, GameText>;
  const itemNamesByUid = Object.assign({}, ...pages.map((page) => page.itemNamesByUid)) as Record<string, GameText>;
  const inventoryNamesByKey = Object.assign({}, ...pages.map((page) => page.inventoryNamesByKey)) as Record<
    string,
    GameText
  >;
  const namesFailed = pages.some((page) => page.namesFailed);
  const apiKeysByUid = Object.assign({}, ...pages.map((page) => page.apiKeysByUid)) as Record<
    string,
    HistoryKeyMetadata
  >;

  return (
    <div className="flex flex-col gap-v2-block-gap">
      <fieldset className="m-0 min-w-0 border-0 p-0 flex flex-wrap items-center gap-1.5" aria-label={t.filtersLabel}>
        {historyFilters.map((value) => (
          <ToggleChip
            key={value}
            pressed={filter === value}
            onPressedChange={() => {
              if (filter !== value) navigate(`/data-history?filter=${value}`);
            }}
          >
            {t.filters[value]}
          </ToggleChip>
        ))}
      </fieldset>
      {namesFailed ? <NamesUnavailableNotice onRetry={retryNames} retrying={loadingOlder} /> : null}
      {switchingFilter ? (
        <HistorySkeleton />
      ) : first.loadError ? (
        <div className="rounded-lg bg-v2-surface">
          <ConnectStateMessage
            Icon={ExclamationCircleIcon}
            role="alert"
            title={t.loadFailed}
            action={
              <Button
                type="button"
                variant="secondary"
                disabled={revalidator.state !== "idle"}
                onClick={() => revalidator.revalidate()}
              >
                {revalidator.state === "idle" ? t.retry : t.loading}
              </Button>
            }
          />
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-lg bg-v2-surface">
          <ConnectStateMessage Icon={ClockIcon} title={t.empty} description={t.emptyDescription} />
        </div>
      ) : (
        <>
          <HistoryList
            events={events}
            studentsByUid={studentsByUid}
            itemNamesByUid={itemNamesByUid}
            inventoryNamesByKey={inventoryNamesByKey}
            apiKeysByUid={apiKeysByUid}
          />
          {olderFailed ? (
            <div role="alert">
              <StatusNotice
                tone="danger"
                boxed
                action={
                  <Button type="button" size="sm" onClick={() => loadPage(requestedCursor.current ?? nextCursor)}>
                    {t.retry}
                  </Button>
                }
              >
                {t.olderFailed}
              </StatusNotice>
            </div>
          ) : null}
          {nextCursor && !olderFailed ? (
            <div className="flex justify-center">
              <Button type="button" variant="secondary" disabled={loadingOlder} onClick={loadOlder}>
                {loadingOlder ? t.loading : t.older}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function HistorySkeleton() {
  const t = messages[useSiteLanguage()];
  return (
    <div role="status" aria-label={t.loadingHistory} className="flex flex-col gap-v2-block-gap">
      {[0, 1].map((group) => (
        <div key={group} className="flex flex-col gap-1">
          <Skeleton className="h-4 w-20" />
          <div className="flex flex-col gap-3 rounded-lg bg-v2-surface p-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="h-4 w-10" />
                <Skeleton className="size-8" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
