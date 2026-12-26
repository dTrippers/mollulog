import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { Fragment, type ReactNode, useState } from "react";
import { type CopyStatus, CopyStatusMessage, CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { ForeignText } from "~/components/v2/primitives/ForeignText";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { getApiRouteAnchor, isApiStudentStateField } from "~/domain/mollulog-api-guide";
import { type ApiSchemaField, getApiSchemaFields } from "~/domain/mollulog-api-schemas";
import {
  type ApiRouteMethod,
  type ApiRouteSpec,
  documentedRouteScopes,
  formatApiCurlCommand,
} from "~/domain/mollulog-api-spec";
import { localizedPath, NUMBER_LOCALES } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { useApiDocsText } from "./api-docs-text";

/**
 * Anchored blocks settle below the mobile header, the sticky screen tabs and the table-of-contents row on stacked
 * layouts, and near the top when the Aside is beside Main.
 */
export const docsAnchorClassName =
  "scroll-mt-[calc(var(--mobile-header-height,0px)+var(--v2-toolbar-sticky-height,var(--spacing-v2-row-min))+3.5rem)] @min-[48rem]/page-available:scroll-mt-4";

const linkClassName = cn("text-v2-link underline-offset-4 hover:underline v2-interaction-transition", v2FocusRing);

/** Renders `code` spans written with backticks in spec copy. */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string never reorder.
          <code key={index} className="text-[0.9em] text-v2-fg">
            {part}
          </code>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string never reorder.
          <Fragment key={index}>
            <ForeignText>{part}</ForeignText>
          </Fragment>
        ),
      )}
    </>
  );
}

const methodClassNames: Record<ApiRouteMethod, string> = {
  GET: "text-v2-accent",
  POST: "text-v2-success",
  PUT: "text-v2-warning",
  PATCH: "text-v2-warning",
  DELETE: "text-v2-danger",
};

export function MethodLabel({ method, className }: { method: ApiRouteMethod; className?: string }) {
  return <code className={cn("text-xs font-bold", methodClassNames[method], className)}>{method}</code>;
}

/** A route as a link: method and path, for the error table and the pagination card. */
export function RouteChip({ route }: { route: Pick<ApiRouteSpec, "method" | "path" | "displayPath"> }) {
  return (
    <a
      href={`#${getApiRouteAnchor(route)}`}
      className={cn("inline-flex items-baseline gap-1.5 rounded-sm", v2FocusRing)}
    >
      <MethodLabel method={route.method} className="text-[0.6875rem]" />
      <code className="text-xs text-v2-fg-secondary hover:text-v2-fg">{route.displayPath}</code>
    </a>
  );
}

export function DocsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} data-toc-target className={cn("space-y-v2-group-gap", docsAnchorClassName)}>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function DocsCard({
  id,
  title,
  children,
  className,
}: {
  id?: string;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      data-toc-target={id ? true : undefined}
      className={cn("min-w-0 rounded-lg bg-v2-surface p-v2-block-p", id && docsAnchorClassName, className)}
    >
      {title ? <h4 className="mb-v2-group-gap text-base font-semibold">{title}</h4> : null}
      {children}
    </section>
  );
}

export function BlockLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-xs font-semibold text-v2-fg-tertiary", className)}>{children}</p>;
}

/**
 * A horizontally scrollable table region; the first column stays in place while it scrolls. The region is a size
 * container, so a field table can size its last column to the width beside the first one (see FieldColumns).
 */
export function DataTable({
  label,
  minWidth = "min-w-[32rem]",
  children,
}: {
  label: string;
  minWidth?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn("@container/table relative w-full overflow-x-auto rounded-sm", v2FocusRing)}
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: A horizontally scrollable table needs keyboard scrolling.
      tabIndex={0}
    >
      <table className={cn("w-full border-separate border-spacing-0 text-left text-sm", minWidth)}>{children}</table>
    </section>
  );
}

export function TableHeader({ columns }: { columns: readonly string[] }) {
  return (
    <thead className="text-xs font-semibold text-v2-fg-tertiary @max-[24.5rem]/table:[&:lang(en)]:text-[0.625rem] @max-[24.5rem]/table:[&:lang(en)]:tracking-tight">
      <tr>
        {columns.map((column, index) => (
          <th
            className={cn(
              "whitespace-nowrap border-b border-v2-divider pb-1.5 pr-3",
              index === 0 && "sticky left-0 z-10 bg-v2-surface",
            )}
            key={column}
            scope="col"
          >
            {column}
          </th>
        ))}
      </tr>
    </thead>
  );
}

