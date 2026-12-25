import { Fragment, type ReactNode, useState } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { type CopyStatus, CopyStatusMessage, CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import { PageMain } from "~/components/v2/layout/PageMain";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  API_DOCS_ANCHORS,
  API_GUIDE_COPY,
  API_PAGED_ROUTES,
  API_ROUTE_GROUP_ANCHORS,
  getApiRouteErrorConditions,
  getApiRouteGroupRoutes,
  getApiScopeRows,
} from "~/domain/mollulog-api-guide";
import {
  API_PUBLIC_ERRORS,
  API_ROUTE_GROUPS,
  type ApiPublicErrorCode,
  formatApiErrorExampleJson,
  resolveApiDocumentUrls,
} from "~/domain/mollulog-api-spec";
import { metaSiteLanguage, SITE_NAMES, socialMeta } from "~/lib/seo";
import { cn } from "~/lib/utils";
import {
  BlockLabel,
  CodeBlock,
  DataTable,
  DocsCard,
  DocsGroup,
  docsAnchorClassName,
  InlineCodeText,
  RouteCard,
  RouteChip,
  TableHeader,
} from "./developers._components/ApiDocsComponents";
import { ApiDocsStackedToc, useApiDocsScrollSpy } from "./developers._components/ApiDocsToc";
import { getApiDocsText, useApiDocsText } from "./developers._components/api-docs-text";
import { getDeveloperScopeText } from "./developers._components/developer-messages";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const title = getApiDocsText(language).pageTitle;
  return [
    { title: `${title} | ${SITE_NAMES[language]}` },
    ...socialMeta({ title, pathname: location.pathname, language }),
  ];
};

export function loader({ context, request }: LoaderFunctionArgs) {
  const { env } = context.cloudflare;
  return {
    urls: resolveApiDocumentUrls(env.API_HOST, request.url),
    siteHost: env.HOST,
  };
}

const linkClassName = cn("text-v2-link underline-offset-4 hover:underline v2-interaction-transition", v2FocusRing);

