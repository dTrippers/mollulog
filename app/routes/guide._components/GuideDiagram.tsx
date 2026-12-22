import { CheckIcon, HeartIcon } from "@heroicons/react/16/solid";
import { ArrowRightIcon, FlagIcon, PlayIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { AronaMark } from "~/components/v2/features/ai/AronaMark";
import { NAVIGATION_ICONS } from "~/components/v2/layout/navigation/navigation-icons";
import { cn } from "~/lib/utils";
import { equipmentCategoryImageUrl, itemImageUrl, resourceImageUrl } from "~/models/assets";
import { getStudentPortraitPresentation } from "~/models/student-image-policy";
import type { GuideDiagramId } from "./guide-content";

// Each diagram is a static, shrunken view of the screen's main area: one or two labelled panels on the inset figure.
// The numbers are examples; nothing here reads account or schedule data.

// The unlisted student is the in-game placeholder, which the portrait policy shows as is in halo mode too.
function unlistedStudentImageUrl(): string {
  const portrait = getStudentPortraitPresentation("unlisted", false);
  if (portrait.kind !== "collection") throw new Error("The unlisted student must show its placeholder image");
  return portrait.src;
}

const STUDENT_IMAGE_URL = unlistedStudentImageUrl();
const IMAGES = {
  recruitTicket: itemImageUrl("6999"),
  credit: resourceImageUrl("currency", "1"),
  pyroxene: resourceImageUrl("currency", "2"),
  ap: resourceImageUrl("currency", "5"),
  report: itemImageUrl("13"),
  eligma: itemImageUrl("23"),
  gift: itemImageUrl("100000"),
  hat: equipmentCategoryImageUrl("hat"),
  gloves: equipmentCategoryImageUrl("gloves"),
  exclusiveWeapon: "/icons/exclusive_weapon.png",
  raidTierPlatinum: "/icons/raid-tier-platinum.png",
  raidTierGold: "/icons/raid-tier-gold.png",
} as const;

// ---- shared parts ----

function Figure({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-35 items-center justify-center gap-2 overflow-hidden rounded-md bg-v2-inset p-2.5 text-v2-fg-tertiary",
        className,
      )}
    >
      {children}
    </span>
  );
}

// Panels that sit side by side share one height; the label stays at the top and the body is centered in the rest, so
// the labels and the bodies of sibling panels line up.
function Panel({
  label,
  leading,
  className,
  bodyClassName,
  children,
}: {
  label: string;
  leading?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("flex min-w-0 flex-col gap-1.5 rounded-md bg-v2-surface px-2.5 pt-2 pb-2.5", className)}>
      <span className="flex h-3.5 items-center gap-1 text-[11px] leading-3.5 whitespace-nowrap text-v2-fg-tertiary">
        {leading}
        {label}
      </span>
      <span className={cn("flex flex-1 flex-col justify-center gap-1.5", bodyClassName)}>{children}</span>
    </span>
  );
}

// Panels joined by an arrow: equal heights, the arrow centered between them.
function PanelFlow({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 items-stretch gap-2">{children}</span>;
}

function FlowArrow({ className }: { className?: string }) {
  return <ArrowRightIcon strokeWidth={1.75} className={cn("size-3.5 shrink-0 self-center", className)} />;
}

function Value({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("text-xs leading-4 font-semibold whitespace-nowrap text-v2-fg tabular-nums", className)}>
      {children}
    </span>
  );
}

function Small({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("text-[11px] leading-4 whitespace-nowrap text-v2-fg-secondary tabular-nums", className)}>
      {children}
    </span>
  );
}

// A neutral bar standing in for text.
function Line({ className, strong = false }: { className?: string; strong?: boolean }) {
  return <span className={cn("block h-1.5 rounded-full", strong ? "bg-v2-switch-off" : "bg-v2-divider", className)} />;
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-4 items-center justify-self-start rounded bg-v2-inset px-1.5 text-[11px] whitespace-nowrap text-v2-fg-secondary">
      {children}
    </span>
  );
}

function StageTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center gap-1 justify-self-start rounded bg-v2-inset px-1.5 text-[11px] whitespace-nowrap text-v2-fg-secondary">
      <FlagIcon className="size-3 text-v2-fg-tertiary" />
      {children}
    </span>
  );
}

function Image({ src, className }: { src: string; className: string }) {
  return <img src={src} alt="" loading="lazy" decoding="async" className={cn("block shrink-0", className)} />;
}

function Portrait({ className }: { className: string }) {
  return <Image src={STUDENT_IMAGE_URL} className={cn("rounded-sm bg-v2-inset object-cover", className)} />;
}

function Resource({ src, className }: { src: string; className: string }) {
  return <Image src={src} className={cn("object-contain", className)} />;
}

// A game image with its quantity chip at the bottom-right corner.
function Quantity({ src, quantity, className }: { src: string; quantity: string; className: string }) {
  return (
    <span className="relative inline-block shrink-0">
      <Resource src={src} className={className} />
      <span className="absolute -right-0.75 -bottom-0.75 rounded-[3px] bg-v2-scrim px-0.75 py-0.5 text-[10px] leading-none font-semibold text-v2-on-media tabular-nums">
        {quantity}
      </span>
    </span>
  );
}

function SelectedMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "absolute -top-1 -right-1 flex size-3.25 items-center justify-center rounded-full bg-v2-selected-on-media text-v2-on-media",
        className,
      )}
    >
      <CheckIcon className="size-2.5" />
    </span>
  );
}

function Star() {
  return <span className="text-v2-star">★</span>;
}

function RelationshipHeart() {
  return <HeartIcon className="inline-block size-3 align-[-1px] text-v2-relationship" />;
}

function Party({ size }: { size: "sm" | "xs" }) {
  const portraitClassName = size === "sm" ? "h-4 w-3.5" : "h-3.5 w-3";
  return (
    <span className="flex items-center gap-0.5">
      {[0, 1, 2, 3].map((index) => (
        <Portrait key={`striker-${index}`} className={portraitClassName} />
      ))}
      <span className="w-1" />
      {[0, 1].map((index) => (
        <Portrait key={`special-${index}`} className={portraitClassName} />
      ))}
    </span>
  );
}

// ---- diagrams, one per menu ----

function FuturesDiagram() {
  const barClassName =
    "absolute flex h-4.5 items-center gap-1 overflow-hidden rounded bg-v2-divider px-1.5 text-[11px] whitespace-nowrap text-v2-fg";
  return (
    <Figure>
      <Panel label="다가오는 일정" className="w-full max-w-60">
        <span className="relative block h-18.5 w-full">
          <span className={barClassName} style={{ left: "0%", width: "56%", top: 16 }}>
            <Portrait className="h-3.75 w-3.25" />
            픽업 모집
          </span>
          <span className={barClassName} style={{ left: "14%", width: "62%", top: 36 }}>
            이벤트
          </span>
          <span className={barClassName} style={{ left: "56%", width: "44%", top: 56 }}>
            <Resource src={IMAGES.raidTierPlatinum} className="size-3.5" />
            총력전
          </span>
          {/* 오늘 falls after the bar labels that start before it, so the line never crosses a label. */}
          <span className="absolute inset-y-0 w-0.5 rounded-full bg-v2-accent" style={{ left: "40%" }}>
            <span className="absolute top-0 left-1.25 text-[11px] leading-3.5 font-semibold whitespace-nowrap text-v2-accent">
              오늘
            </span>
          </span>
        </span>
      </Panel>
    </Figure>
  );
}

