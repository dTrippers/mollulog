import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChartBarIcon,
  CodeBracketIcon,
  PencilSquareIcon,
  RectangleGroupIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";
import type { ElementType } from "react";
import type { HeadersFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Link, useLoaderData } from "react-router";
import { getActiveSensei } from "~/auth/authenticator.server";
import { ApiName } from "~/components/v2/features/developers/ApiName";
import { PageMain } from "~/components/v2/layout/PageMain";
import { getV2LinkTransitionProps } from "~/components/v2/layout/screen-transition";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useSignIn } from "~/contexts/SignInProvider";
import { useAddressLanguage, useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { canonicalUrl, metaSiteLanguage, socialMeta } from "~/lib/seo";
import type { SiteLanguage } from "~/lib/site-language";
import { messages as developerHomeMessages } from "~/messages/developers/developer-home";

export const meta: MetaFunction = ({ location, matches }) => {
  const language = metaSiteLanguage(matches);
  const title = developerHomeMessages[language].pageTitle;
  return [{ title }, ...socialMeta({ title, pathname: location.pathname, language })];
};

const privateHeaders = { "Cache-Control": "private, no-store" };
export const headers: HeadersFunction = ({ parentHeaders }) => {
  const responseHeaders = new Headers(parentHeaders);
  responseHeaders.set("Cache-Control", privateHeaders["Cache-Control"]);
  return responseHeaders;
};

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { env, ctx } = context.cloudflare;
  const sensei = await getActiveSensei(env, request, ctx);
  return data({ isSignedIn: Boolean(sensei) }, { headers: privateHeaders });
}

const useCasesFor = (language: SiteLanguage) => {
  const t = developerHomeMessages[language];
  return [
    { ...t.useData, Icon: TableCellsIcon },
    { ...t.automate, Icon: PencilSquareIcon },
    { ...t.share, Icon: RectangleGroupIcon },
  ];
};