export default function DevelopersDocs() {
  const { urls, siteHost } = useLoaderData<typeof loader>();
  useApiDocsScrollSpy();
  const text = useApiDocsText();

  return (
    <PageMain>
      <div className="@container/docs">
        <ApiDocsStackedToc />
        <h2 className="text-lg font-semibold">{text.pageTitle}</h2>
        <div className="mt-v2-group-gap space-y-10">
          <GuideGroup urls={urls} />
          <section
            id={API_DOCS_ANCHORS.api}
            data-toc-target
            className={cn("space-y-v2-group-gap", docsAnchorClassName)}
          >
            <h3 className="text-lg font-semibold">{text.groups.api}</h3>
            <div className="space-y-8">
              {API_ROUTE_GROUPS.map((group) => {
                const routes = getApiRouteGroupRoutes(group.id);
                return (
                  <section
                    key={group.id}
                    id={API_ROUTE_GROUP_ANCHORS[group.id]}
                    data-toc-target
                    className={cn("space-y-v2-group-gap", docsAnchorClassName)}
                  >
                    <h4 className="flex items-baseline gap-2 text-base font-semibold">
                      {text.groupTitle(group.id)}
                      <span className="text-sm font-normal tabular-nums text-v2-fg-tertiary">{routes.length}</span>
                    </h4>
                    <div className="space-y-2.5">
                      {routes.map((route) => (
                        <RouteCard key={route.id} route={route} baseUrl={urls.baseUrl} siteHost={siteHost} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </section>
          <CommonGroup siteHost={siteHost} />
        </div>
      </div>
    </PageMain>
  );
}

type DocumentUrls = ReturnType<typeof resolveApiDocumentUrls>;

function GuideGroup({ urls }: { urls: DocumentUrls }) {
  const text = useApiDocsText();
  const language = useSiteLanguage();
  const scopeText = getDeveloperScopeText(language);
  const prompt = text.agentPromptTemplate.replace("{llmsUrl}", urls.llmsUrl);
  const documentUrls = { llmsFull: urls.llmsFullUrl, llms: urls.llmsUrl, openApi: urls.openApiUrl };

  return (
    <DocsGroup id={API_DOCS_ANCHORS.guide} title={text.groups.guide}>
      <div className="grid gap-v2-block-gap @min-[62.5rem]/docs:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] @min-[62.5rem]/docs:items-start">
        <DocsCard id={API_DOCS_ANCHORS.agent} title={text.sections.agent}>
          <PromptBlock prompt={prompt} />
          <dl className="mt-3 space-y-1">
            {text.documentLinks.map((documentLink) => (
              <KeyValueRow
                key={documentLink.key}
                label={documentLink.label}
                copyValue={documentUrls[documentLink.key]}
                copyLabel={documentLink.copyLabel}
                // The English labels, which say the documents are Korean, need a wider column.
                labelWidth={language === "ko" ? "narrow" : "long"}
              >
                <a
                  className={cn("[overflow-wrap:anywhere]", linkClassName)}
                  href={documentUrls[documentLink.key]}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <code className="text-xs">{documentUrls[documentLink.key]}</code>
                </a>
              </KeyValueRow>
            ))}
          </dl>
        </DocsCard>
        <DocsCard id={API_DOCS_ANCHORS.connection} title={text.sections.connection}>
          <dl className="space-y-1">
            <KeyValueRow
              label={text.connection.baseUrl}
              copyValue={urls.baseUrl}
              copyLabel={text.connection.baseUrlCopyLabel}
            >
              <code className="text-xs [overflow-wrap:anywhere]">{urls.baseUrl}</code>
            </KeyValueRow>
            <KeyValueRow
              id={API_DOCS_ANCHORS.authorization}
              label={text.connection.authorization}
              copyValue={text.connection.authorizationValue}
              copyLabel={text.connection.authorizationCopyLabel}
            >
              <code className="text-xs [overflow-wrap:anywhere]">
                <ForeignText>{text.connection.authorizationValue}</ForeignText>
              </code>
            </KeyValueRow>
          </dl>
          <hr className="my-3 border-v2-divider" />
          <p className="mb-1.5 text-sm font-medium text-v2-fg-secondary">{text.sections.scopes}</p>
          <DataTable label={text.sections.scopes} minWidth="min-w-[26rem]">
            <TableHeader columns={text.scopeTable.columns} />
            <tbody>
              {getApiScopeRows().map(({ scope, groupIds }) => (
                <tr key={scope} className="group/row">
                  <td className="sticky left-0 z-10 border-b border-v2-divider bg-v2-surface py-2 pr-4 align-top group-last/row:border-b-0">
                    <code className="whitespace-nowrap text-xs">{scope}</code>
                  </td>
                  <td className="border-b border-v2-divider py-2 pr-3 align-top group-last/row:border-b-0">
                    {scopeText.names.read(scope)}
                  </td>
                  <td className="border-b border-v2-divider py-2 pr-3 align-top text-v2-fg-secondary group-last/row:border-b-0">
                    {groupIds.map((groupId, index) => (
                      <Fragment key={groupId}>
                        {index > 0 ? ", " : null}
                        <a href={`#${API_ROUTE_GROUP_ANCHORS[groupId]}`} className={linkClassName}>
                          {text.groupTitle(groupId)}
                        </a>
                      </Fragment>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </DocsCard>
      </div>
    </DocsGroup>
  );
}

function PromptBlock({ prompt }: { prompt: string }) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const text = useApiDocsText();
  return (
    <div>
      <div className="mb-1 flex min-h-7 items-center justify-between gap-3">
        <BlockLabel>{text.agentPromptLabel}</BlockLabel>
        <CopyTextButton
          value={prompt}
          accessibleContext={text.agentPromptLabel}
          variant="text"
          onStatusChange={setCopyStatus}
        />
      </div>
      <p className="whitespace-pre-wrap rounded-md bg-v2-inset px-3.5 py-3 text-sm leading-6 [overflow-wrap:anywhere]">
        {prompt}
      </p>
      <CopyStatusMessage status={copyStatus} />
    </div>
  );
}

const labelColumnClassNames = {
  narrow: "@min-[30rem]/docs:grid-cols-[5.5rem_minmax(0,1fr)_auto]",
  wide: "@min-[30rem]/docs:grid-cols-[6.5rem_minmax(0,1fr)_auto]",
  long: "@min-[30rem]/docs:grid-cols-[9rem_minmax(0,1fr)_auto]",
};

function KeyValueRow({
  id,
  label,
  copyValue,
  copyLabel,
  labelWidth = "wide",
  children,
}: {
  id?: string;
  label: string;
  copyValue: string;
  copyLabel: string;
  labelWidth?: keyof typeof labelColumnClassNames;
  children: ReactNode;
}) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  return (
    <div
      id={id}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md text-sm",
        labelColumnClassNames[labelWidth],
        id && cn("-mx-1.5 px-1.5 target:bg-v2-highlight", docsAnchorClassName),
      )}
    >
      <dt className="col-span-2 text-v2-fg-secondary @min-[30rem]/docs:col-span-1">{label}</dt>
      <dd className="min-w-0">{children}</dd>
      <dd>
        <CopyTextButton value={copyValue} variant="icon" label={copyLabel} onStatusChange={setCopyStatus} />
      </dd>
      <dd className="col-span-full empty:hidden">
        <CopyStatusMessage status={copyStatus} />
      </dd>
    </div>
  );
}

function CommonGroup({ siteHost }: { siteHost: string }) {
  const text = useApiDocsText();
  const errorExample = formatApiErrorExampleJson({
    error: {
      ...API_GUIDE_COPY.errorExample,
      docs: `${siteHost.replace(/\/+$/, "")}/developers/docs#error-${API_GUIDE_COPY.errorExample.code}`,
    },
  });
  const errorCount = Object.keys(API_PUBLIC_ERRORS).length;

  return (
    <DocsGroup id={API_DOCS_ANCHORS.common} title={text.groups.common}>
      <section id={API_DOCS_ANCHORS.errors} data-toc-target className={cn("space-y-v2-group-gap", docsAnchorClassName)}>
        <h4 className="flex items-baseline gap-2 text-base font-semibold">
          {text.sections.errors}
          <span className="text-sm font-normal tabular-nums text-v2-fg-tertiary">{errorCount}</span>
        </h4>
        <div className="space-y-3.5 rounded-lg bg-v2-surface p-v2-block-p">
          <ErrorTable />
          <CodeBlock label={text.errorExampleLabel}>{errorExample}</CodeBlock>
        </div>
      </section>
      <div className="grid gap-v2-block-gap @min-[47.5rem]/docs:grid-cols-2 @min-[47.5rem]/docs:items-start">
        <DocsCard id={API_DOCS_ANCHORS.limits} title={text.sections.limits}>
          <dl className="space-y-1 text-sm">
            {text.pageLimits.map(({ label, value }) => (
              <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 py-0.5">
                <dt className="text-v2-fg-secondary">{label}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </DocsCard>
        <DocsCard id={API_DOCS_ANCHORS.paging} title={text.sections.paging}>
          <ul className="space-y-1 text-sm text-v2-fg-secondary">
            {text.cursorAndLimit.map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden="true" className="text-v2-fg-tertiary">
                  ·
                </span>
                <span>
                  <InlineCodeText text={line} />
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1">
            {API_PAGED_ROUTES.map((route) => (
              <RouteChip key={route.id} route={route} />
            ))}
          </div>
        </DocsCard>
      </div>
    </DocsGroup>
  );
}

function ErrorTable() {
  const text = useApiDocsText();
  const groups = new Map<number, ApiPublicErrorCode[]>();
  for (const code of Object.keys(API_PUBLIC_ERRORS) as ApiPublicErrorCode[]) {
    const status = API_PUBLIC_ERRORS[code].status;
    groups.set(status, [...(groups.get(status) ?? []), code]);
  }

  return (
    <DataTable label={text.sections.errors} minWidth="min-w-[20rem]">
      <thead className="text-xs font-semibold text-v2-fg-tertiary">
        <tr>
          {text.errorTable.columns.map((column) => (
            <th key={column} scope="col" className="border-b border-v2-divider pb-1.5 pr-3">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      {Array.from(groups.entries()).map(([status, codes], groupIndex) => (
        <tbody key={status}>
          {codes.map((code, rowIndex) => {
            const conditions = getApiRouteErrorConditions(code);
            const borderTop = groupIndex > 0 && rowIndex === 0 ? "border-t border-v2-divider" : "";
            return (
              <tr key={code} id={`error-${code}`} className={cn("group/error", docsAnchorClassName)}>
                {rowIndex === 0 ? (
                  <th
                    scope="rowgroup"
                    rowSpan={codes.length}
                    className={cn("w-14 py-2 pr-4 align-top font-semibold tabular-nums", borderTop)}
                  >
                    {status}
                  </th>
                ) : null}
                <td className={cn("py-2 align-top group-target/error:bg-v2-highlight", borderTop)}>
                  <p>
                    <code className="text-xs text-v2-fg">{code}</code>{" "}
                    <span className="font-semibold">{text.errorTitle(code)}</span>
                  </p>
                  <p className="text-v2-fg-secondary">
                    <InlineCodeText text={text.errorDescription(code)} />
                  </p>
                  {conditions.map(({ condition, routes }) => (
                    <div key={condition} className="mt-1.5 text-sm text-v2-fg-secondary">
                      <p>
                        <ForeignText>{text.errorCondition(condition)}</ForeignText>
                      </p>
                      <div className="mt-0.5 flex flex-wrap gap-x-3.5 gap-y-1">
                        {routes.map((route) => (
                          <RouteChip key={route.id} route={route} />
                        ))}
                      </div>
                    </div>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </DataTable>
  );
}
