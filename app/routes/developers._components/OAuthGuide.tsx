import { useState } from "react";
import { type CopyStatus, CopyStatusMessage, CopyTextButton } from "~/components/v2/features/developers/CopyTextButton";
import {
  API_GUIDE_COPY,
  API_OAUTH_GUIDE,
  createOAuthAuthorizationExample,
  createOAuthTokenRequestExample,
  createOAuthTokenResponseExample,
} from "~/domain/mollulog-api-guide";
import { cn } from "~/lib/utils";
import { BlockLabel, CodeBlock, docsAnchorClassName, InlineCodeText } from "./ApiDocsComponents";

export const OAUTH_GUIDE_ANCHOR = "oauth-guide";

/** How an app signs a MolluLog user in, for the people who can register apps: the applications tab shows it. */
export function OAuthGuide({
  authorizeUrl,
  tokenUrl,
  expiresIn,
}: {
  authorizeUrl: string;
  tokenUrl: string;
  expiresIn: number;
}) {
  return (
    <section
      id={OAUTH_GUIDE_ANCHOR}
      className={cn("space-y-v2-group-gap", docsAnchorClassName)}
      aria-labelledby="oauth-guide-title"
    >
      <h2 id="oauth-guide-title" className="text-lg font-semibold">
        {API_GUIDE_COPY.groups.oauth}
      </h2>
      <div className="@container/oauth rounded-lg bg-v2-surface p-v2-block-p">
        <h3 className="mb-v2-group-gap text-base font-semibold">{API_GUIDE_COPY.sections.oauth}</h3>
        <div className="flex flex-col gap-5 @min-[50rem]/oauth:grid @min-[50rem]/oauth:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @min-[50rem]/oauth:grid-rows-[auto_1fr] @min-[50rem]/oauth:items-start @min-[50rem]/oauth:gap-x-v2-column-gap">
          <div className="space-y-3 @min-[50rem]/oauth:col-start-1 @min-[50rem]/oauth:row-start-1">
            <p className="text-sm leading-6 text-v2-fg-secondary">
              <InlineCodeText text={API_OAUTH_GUIDE.flow} />
            </p>
            <dl className="space-y-2 text-sm">
              <UrlRow
                label={API_OAUTH_GUIDE.authorizeUrlLabel}
                url={authorizeUrl}
                copyContext={API_OAUTH_GUIDE.authorizeUrlCopyContext}
              />
              <UrlRow
                label={API_OAUTH_GUIDE.tokenUrlLabel}
                url={tokenUrl}
                copyContext={API_OAUTH_GUIDE.tokenUrlCopyContext}
              />
            </dl>
          </div>
          <div className="flex min-w-0 flex-col gap-3.5 @min-[50rem]/oauth:col-start-2 @min-[50rem]/oauth:row-span-2 @min-[50rem]/oauth:row-start-1">
            <CodeBlock label={API_OAUTH_GUIDE.authorizationExampleLabel}>
              {createOAuthAuthorizationExample(authorizeUrl)}
            </CodeBlock>
            <CodeBlock label={API_OAUTH_GUIDE.tokenRequestExampleLabel}>
              {createOAuthTokenRequestExample(tokenUrl)}
            </CodeBlock>
            <CodeBlock
              label={API_OAUTH_GUIDE.tokenResponseExampleLabel}
              status={200}
              copyContext={API_OAUTH_GUIDE.tokenResponseCopyContext}
            >
              {createOAuthTokenResponseExample(expiresIn)}
            </CodeBlock>
          </div>
          <div className="space-y-1.5 @min-[50rem]/oauth:col-start-1 @min-[50rem]/oauth:row-start-2">
            <BlockLabel>{API_OAUTH_GUIDE.rulesLabel}</BlockLabel>
            <ul className="space-y-1 text-sm text-v2-fg-secondary">
              {API_OAUTH_GUIDE.rules.map((rule) => (
                <li key={rule} className="flex gap-2">
                  <span aria-hidden="true" className="text-v2-fg-tertiary">
                    ·
                  </span>
                  <span>
                    <InlineCodeText text={rule} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function UrlRow({ label, url, copyContext }: { label: string; url: string; copyContext: string }) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @min-[30rem]/oauth:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
      <dt className="col-span-2 text-v2-fg-secondary @min-[30rem]/oauth:col-span-1">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">
        <code className="text-xs">{url}</code>
      </dd>
      <dd>
        <CopyTextButton value={url} variant="icon" accessibleContext={copyContext} onStatusChange={setCopyStatus} />
      </dd>
      <dd className="col-span-full">
        <CopyStatusMessage status={copyStatus} />
      </dd>
    </div>
  );
}