const cellClassName = "border-b border-v2-divider py-2 pr-3 align-top group-last/row:border-b-0";
const firstCellClassName = "sticky left-0 z-10 bg-v2-surface pr-4";

export function CodeBlock({
  children,
  label,
  status,
  copyContext,
  copyable = true,
  collapsible = false,
}: {
  children: string;
  label: string;
  status?: number;
  copyContext?: string;
  copyable?: boolean;
  collapsible?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const text = useApiDocsText();
  const pre = (
    <section
      aria-label={text.codeRegionLabel(label)}
      className={cn("relative overflow-x-auto rounded-md bg-v2-inset text-v2-fg", collapsible && "rounded-t-none")}
    >
      <pre
        // biome-ignore lint/a11y/noNoninteractiveTabindex: A horizontally scrollable code sample needs keyboard scrolling.
        tabIndex={0}
        className={cn(
          "min-w-max whitespace-pre rounded-md px-3.5 py-3 text-xs leading-5",
          collapsible && "pt-1",
          v2FocusRing,
        )}
      >
        <ForeignText>{children}</ForeignText>
      </pre>
    </section>
  );
  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-7 items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-v2-fg-tertiary">
          {status ? (
            <span
              className={cn(
                "rounded-sm bg-v2-inset px-1.5 tabular-nums",
                status < 300 ? "text-v2-success" : "text-v2-fg",
              )}
            >
              {status}
            </span>
          ) : null}
          {label}
        </p>
        {copyable ? (
          <CopyTextButton
            value={children}
            variant="text"
            accessibleContext={copyContext ?? label}
            onStatusChange={setCopyStatus}
          />
        ) : null}
      </div>
      {collapsible ? (
        <details className="group/code">
          <summary
            className={cn(
              "flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md bg-v2-inset px-3 text-sm text-v2-fg-secondary hover:text-v2-fg group-open/code:rounded-b-none [&::-webkit-details-marker]:hidden v2-interaction-transition",
              v2FocusRing,
            )}
          >
            <ChevronDownIcon
              aria-hidden="true"
              className="size-4 motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open/code:rotate-180"
            />
            <span className="group-open/code:hidden">{text.endpoint.expand}</span>
            <span className="hidden group-open/code:inline">{text.endpoint.collapse}</span>
          </summary>
          {pre}
        </details>
      ) : (
        pre
      )}
      <CopyStatusMessage status={copyStatus} />
    </div>
  );
}

/** A response example longer than this many lines starts folded. */
const RESPONSE_FOLD_LINES = 14;

function ValueList({ values }: { values: NonNullable<ApiSchemaField["values"]> }) {
  const text = useApiDocsText();
  const rows = values.map(({ value, meaning }) => ({ value, meaning: meaning ? text.valueMeaning(meaning) : meaning }));
  const hasMeaning = rows.some(({ value, meaning }) => meaning && meaning !== value);
  return (
    <details className="group/values">
      <summary
        className={cn(
          "-ml-2 inline-flex h-6 cursor-pointer list-none items-center gap-1 rounded-sm px-2 text-sm text-v2-link hover:bg-v2-hover [&::-webkit-details-marker]:hidden v2-interaction-transition",
          v2FocusRing,
        )}
      >
        <span className="tabular-nums">{text.fieldTable.values(values.length)}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open/values:rotate-180"
        />
      </summary>
      <dl
        className={cn(
          "mt-1 grid gap-x-3.5 gap-y-0.5 rounded-md bg-v2-inset px-2.5 py-2 text-sm",
          hasMeaning ? "grid-cols-[max-content_minmax(0,1fr)]" : "grid-cols-[repeat(auto-fill,minmax(4rem,1fr))]",
        )}
      >
        {rows.map(({ value, meaning }) =>
          hasMeaning ? (
            <Fragment key={value}>
              <dt>
                <code className="text-xs text-v2-fg">{value}</code>
              </dt>
              <dd className="text-v2-fg-secondary">
                {meaning && meaning !== value ? <ForeignText>{meaning}</ForeignText> : null}
              </dd>
            </Fragment>
          ) : (
            <dt key={value}>
              <code className="text-xs text-v2-fg">{value}</code>
            </dt>
          ),
        )}
      </dl>
    </details>
  );
}

