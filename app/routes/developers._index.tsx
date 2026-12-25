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
import { pageDocumentTitle } from "~/components/v2/layout/untranslated-page-title";
import { Button, v2ButtonClassName } from "~/components/v2/primitives/Button";
import { useSignIn } from "~/contexts/SignInProvider";
import { useAddressLanguage } from "~/contexts/SiteLanguageContext";
import { canonicalUrl, socialMeta } from "~/lib/seo";

export const meta: MetaFunction = ({ location, matches }) => {
  const title = "몰루로그 개발자 센터";
  return [
    { title: pageDocumentTitle(title, { location, matches }) },
    ...socialMeta({ title, pathname: location.pathname }),
  ];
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

const useCases = [
  {
    title: "데이터 활용",
    description: "필요한 데이터를 가져와 원하는 형태로 정리할 수 있어요.",
    Icon: TableCellsIcon,
  },
  {
    title: "작업 자동화",
    description: "외부 도구와 연동해 반복적인 조회와 업데이트를 자동화할 수 있어요.",
    Icon: PencilSquareIcon,
  },
  {
    title: "함께 쓰는 도구",
    description: "내가 만든 도구에 API 연동 기능을 추가하면 다른 사람도 이용할 수 있어요.",
    Icon: RectangleGroupIcon,
  },
];

export default function DevelopersIndex() {
  const loaderData = useLoaderData<typeof loader>();
  const { showSignIn } = useSignIn();
  const addressLanguage = useAddressLanguage();

  return (
    <PageMain>
      <div className="@container flex flex-col gap-[clamp(2.5rem,6cqi,4rem)] pt-2 pb-8">
        <section aria-labelledby="api-introduction" className="flex flex-col items-start gap-4.5">
          <h2
            id="api-introduction"
            className="break-keep text-[clamp(2rem,5.2cqi,3.25rem)] leading-[1.08] font-bold tracking-[-0.035em]"
          >
            몰루로그 데이터를
            <span className="block text-v2-fg-tertiary">다른 도구와 연결해요.</span>
          </h2>
          <p className="max-w-[34em] break-keep text-[0.9375rem] leading-relaxed text-v2-fg-secondary @3xl:text-base">
            개인용 도구부터 여러 사람이 함께 쓰는 서비스까지, API로 몰루로그의 데이터를 조회하고 수정할 수 있어요.
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            {loaderData.isSignedIn ? (
              <Link to="/developers/keys" className={introCtaClassName()} {...getV2LinkTransitionProps("crossfade")}>
                API 키 만들기
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
            ) : (
              <Button variant="primary" className={introCtaClassName()} onClick={showSignIn}>
                로그인하고 키 발급하기
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Button>
            )}
            <Link
              to="/developers/docs"
              className={v2ButtonClassName({ variant: "secondary", className: introCtaSizeClassName })}
              {...getV2LinkTransitionProps("crossfade")}
            >
              API 문서 보기
              <ArrowUpRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="api-use-cases">
          <h2 id="api-use-cases" className="text-lg font-bold tracking-[-0.01em]">
            이렇게 활용할 수 있어요
          </h2>
          <div className="mt-3.5 grid gap-3 @min-[640px]:grid-cols-3">
            <ApiConnections />
            <ul className="grid gap-3 @min-[640px]:flex @min-[640px]:flex-col">
              {useCases.map(({ title, description, Icon }) => (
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
            이용 안내
          </h2>
          <ul className="list-disc space-y-2.5 break-keep pl-5 text-[0.9rem] leading-relaxed text-v2-fg-secondary marker:text-v2-fg-tertiary">
            <li>몰루로그 API는 블루 아카이브의 공식 API가 아니며 게임 개발/운영사와는 무관합니다.</li>
            <li>
              몰루로그에 기록한 개인 데이터를 조회, 관리하기 위해서만 사용되며 인게임 데이터 제공을 목적으로 하지
              않습니다.
            </li>
            <li>과도한 요청 등 서비스 운영에 지장을 줄 수 있는 요청은 제한될 수 있습니다.</li>
            <li>다른 유틸리티나 서비스에서도 자유롭게 사용할 수 있습니다. 마음껏 사용해주세요.</li>
            <li>
              기능 추가 등의 의견은{" "}
              <a
                href={canonicalUrl("/contact", addressLanguage)}
                className="rounded-sm text-v2-link underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-v2-focus v2-interaction-transition"
              >
                제안/문의
              </a>{" "}
              페이지를 통해 알려주세요.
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
const connectionTools = [
  {
    title: "스프레드시트",
    description: "데이터 정리",
    Icon: TableCellsIcon,
    x: 24,
    y: 22,
    positionClassName: "@min-[26rem]:left-[24%] @min-[26rem]:top-[22%]",
  },
  {
    title: "개인 대시보드",
    description: "원하는 형태로 보기",
    Icon: ChartBarIcon,
    x: 76,
    y: 36,
    positionClassName: "@min-[26rem]:left-[76%] @min-[26rem]:top-[36%]",
  },
  {
    title: "함께 쓰는 도구",
    description: "각자의 API 키로 연결",
    Icon: RectangleGroupIcon,
    x: 40,
    y: 83,
    positionClassName: "@min-[26rem]:left-[40%] @min-[26rem]:top-[83%]",
  },
];

const orbitRingClassNames = ["size-[200px]", "size-[360px]", "size-[540px]"];

// The figure is its own container: when it is narrower than 26rem (which grows with the reader's font size, so
// larger text switches earlier), it becomes the center node above a stacked list of the tools.
function ApiConnections() {
  return (
    <figure
      aria-label="몰루로그 API로 연결할 수 있는 도구 예시"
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