export default function DevelopersIndex() {
  const loaderData = useLoaderData<typeof loader>();
  const { showSignIn } = useSignIn();
  const addressLanguage = useAddressLanguage();
  const language = useSiteLanguage();
  const t = developerHomeMessages[language];

  return (
    <PageMain>
      <div className="@container flex flex-col gap-[clamp(2.5rem,6cqi,4rem)] pt-2 pb-8">
        <section aria-labelledby="api-introduction" className="flex flex-col items-start gap-4.5">
          <h2
            id="api-introduction"
            className="break-keep text-[clamp(2rem,5.2cqi,3.25rem)] leading-[1.08] font-bold tracking-[-0.035em]"
          >
            {t.heroFirst}
            <span className="block text-v2-fg-tertiary">{t.heroSecond}</span>
          </h2>
          <p className="max-w-[34em] break-keep text-[0.9375rem] leading-relaxed text-v2-fg-secondary @3xl:text-base">
            {t.heroDescription}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            {loaderData.isSignedIn ? (
              <Link to="/developers/keys" className={introCtaClassName()} {...getV2LinkTransitionProps("crossfade")}>
                {t.createKey}
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            ) : (
              <Button variant="primary" className={introCtaClassName()} onClick={showSignIn}>
                {t.signInForKey}
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Button>
            )}
            <Link
              to="/developers/docs"
              className={v2ButtonClassName({ variant: "secondary", className: introCtaSizeClassName })}
              {...getV2LinkTransitionProps("crossfade")}
            >
              {t.viewDocs}
              <ArrowUpRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="api-use-cases">
          <h2 id="api-use-cases" className="text-lg font-bold tracking-[-0.01em]">
            {t.useCasesTitle}
          </h2>
          <div className="mt-3.5 grid gap-3 @min-[640px]:grid-cols-3">
            <ApiConnections />
            <ul className="grid gap-3 @min-[640px]:flex @min-[640px]:flex-col">
              {useCasesFor(language).map(({ title, description, Icon }) => (
                <li key={title} className="rounded-lg bg-v2-surface p-5.5 @min-[640px]:min-h-[150px] @min-[640px]:flex-1">
                  <span className="flex size-10 items-center justify-center rounded-md bg-v2-dev-accent/15 text-v2-dev-accent">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4.5 text-base font-semibold">{title}</h3>
                  <p className="mt-1.5 break-keep text-[0.9rem] leading-relaxed text-v2-fg-secondary">{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="api-usage-notice"
          className="grid gap-3.5 rounded-lg bg-v2-surface p-5.5 @min-[640px]:grid-cols-[180px_minmax(0,1fr)] @min-[640px]:px-7 @min-[640px]:py-6.5"
        >
          <h2 id="api-usage-notice" className="text-base font-bold tracking-[-0.01em]">
            {t.noticeTitle}
          </h2>
          <ul className="list-disc space-y-2.5 break-keep pl-5 text-[0.9rem] leading-relaxed text-v2-fg-secondary marker:text-v2-fg-tertiary">
            <li>{t.noticeUnofficial}</li>
            <li>{t.noticePurpose}</li>
            <li>{t.noticeLimits}</li>
            <li>{t.noticeFreeUse}</li>
            <li>
              {t.feedbackBefore}{" "}
              <a
                href={canonicalUrl("/contact", addressLanguage)}
                className="rounded-sm text-v2-link underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
              >
                {t.feedbackLink}
              </a>{" "}
              {t.feedbackAfter}
            </li>
          </ul>
        </section>
      </div>
    </PageMain>
  );
}

// The hero's two actions are a step larger than the v2 control height, as in the approved home design (MLLG-248).
const introCtaSizeClassName = "min-h-10 gap-2.5 px-4.5 text-[0.9375rem] font-semibold";

function introCtaClassName() {
  return v2ButtonClassName({
    variant: "primary",
    className: `${introCtaSizeClassName} bg-v2-dev-accent-strong text-v2-dev-on-accent hover:opacity-100 hover:brightness-90 v2-interaction-transition`,
  });
}

// Tool positions in the wide figure, as percentages of the figure; the dashed lines run from the center to each tool.
const connectionToolsFor = (language: SiteLanguage) => {
  const t = developerHomeMessages[language];
  return [
    {
      ...t.spreadsheet,
      Icon: TableCellsIcon,
      x: 24,
      y: 22,
      positionClassName: "@min-[26rem]:left-[24%] @min-[26rem]:top-[22%]",
    },
    {
      ...t.dashboard,
      Icon: ChartBarIcon,
      // Keep the wider English badge clear of the center glyph even at the 26rem switch.
      x: language === "en" ? 72 : 76,
      y: language === "en" ? 22 : 36,
      positionClassName: language === "en"
        ? "@min-[26rem]:left-[72%] @min-[26rem]:top-[22%]"
        : "@min-[26rem]:left-[76%] @min-[26rem]:top-[36%]",
    },
    {
      ...t.sharedTool,
      Icon: RectangleGroupIcon,
      x: 40,
      y: 83,
      positionClassName: "@min-[26rem]:left-[40%] @min-[26rem]:top-[83%]",
    },
  ];
};

const orbitRingClassNames = ["size-[200px]", "size-[360px]", "size-[540px]"];

// The figure is its own container: when it is narrower than 26rem (which grows with the reader's font size, so
// larger text switches earlier), it becomes the center node above a stacked list of the tools.
function ApiConnections() {
  const language = useSiteLanguage();
  const connectionTools = connectionToolsFor(language);
  return (
    <figure
      aria-label={developerHomeMessages[language].figureLabel}
      className="@container relative isolate overflow-hidden rounded-lg bg-v2-surface @min-[640px]:col-span-2"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-radial-[circle_at_center] from-v2-dev-accent/15 to-transparent to-60%" />
      <div aria-hidden="true" className="hidden h-[340px] @min-[26rem]:block" />
      <div className="grid gap-2.5 px-4.5 pt-7 pb-5 @min-[26rem]:absolute @min-[26rem]:inset-0 @min-[26rem]:block @min-[26rem]:p-0">
        {orbitRingClassNames.map((sizeClassName) => (
          <div
            key={sizeClassName}
            aria-hidden="true"
            className={`absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 rounded-full border border-v2-dev-accent/45 opacity-50 @min-[26rem]:block ${sizeClassName}`}
          />
        ))}
        <svg
          aria-hidden="true"
          className="absolute inset-0 hidden size-full @min-[26rem]:block"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {connectionTools.map(({ title, x, y }) => (
            <path
              key={title}
              d={`M50 50 L${x} ${y}`}
              className="fill-none stroke-v2-dev-accent opacity-70 motion-safe:animate-v2-dev-flow"
              strokeWidth="1.5"
              strokeDasharray="4 6"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <div className="mb-2.5 grid justify-items-center gap-2.5 @min-[26rem]:absolute @min-[26rem]:top-1/2 @min-[26rem]:left-1/2 @min-[26rem]:mb-0 @min-[26rem]:-translate-x-1/2 @min-[26rem]:-translate-y-1/2">
          <div className="flex size-19 items-center justify-center rounded-lg bg-v2-dev-accent text-v2-dev-on-accent shadow-xl shadow-v2-dev-accent/35">
            <CodeBracketIcon className="size-9" aria-hidden="true" />
          </div>
          <p className="rounded-full bg-v2-surface px-2.5 py-0.5 text-[0.9rem] font-bold">
            <ApiName />
          </p>
        </div>
        {connectionTools.map(({ title, description, Icon, positionClassName }) => (
          <ConnectionExample
            key={title}
            Icon={Icon}
            title={title}
            description={description}
            className={positionClassName}
          />
        ))}
      </div>
    </figure>
  );
}

function ConnectionExample({
  Icon,
  title,
  description,
  className,
}: {
  Icon: ElementType;
  title: string;
  description: string;
  className: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg bg-v2-surface/90 py-3 pr-4 pl-3 shadow-lg shadow-v2-dev-shadow/10 backdrop-blur-sm dark:shadow-v2-dev-shadow/35 @min-[26rem]:absolute @min-[26rem]:-translate-x-1/2 @min-[26rem]:-translate-y-1/2 @min-[26rem]:whitespace-nowrap ${className}`}
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-v2-dev-accent/15 text-v2-dev-accent">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="break-keep text-xs leading-tight text-v2-fg-tertiary">{description}</p>
        <p className="mt-0.5 break-keep text-[0.9rem] font-semibold">{title}</p>
      </div>
    </div>
  );
}