function FieldName({ path, parentPath }: { path: string; parentPath: string | null }) {
  const cut = parentPath === null ? 0 : path.lastIndexOf(".") + 1;
  return (
    <code className="text-xs [overflow-wrap:anywhere]">
      {cut > 0 ? <span className="text-v2-fg-tertiary">{path.slice(0, cut)}</span> : null}
      {path.slice(cut)}
    </code>
  );
}

function FieldDescription({ field, notes }: { field: ApiSchemaField; notes: readonly string[] }) {
  const language = useSiteLanguage();
  const text = useApiDocsText();
  const hasRange = !field.values && (field.minimum !== null || field.maximum !== null);
  const formatNumber = (value: number | null) => (value === null ? "" : value.toLocaleString(NUMBER_LOCALES[language]));
  return (
    <div className="space-y-1 text-v2-fg-secondary">
      {field.description ? (
        <p>
          <InlineCodeText text={text.fieldDescription(field.description)} />
        </p>
      ) : null}
      {hasRange ? (
        <p className="tabular-nums">
          {text.fieldTable.range} {formatNumber(field.minimum)}–{formatNumber(field.maximum)}
        </p>
      ) : null}
      {field.values ? <ValueList values={field.values} /> : null}
      {notes.map((note) => (
        <p key={note} className="text-xs text-v2-fg-tertiary">
          <InlineCodeText text={note} />
        </p>
      ))}
    </div>
  );
}

type FieldTableKind = "body" | "response";

/**
 * Column widths of the field tables. The columns share the table by percentage, and a region narrower than the
 * table's minimum width scrolls it. Only where the sticky name column would cover the start of the description at
 * the end of that scroll (a region narrower than the minimum width less the columns between name and description)
 * does the description column take exactly the width beside the name column, so the whole description shows right
 * of the names (`100cqw` is the region's width).
 */
const fieldColumnWidths: Record<FieldTableKind, string[]> = {
  body: [
    "w-[27%] @max-[24.5rem]/table:w-34",
    "w-[9%] @max-[24.5rem]/table:w-12",
    "w-[15%] @max-[24.5rem]/table:w-26",
    "w-[11%] @max-[24.5rem]/table:w-12",
    "@max-[24.5rem]/table:w-[calc(100cqw-8.5rem)]",
  ],
  response: [
    "w-[34%] @max-[26.25rem]/table:w-34",
    "w-[20%] @max-[26.25rem]/table:w-26",
    "@max-[26.25rem]/table:w-[calc(100cqw-8.5rem)]",
  ],
};

/** The table width of a field table: at least its comfortable width where it fits, the column sum where it scrolls. */
export const fieldTableClassNames: Record<FieldTableKind, string> = {
  body: "table-fixed min-w-[37.5rem] @max-[24.5rem]/table:min-w-0",
  response: "table-fixed min-w-[32.5rem] @max-[26.25rem]/table:min-w-0",
};

function FieldColumns({ kind }: { kind: FieldTableKind }) {
  return (
    <colgroup>
      {fieldColumnWidths[kind].map((width, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed column layout.
        <col key={index} className={width} />
      ))}
    </colgroup>
  );
}