function EventsDiagram() {
  const rows: { type: string; status: ReactNode }[] = [
    {
      type: "개최",
      status: (
        <span className="inline-flex items-center gap-0.75 text-[11px] leading-4 font-semibold whitespace-nowrap text-v2-live">
          <span className="size-1.25 rounded-full bg-v2-live" />
          진행중
        </span>
      ),
    },
    { type: "복각", status: <Small>예정</Small> },
    { type: "상설", status: null },
  ];
  return (
    <Figure>
      <Panel label="이벤트 일정" className="w-full max-w-60">
        <span className="grid grid-cols-[1.875rem_auto_minmax(0,1fr)_auto] items-center gap-x-1.5 gap-y-1.5">
          {rows.map(({ type, status }) => (
            <span key={type} className="contents">
              <span className="h-5 w-7.5 rounded-[3px] bg-v2-inset" />
              <Tag>{type}</Tag>
              <Line />
              <span className="justify-self-start">{status}</span>
            </span>
          ))}
        </span>
      </Panel>
    </Figure>
  );
}

function RaidsDiagram() {
  // The season page opens on its statistics: the platinum clear-time histogram, then the top formations.
  const bars = ["30%", "55%", "90%", "70%", "40%", "20%"];
  return (
    <Figure>
      <PanelFlow>
        <Panel label="시즌 통계">
          <span className="flex h-8.5 items-end gap-0.75">
            {bars.map((height, index) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of example bars
                key={index}
                className="w-2.5 rounded-t-[2px] bg-v2-switch-off"
                style={{ height }}
              />
            ))}
          </span>
          <Small>클리어 시간 분포</Small>
        </Panel>
        <Panel label="상위권 편성">
          <span className="flex h-5 items-center gap-1.5">
            <Resource src={IMAGES.raidTierPlatinum} className="size-4.5" />
            <Small>1위</Small>
          </span>
          <Party size="sm" />
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function RecruitRecommendationDiagram() {
  // The Sensei picks a goal; each upcoming pickup student gets a verdict for that goal.
  const goals = [
    { label: "최상위권", selected: false },
    { label: "플래티넘", selected: true },
    { label: "뉴비", selected: false },
  ];
  const rows = [
    { verdict: "우선", strong: true },
    { verdict: "우선", strong: true },
    { verdict: "여유 시", strong: false },
  ];
  return (
    <Figure>
      <PanelFlow>
        <Panel label="목표" bodyClassName="gap-1">
          {goals.map(({ label, selected }) => (
            <span
              key={label}
              className={cn(
                "flex h-4 items-center gap-0.5 text-[11px] whitespace-nowrap",
                selected ? "font-semibold text-v2-fg" : "text-v2-fg-tertiary",
              )}
            >
              {label}
              {selected ? <CheckIcon className="size-3 text-v2-accent" /> : null}
            </span>
          ))}
        </Panel>
        <FlowArrow />
        <Panel label="다가오는 픽업" leading={<AronaMark className="size-3 text-v2-accent" />}>
          <span className="grid grid-cols-[1.125rem_auto] items-center gap-x-1.5 gap-y-1">
            {rows.map(({ verdict, strong }, index) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of example rows
                key={index}
                className="contents"
              >
                <Portrait className="h-5 w-4.5" />
                <span
                  className={cn(
                    "justify-self-start rounded px-1.25 text-[11px] leading-4 font-semibold whitespace-nowrap",
                    strong ? "bg-v2-accent-subtle text-v2-accent" : "bg-v2-inset text-v2-fg-secondary",
                  )}
                >
                  {verdict}
                </span>
              </span>
            ))}
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function PyroxenePlannerDiagram() {
  return (
    <Figure>
      <Panel
        label="보유 청휘석"
        leading={<Resource src={IMAGES.pyroxene} className="size-3.5" />}
        className="w-full max-w-60"
      >
        {/* A 200 × 66 box, centered in the panel. The balance line ends at the recruitment point (140, 26); the
            portrait and 모집 시점 share one row above it, and 충분 sits below the point, clear of the line. */}
        <span className="relative mx-auto block h-16.5 w-50">
          <svg aria-hidden="true" viewBox="0 0 200 66" className="absolute inset-0 size-full" fill="none">
            <path
              d="M2 58 L37 52 L73 44 L108 36 L140 26"
              className="text-v2-fg-secondary"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d="M140 2 V64"
              className="text-v2-accent"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <circle cx="140" cy="26" r="3.5" className="text-v2-accent" fill="currentColor" />
          </svg>
          <Portrait className="absolute top-0 left-30 h-4.5 w-4" />
          <Small className="absolute top-0.5 left-36.5 leading-3.5">모집 시점</Small>
          <span className="absolute top-8 left-36.5 rounded bg-v2-success-subtle px-1.25 text-[11px] leading-4 font-semibold whitespace-nowrap text-v2-success">
            충분
          </span>
        </span>
      </Panel>
    </Figure>
  );
}

function IntegratedPlannerDiagram() {
  const EventShopIcon = NAVIGATION_ICONS["event-shop-calculator"].OutlineIcon;
  const rows: { day: string; icon: ReactNode; label: string }[] = [
    { day: "화", icon: <Resource src={IMAGES.recruitTicket} className="size-4.5" />, label: "모집" },
    { day: "목", icon: <Resource src={IMAGES.pyroxene} className="size-4.5" />, label: "청휘석 구매" },
    { day: "토", icon: <EventShopIcon className="size-4.5 text-v2-fg-tertiary" />, label: "이벤트 상점" },
  ];
  return (
    <Figure>
      <Panel label="날짜별 계획" className="w-full max-w-60">
        <span className="grid grid-cols-[1.125rem_1.125rem_auto_minmax(0,1fr)] items-center gap-x-1.5 gap-y-1.5">
          {rows.map(({ day, icon, label }) => (
            <span key={day} className="contents">
              <span className="flex size-4.5 items-center justify-center rounded bg-v2-inset text-[11px] text-v2-fg-secondary">
                {day}
              </span>
              {icon}
              <Small>{label}</Small>
              <Line className="ml-1" />
            </span>
          ))}
        </span>
      </Panel>
    </Figure>
  );
}

function StudentsDiagram() {
  // 평가 is the Senseis' reviews: a comment and tags such as 성능이 강해요.
  return (
    <Figure>
      <Panel label="학생부" className="w-full max-w-60" bodyClassName="flex-row items-center gap-2.5">
        <Portrait className="h-11.25 w-10" />
        <span className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1.5 gap-y-1.75">
          <Line strong className="col-span-2 w-[70%]" />
          <Tag>프로필</Tag>
          <Line />
          <Tag>평가</Tag>
          <span className="justify-self-start rounded-full border border-v2-divider px-1.5 text-[10px] leading-3.5 whitespace-nowrap text-v2-fg-secondary">
            성능이 강해요
          </span>
        </span>
      </Panel>
    </Figure>
  );
}

function StudentGrowthPlannerDiagram() {
  return (
    <Figure>
      <PanelFlow>
        <Panel label="성장 목표">
          <Portrait className="h-7.25 w-6.5" />
          <Value>
            <Star />3 → <Star />5
          </Value>
          <Value>Lv.70 → 80</Value>
        </Panel>
        <FlowArrow />
        <Panel label="필요 재화">
          <span className="grid grid-cols-[repeat(2,1.875rem)] gap-1.5">
            <Quantity src={IMAGES.report} quantity="120" className="size-7.5" />
            <Quantity src={IMAGES.credit} quantity="1.2M" className="size-7.5" />
            <Quantity src={IMAGES.eligma} quantity="40" className="size-7.5" />
            <Quantity src={IMAGES.hat} quantity="8" className="size-7.5" />
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function ResourcePlannerDiagram() {
  const statusClassName = "justify-self-start rounded px-1.25 text-[11px] leading-4 font-semibold whitespace-nowrap";
  return (
    <Figure>
      <Panel label="재화별 수량" className="w-full max-w-60">
        <span className="grid grid-cols-[1.375rem_2.125rem_2.125rem_auto] items-center gap-x-2 gap-y-1.25 tabular-nums">
          <span />
          <span className="text-right text-[11px] leading-3.5 text-v2-fg-tertiary">보유</span>
          <span className="text-right text-[11px] leading-3.5 text-v2-fg-tertiary">필요</span>
          <span />
          <Resource src={IMAGES.eligma} className="size-5.5" />
          <span className="text-right text-xs text-v2-fg">340</span>
          <span className="text-right text-xs text-v2-fg">500</span>
          <span className={cn(statusClassName, "bg-v2-danger-subtle text-v2-danger")}>160개 부족</span>
          <Resource src={IMAGES.hat} className="size-5.5" />
          <span className="text-right text-xs text-v2-fg">52</span>
          <span className="text-right text-xs text-v2-fg">30</span>
          <span className={cn(statusClassName, "bg-v2-success-subtle text-v2-success")}>충분</span>
        </span>
      </Panel>
    </Figure>
  );
}

function RelationshipCalculatorDiagram() {
  return (
    <Figure>
      <PanelFlow>
        <Panel label="인연 랭크">
          <Value>
            <RelationshipHeart /> 12 → <RelationshipHeart /> 20
          </Value>
        </Panel>
        <FlowArrow />
        <Panel label="필요 선물">
          <Quantity src={IMAGES.gift} quantity="18" className="size-7.5" />
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function EventShopCalculatorDiagram() {
  const tiles: { src: string; selected: boolean }[] = [
    { src: IMAGES.eligma, selected: true },
    { src: IMAGES.report, selected: false },
    { src: IMAGES.hat, selected: true },
    { src: IMAGES.credit, selected: false },
  ];
  // The calculator splits the sweeps between the event's stages; the screen numbers stages by their index.
  const stages = [
    { stage: "9", runs: "14회" },
    { stage: "12", runs: "10회" },
  ];
  return (
    <Figure>
      <PanelFlow>
        <Panel label="구매 목표">
          <span className="grid grid-cols-[repeat(2,1.75rem)] gap-1">
            {tiles.map(({ src, selected }) => (
              <span key={src} className="relative flex size-7 items-center justify-center rounded bg-v2-inset">
                <Resource src={src} className="size-6" />
                {selected ? <SelectedMark /> : null}
              </span>
            ))}
          </span>
        </Panel>
        <FlowArrow />
        <Panel label="필요 소탕">
          <span className="grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-1.5">
            {stages.map(({ stage, runs }) => (
              <span key={stage} className="contents">
                <StageTag>{stage}</StageTag>
                <Value>{runs}</Value>
              </span>
            ))}
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function ApPlannerDiagram() {
  // The shop targets come from the event shop calculator; the chart is the AP gathered day by day against them.
  const heights = ["22%", "46%", "70%", "94%"];
  const tiles = [IMAGES.eligma, IMAGES.hat];
  return (
    <Figure>
      <PanelFlow>
        <Panel label="상점 목표" bodyClassName="items-center gap-1">
          {tiles.map((src) => (
            <span key={src} className="relative flex size-7 items-center justify-center rounded bg-v2-inset">
              <Resource src={src} className="size-6" />
              <SelectedMark />
            </span>
          ))}
        </Panel>
        <FlowArrow />
        <Panel label="날마다 모이는 AP" leading={<Resource src={IMAGES.ap} className="size-3.5" />}>
          <span className="relative flex h-12 items-end gap-1.5 pr-11.5">
            {heights.map((height, index) => (
              <span
                key={height}
                className={cn(
                  "w-4.5 rounded-t-[3px]",
                  index === heights.length - 1 ? "bg-v2-switch-off" : "bg-v2-divider",
                )}
                style={{ height }}
              />
            ))}
            <span className="absolute right-10.5 bottom-10 left-0 border-t-2 border-dashed border-v2-accent">
              <span className="absolute top-1/2 left-full ml-1 -translate-y-1/2 text-[11px] leading-3.5 font-semibold whitespace-nowrap text-v2-accent">
                필요 AP
              </span>
            </span>
          </span>
          <span className="flex gap-1.5 pr-11.5">
            {["1일", "2일", "3일", "4일"].map((day) => (
              <span key={day} className="w-4.5 text-center text-[11px] leading-3.5 text-v2-fg-tertiary tabular-nums">
                {day}
              </span>
            ))}
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function FarmingCalculatorDiagram() {
  // Stages in sweep priority, each with the equipment blueprints it drops; the screen shows no sweep counts.
  const rows = [
    { rank: "1", stage: "노말 12-3", drops: [IMAGES.hat, IMAGES.gloves] },
    { rank: "2", stage: "하드 9-2", drops: [IMAGES.gloves] },
  ];
  return (
    <Figure>
      <Panel label="추천 파밍 임무" className="w-full max-w-60">
        <span className="grid grid-cols-[0.625rem_auto_auto] items-center justify-start gap-x-1.5 gap-y-1.75">
          {rows.map(({ rank, stage, drops }) => (
            <span key={rank} className="contents">
              <Value>{rank}</Value>
              <StageTag>{stage}</StageTag>
              <span className="flex items-center gap-1">
                {drops.map((src) => (
                  <Resource key={src} src={src} className="size-5.5" />
                ))}
              </span>
            </span>
          ))}
        </span>
      </Panel>
    </Figure>
  );
}

function CouponsDiagram() {
  const rows = [
    [
      { src: IMAGES.pyroxene, quantity: "300" },
      { src: IMAGES.report, quantity: "10" },
    ],
    [
      { src: IMAGES.credit, quantity: "50K" },
      { src: IMAGES.eligma, quantity: "5" },
    ],
  ];
  return (
    <Figure>
      <Panel label="사용 가능한 쿠폰" className="w-full max-w-60">
        <span className="grid grid-cols-[auto_minmax(0,1fr)_1.625rem_1.625rem] items-center gap-x-1.5 gap-y-2">
          {rows.map((rewards) => (
            <span key={rewards[0].quantity} className="contents">
              <Tag>코드</Tag>
              <Line />
              {rewards.map(({ src, quantity }) => (
                <Quantity key={quantity} src={src} quantity={quantity} className="size-6.5" />
              ))}
            </span>
          ))}
        </span>
      </Panel>
    </Figure>
  );
}

function ScannerSource({ kind }: { kind: "screenshot" | "video" }) {
  return (
    <span className="flex w-13.5 shrink-0 flex-col items-center gap-0.75">
      {kind === "screenshot" ? (
        <span className="grid h-7.5 w-10 grid-cols-4 gap-0.5 rounded bg-v2-surface p-0.75">
          {[false, true, false, false, false, false, true, false].map((marked, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed grid of cells
              key={index}
              className={cn("block rounded-[2px]", marked ? "bg-v2-highlight shadow-v2-marker" : "bg-v2-action-pair")}
            />
          ))}
        </span>
      ) : (
        <span className="flex h-7.5 w-10 items-center justify-center rounded bg-v2-surface">
          <PlayIcon className="size-3" />
        </span>
      )}
      <Small className="leading-3.5">{kind === "screenshot" ? "스크린샷" : "녹화 영상"}</Small>
    </span>
  );
}

function ScreenScannerDiagram() {
  const panelClassName = "w-34 pt-1.5 pb-2";
  return (
    <Figure>
      <span className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2">
          <ScannerSource kind="screenshot" />
          <FlowArrow />
          <Panel label="보유 수량" className={panelClassName} bodyClassName="flex-row items-center justify-start">
            <Resource src={IMAGES.eligma} className="size-4.5" />
            <Value>340</Value>
            <Resource src={IMAGES.hat} className="size-4.5" />
            <Value>52</Value>
          </Panel>
        </span>
        <span className="flex items-center gap-2">
          <ScannerSource kind="video" />
          <FlowArrow />
          <Panel label="성장 상태" className={panelClassName} bodyClassName="flex-row items-center justify-start">
            <Portrait className="h-4.5 w-4" />
            <Value>
              <Star />5 · Lv.80
            </Value>
          </Panel>
        </span>
      </span>
    </Figure>
  );
}

function PickupHistoryDiagram() {
  // A record is one pickup with its totals: the number of pulls, the ★3 count and the ★3 students.
  return (
    <Figure>
      <PanelFlow>
        <Panel label="모집 이벤트" bodyClassName="items-center">
          <Portrait className="h-8.5 w-7.5" />
          <Line className="w-10" />
        </Panel>
        <FlowArrow />
        <Panel label="모집 결과">
          <span className="grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-1.5">
            <Small>총 모집 횟수</Small>
            <Value>120회</Value>
            <Small>★3 학생</Small>
            <span className="flex items-center gap-0.5">
              <Portrait className="h-5 w-4.5" />
              <Portrait className="h-5 w-4.5" />
            </span>
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function RaidRecordsDiagram() {
  // Each row is one season: its raid, the reward tier the final rank falls in, and the rank.
  const rows = [
    { raid: "총력전", src: IMAGES.raidTierPlatinum, rank: "2,345위" },
    { raid: "대결전", src: IMAGES.raidTierGold, rank: "18,910위" },
  ];
  return (
    <Figure>
      <Panel label="시즌별 기록" className="w-full max-w-60">
        <span className="grid grid-cols-[auto_minmax(0,1fr)_1.125rem_auto] items-center gap-x-1.5 gap-y-1.75">
          {rows.map(({ raid, src, rank }) => (
            <span key={raid} className="contents">
              <Tag>{raid}</Tag>
              <Line />
              <Resource src={src} className="size-4.5" />
              <Value className="text-right">{rank}</Value>
            </span>
          ))}
        </span>
      </Panel>
    </Figure>
  );
}

function CommunityTimelinesDiagram() {
  // The list narrows by the boss and its terrain and armor type, then groups the tactic videos under each formation.
  return (
    <Figure>
      <PanelFlow>
        <Panel label="보스" bodyClassName="gap-1.25">
          <Line strong className="w-14" />
          <span className="flex items-center gap-1">
            <Tag>실내</Tag>
            <Tag>중장갑</Tag>
          </span>
        </Panel>
        <FlowArrow />
        <Panel label="편성별 택틱 영상">
          <Party size="xs" />
          <span className="flex items-center gap-1">
            {[0, 1].map((index) => (
              <span key={index} className="flex h-6 w-10 items-center justify-center rounded bg-v2-inset">
                <PlayIcon className="size-3" />
              </span>
            ))}
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

function RaidScoreCalculatorDiagram() {
  return (
    <Figure>
      <PanelFlow>
        <Panel label="소요 시간">
          <span className="flex">
            <Tag>인세인</Tag>
          </span>
          <Value>2:31.400</Value>
        </Panel>
        <span className="flex flex-col items-center justify-center gap-0.5 self-center">
          <FlowArrow />
          <FlowArrow className="rotate-180" />
        </span>
        <Panel label="점수">
          <span className="text-[0.9375rem] leading-5 font-bold whitespace-nowrap text-v2-fg tabular-nums">
            27,651,520
          </span>
        </Panel>
      </PanelFlow>
    </Figure>
  );
}

const DIAGRAMS: Record<GuideDiagramId, () => ReactNode> = {
  futures: FuturesDiagram,
  events: EventsDiagram,
  raids: RaidsDiagram,
  "recruit-recommendation": RecruitRecommendationDiagram,
  "pyroxene-planner": PyroxenePlannerDiagram,
  "integrated-planner": IntegratedPlannerDiagram,
  students: StudentsDiagram,
  "student-growth-planner": StudentGrowthPlannerDiagram,
  "resource-planner": ResourcePlannerDiagram,
  "relationship-calculator": RelationshipCalculatorDiagram,
  "event-shop-calculator": EventShopCalculatorDiagram,
  "ap-planner": ApPlannerDiagram,
  "farming-calculator": FarmingCalculatorDiagram,
  coupons: CouponsDiagram,
  "screen-scanner": ScreenScannerDiagram,
  "pickup-history": PickupHistoryDiagram,
  "raid-records": RaidRecordsDiagram,
  "community-timelines": CommunityTimelinesDiagram,
  "raid-score-calculator": RaidScoreCalculatorDiagram,
};

export function GuideDiagram({ id, className }: { id: GuideDiagramId; className?: string }) {
  const Diagram = DIAGRAMS[id];
  return (
    <span className={cn("block", className)} data-guide-diagram={id}>
      <Diagram />
    </span>
  );
}