function FieldRows({
  fields,
  parentPath,
  route,
  kind,
}: {
  fields: readonly ApiSchemaField[];
  parentPath: string | null;
  route: ApiRouteSpec;
  kind: FieldTableKind;
}) {
  const text = useApiDocsText();
  const rows = fields.filter((field) => field.parentPath === parentPath);
  return (
    <>
      {rows.map((field) => {
        const children = fields.filter((child) => child.parentPath === field.path);
        const notes = isApiStudentStateField(field.name) ? text.stateFieldNotes(route, field.name, kind) : [];
        const shownPath = `${field.path}${field.type.startsWith("array") ? "[]" : ""}`;
        return (
          <Fragment key={field.path}>
            <tr className="group/row">
              <td className={cn(cellClassName, parentPath === null && firstCellClassName)}>
                <FieldName path={field.path} parentPath={parentPath} />
              </td>
              {kind === "body" ? (
                <td className={cn(cellClassName, "text-v2-fg-secondary")}>{text.parameterTable.locations.body}</td>
              ) : null}
              <td className={cn(cellClassName, "text-v2-fg-secondary [overflow-wrap:anywhere]")}>
                <code className="text-xs">
                  {field.type}
                  {field.nullable ? " | null" : ""}
                </code>
              </td>
              {kind === "body" ? <RequiredCell required={field.required} /> : null}
              <td className={cellClassName}>
                <FieldDescription field={field} notes={notes} />
              </td>
            </tr>
            {children.length > 0 ? (
              <tr className="group/row">
                <td colSpan={kind === "body" ? 5 : 3} className={cn(cellClassName, "py-0 pr-0")}>
                  <details className="group/children">
                    <summary
                      className={cn(
                        "flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-sm px-1 text-sm text-v2-link hover:bg-v2-hover [&::-webkit-details-marker]:hidden v2-interaction-transition",
                        v2FocusRing,
                      )}
                    >
                      <ChevronDownIcon
                        aria-hidden="true"
                        className="size-3.5 motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open/children:rotate-180"
                      />
                      <span>
                        <code className="text-xs text-v2-fg-secondary">{shownPath}</code>{" "}
                        <span className="tabular-nums">{text.fieldTable.children(children.length)}</span>
                      </span>
                    </summary>
                    <table className="w-full table-fixed border-separate border-spacing-0 border-t border-v2-divider text-sm">
                      <FieldColumns kind={kind} />
                      <tbody>
                        <FieldRows fields={fields} parentPath={field.path} route={route} kind={kind} />
                      </tbody>
                    </table>
                  </details>
                </td>
              </tr>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}

function RequiredCell({ required }: { required: boolean }) {
  const text = useApiDocsText();
  return (
    <td
      className={cn(cellClassName, "whitespace-nowrap @max-[24.5rem]/table:[&:lang(en)]:text-[0.625rem] @max-[24.5rem]/table:[&:lang(en)]:tracking-tight", required ? "font-semibold text-v2-fg" : "text-v2-fg-secondary")}
    >
      {required ? text.parameterTable.required : text.parameterTable.optional}
    </td>
  );
}

function ParameterTable({ route }: { route: ApiRouteSpec }) {
  const text = useApiDocsText();
  const bodyFields = route.requestSchema ? getApiSchemaFields(route.requestSchema) : [];
  return (
    <DataTable label={text.endpoint.parameters} minWidth={fieldTableClassNames.body}>
      <FieldColumns kind="body" />
      <TableHeader columns={text.parameterTable.columns} />
      <tbody>
        {route.parameters.map((parameter) => (
          <tr key={parameter.name} className="group/row">
            <td className={cn(cellClassName, firstCellClassName)}>
              <code className="text-xs">{parameter.name}</code>
            </td>
            <td className={cn(cellClassName, "text-v2-fg-secondary")}>
              {text.parameterTable.locations[parameter.location]}
            </td>
            <td className={cn(cellClassName, "text-v2-fg-secondary")}>
              <code className="text-xs">{parameter.type}</code>
            </td>
            <RequiredCell required={parameter.required} />
            <td className={cn(cellClassName, "text-v2-fg-secondary")}>
              <p>
                <InlineCodeText text={text.parameterDescription(route, parameter)} />
              </p>
              {parameter.name === "limit" || parameter.name === "cursor" ? (
                <a href="#paging" className={cn("mt-1 inline-block", linkClassName)}>
                  {text.sections.paging}
                </a>
              ) : null}
            </td>
          </tr>
        ))}
        <FieldRows fields={bodyFields} parentPath={null} route={route} kind="body" />
      </tbody>
    </DataTable>
  );
}

function ResponseFieldTable({ route }: { route: ApiRouteSpec }) {
  const text = useApiDocsText();
  return (
    <DataTable label={text.endpoint.responseFields} minWidth={fieldTableClassNames.response}>
      <FieldColumns kind="response" />
      <TableHeader columns={text.fieldTable.columns} />
      <tbody>
        <FieldRows fields={getApiSchemaFields(route.responseSchema)} parentPath={null} route={route} kind="response" />
      </tbody>
    </DataTable>
  );
}

/** One route in the fixed order: method and path, summary, scopes, notes, parameters, examples, response fields. */
export function RouteCard({ route, baseUrl, siteHost }: { route: ApiRouteSpec; baseUrl: string; siteHost: string }) {
  const [linkCopyStatus, setLinkCopyStatus] = useState<CopyStatus>("idle");
  const language = useSiteLanguage();
  const text = useApiDocsText();
  const anchor = getApiRouteAnchor(route);
  const scopes = documentedRouteScopes(route.requiredScopes);
  const notes = text.routeNotes(route);
  const hasParameters = route.parameters.length > 0 || Boolean(route.requestSchema);
  const responseJson = JSON.stringify(route.responseExample.body, null, 2);
  const leftBlockCount = 1 + (notes.length > 0 ? 1 : 0) + (hasParameters ? 1 : 0) + 1;
  const copy = text.endpoint;

  return (
    <section
      id={anchor}
      data-toc-target
      className={cn("relative rounded-lg bg-v2-surface target:outline-2 target:outline-v2-accent", docsAnchorClassName)}
    >
      <details open className="group/route">
        <summary
          className={cn(
            "grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_2rem_1rem] items-center gap-x-3 gap-y-0.5 rounded-lg px-v2-block-p py-3 hover:bg-v2-hover group-open/route:rounded-b-none [&::-webkit-details-marker]:hidden v2-interaction-transition",
            v2FocusRing,
          )}
        >
          <MethodLabel method={route.method} className="min-w-[3.6em] text-[0.8125rem]" />
          <code className="text-sm font-semibold text-v2-fg [overflow-wrap:anywhere]">{route.displayPath}</code>
          <span aria-hidden="true" />
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 text-v2-fg-tertiary motion-safe:transition-transform motion-safe:duration-v2-base motion-safe:ease-v2-standard group-open/route:rotate-180"
          />
          <span className="col-start-2 text-sm text-v2-fg-secondary">{text.routeSummary(route)}</span>
        </summary>
        <div className="flex flex-col gap-4 px-v2-block-p pb-v2-block-p pt-1 @min-[62.5rem]/docs:grid @min-[62.5rem]/docs:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @min-[62.5rem]/docs:items-start @min-[62.5rem]/docs:gap-x-v2-column-gap">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-sm @min-[62.5rem]/docs:col-start-1">
            <BlockLabel>{copy.requiredScopes}</BlockLabel>
            {scopes.length === 0 ? (
              <span>{copy.noScopes}</span>
            ) : (
              scopes.map((scope, index) => (
                <Fragment key={scope}>
                  {index > 0 ? <span className="text-v2-fg-tertiary">{copy.scopeJoiner}</span> : null}
                  <code className="rounded-sm bg-v2-inset px-1.5 text-xs leading-5">{scope}</code>
                </Fragment>
              ))
            )}
          </div>
          {notes.length > 0 ? (
            <div className="space-y-1 @min-[62.5rem]/docs:col-start-1">
              <BlockLabel>{copy.notes}</BlockLabel>
              <ul className="space-y-0.5 text-sm text-v2-fg-secondary">
                {notes.map((note) => (
                  <li key={note} className="flex gap-2">
                    <span aria-hidden="true" className="text-v2-fg-tertiary">
                      ·
                    </span>
                    <span>
                      <InlineCodeText text={note} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {hasParameters ? (
            <div className="min-w-0 space-y-1 @min-[62.5rem]/docs:col-start-1">
              <BlockLabel>{copy.parameters}</BlockLabel>
              <ParameterTable route={route} />
            </div>
          ) : null}
          <div
            className="flex min-w-0 flex-col gap-3.5 @min-[62.5rem]/docs:sticky @min-[62.5rem]/docs:top-4 @min-[62.5rem]/docs:col-start-2 @min-[62.5rem]/docs:row-start-1"
            style={{ gridRowEnd: `span ${leftBlockCount}` }}
          >
            <CodeBlock label={copy.requestExample} copyContext={copy.requestExampleContext(route.method, route.path)}>
              {formatApiCurlCommand(baseUrl, route, text.credential)}
            </CodeBlock>
            <CodeBlock
              label={copy.response}
              status={route.responseExample.status}
              copyContext={copy.responseExampleContext(route.method, route.path)}
              collapsible={responseJson.split("\n").length > RESPONSE_FOLD_LINES}
            >
              {responseJson}
            </CodeBlock>
          </div>
          <div className="min-w-0 space-y-1 @min-[62.5rem]/docs:col-start-1">
            <BlockLabel>{copy.responseFields}</BlockLabel>
            <ResponseFieldTable route={route} />
          </div>
        </div>
      </details>
      <div className="absolute right-[calc(var(--spacing-v2-block-p)+1.5rem)] top-2">
        <CopyTextButton
          value={`${siteHost.replace(/\/+$/, "")}${localizedPath("/developers/docs", language)}#${anchor}`}
          variant="icon"
          label={copy.linkCopy(route.method, route.path)}
          onStatusChange={setLinkCopyStatus}
        />
      </div>
      {linkCopyStatus === "failed" ? (
        <div className="px-v2-block-p pb-2">
          <CopyStatusMessage status={linkCopyStatus} />
        </div>
      ) : (
        <CopyStatusMessage status={linkCopyStatus} />
      )}
    </section>
  );
}
