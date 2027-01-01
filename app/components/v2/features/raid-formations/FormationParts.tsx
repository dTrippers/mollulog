import { BookOpenIcon, ChevronDownIcon, ChevronUpIcon, PlayCircleIcon } from "@heroicons/react/16/solid";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import type { RaidFormationCard, RaidFormationCardGuide, RaidFormationCardVideo } from "~/domain/raid-formation";
import { formatInstant } from "~/lib/date-time";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { cn } from "~/lib/utils";
import { defenseTypeLocale, terrainLocale } from "~/locales/ko";
import { bossImageUrl } from "~/models/assets";
import { raidVideoScoreLabel, raidVideoScoreRangeLabel } from "~/models/raid-videos";
import { DefenseTypeLabel } from "../raid-records/RaidRecordBits";
import { CreateTimelineLink } from "../timeline-extraction/CreateTimelineLink";
import { StudentThumb } from "../students/StudentThumb";
import { StudentThumbList } from "../students/StudentThumbList";
import { splitVisibleStudentName } from "../students/split-student-name";
import { WalkthroughAutoBadge } from "../walkthroughs/WalkthroughConditions";
import { WalkthroughLikeButton } from "../walkthroughs/WalkthroughEngagement";
import type { SiteLanguage } from "~/lib/site-language";

const RAID_TYPE_LABEL: Record<string, string> = {
  total_assault: "총력전",
  elimination: "대결전",
  unlimit: "제약해제결전",
};

const visibilityLabel = { unlisted: "목록 미노출", private: "나만 보기" } as const;

// The site calls a student's tiers 학생 성장도; the label follows it (owner's wording).
const TIER_BADGE_LABEL: Record<SiteLanguage, string> = {
  ko: "내 학생 성장도로 가능",
  en: "Clearable for you",
  ja: "自分の生徒でクリア可能",
};

// Marks a guide or video the Sensei can clear with their students' tiers and one helper. It is as tall as a line of
// text-xs, so it sits after a guide's title without raising the line, and a video carries it as a strip along its
// thumbnail's bottom, in smaller type to fit the thumbnail's width: a row with it keeps the height of a row without it.
export function FormationTierBadge({ className }: { className?: string }) {
  const language = useSiteLanguage();
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md bg-v2-accent-subtle px-1.5 text-xs leading-4 font-semibold whitespace-nowrap text-v2-accent",
        className,
      )}
    >
      {TIER_BADGE_LABEL[language]}
    </span>
  );
}

const KNOWN_DEFENSE_TYPES = new Set(Object.keys(defenseTypeLocale));

function formatDate(instant: string, timeZone: string) {
  return formatInstant(instant, { timeZone, format: "YYYY/MM/DD" });
}

// The boss's armor as the guide pages label it, or a neutral label when the videos did not say which armor it had.
export function FormationDefenseLabel({ defenseType }: { defenseType: string }) {
  return KNOWN_DEFENSE_TYPES.has(defenseType) ? (
    <DefenseTypeLabel
      defenseType={defenseType as keyof typeof defenseTypeLocale}
      className="text-sm font-medium text-v2-fg-secondary"
    />
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap text-v2-fg-tertiary">
      <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-v2-fg-disabled" />
      방어 타입 확인 불가
    </span>
  );
}

// The terrain the formation was used on, placed before the armor as the season pages place it ("실내 · 경장갑"), or a
// neutral label, like the armor's, when no source told the videos' terrain.
export function FormationTerrainLabel({ terrain }: { terrain: string | null }) {
  const label =
    terrain && Object.hasOwn(terrainLocale, terrain) ? terrainLocale[terrain as keyof typeof terrainLocale] : null;
  return label ? (
    <span className="text-sm font-medium whitespace-nowrap text-v2-fg-secondary">{label}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap text-v2-fg-tertiary">
      <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-v2-fg-disabled" />
      지형 확인 불가
    </span>
  );
}

// The boss's name, terrain, and armor, and the range of scores the formation's videos reached under the filters when
// any has a score, named over its value. The boss's image is the band's backdrop, as on the guide cards: it fills the
// band's right side up to the card's top and right edges, quieted and faded out toward the left and the bottom, so the
// text may run over it and stays legible in both themes while the boss stays recognizable at the top right.
export function FormationBossBand({
  boss,
  bossName,
  terrain,
  defenseType,
  scoreRange,
}: Pick<RaidFormationCard, "boss" | "bossName" | "terrain" | "defenseType" | "scoreRange">) {
  const src = bossImageUrl(boss);
  // A new boss can have no image yet; the band then goes without it rather than a broken image frame.
  const image = useImageFailure(src);
  return (
    <div className="relative isolate min-h-24 py-1">
      {image.failed ? null : (
        <img
          ref={image.ref}
          src={src}
          alt=""
          aria-hidden="true"
          loading="lazy"
          onError={image.onError}
          className="pointer-events-none absolute top-[calc(-1*var(--spacing-v2-block-p))] right-[calc(-1*var(--spacing-v2-block-p))] bottom-0 -z-10 w-[calc(75%+var(--spacing-v2-block-p))] rounded-tr-lg object-cover object-[50%_30%] opacity-70 formation-boss-mask"
        />
      )}
      <h2 className="flex min-w-0 flex-col items-start gap-1">
        <span className="max-w-full truncate text-base font-bold text-v2-fg">{bossName ?? "보스 정보 확인 불가"}</span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <FormationTerrainLabel terrain={terrain} />
          <FormationDefenseLabel defenseType={defenseType} />
        </span>
      </h2>
      {scoreRange ? (
        <dl className="mt-3 flex flex-col whitespace-nowrap tabular-nums">
          <FactName>점수</FactName>
          <dd className="text-sm leading-5 font-semibold text-v2-fg">{raidVideoScoreRangeLabel(scoreRange)}</dd>
        </dl>
      ) : null}
    </div>
  );
}

// A fact's name, small and quiet beside or over its value, so a card's numbers read as named facts rather than one run
// of text.
function FactName({ children }: { children: ReactNode }) {
  return <dt className="text-[0.6875rem] leading-4 text-v2-fg-tertiary">{children}</dt>;
}

// A section's header: an icon, the section's name in bold and its count in regular weight, so each section of the card
// starts at a clear mark. Facts about the rows follow on the right, quieter.
function FormationSectionHeader({
  Icon,
  label,
  count,
  children,
}: {
  Icon: typeof PlayCircleIcon;
  label: string;
  count: number | null;
  children?: ReactNode;
}) {
  return (
    <h3 className="flex min-h-5 min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm tabular-nums">
      <span className="inline-flex items-center gap-1.5">
        <Icon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        <span className="font-semibold text-v2-fg">{label}</span>
        {count !== null ? <span className="text-v2-fg-secondary">{count.toLocaleString("ko-KR")}</span> : null}
      </span>
      {children}
    </h3>
  );
}

// A fact on the right of a header, its name quiet: "최근 2026/12/01".
function HeaderFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="ml-auto flex items-baseline gap-1.5 text-xs">
      <span className="text-v2-fg-tertiary">{label}</span>
      <span className="text-v2-fg-secondary">{children}</span>
    </span>
  );
}

// The guides' header with how many guides the formation has; what opens the list follows on the right.
export function FormationGuidesHeader({ count, children }: { count: number; children?: ReactNode }) {
  return (
    <FormationSectionHeader Icon={BookOpenIcon} label="공략" count={count}>
      {children}
    </FormationSectionHeader>
  );
}

// The videos' header: how many videos the formation has, and under the recent sort the newest video's date. Both come
// from the videos alone, as the guides' dates stay on the guides. The best score is the top of the score range in the
// card's header, so the score sort adds nothing here.
export function FormationVideosHeader({
  videoCount,
  newestAt,
  sort,
}: {
  videoCount: number;
  /** The first video's date under the recent sort, which is the newest. */
  newestAt: string | null;
  sort: "recent" | "score";
}) {
  const timeZone = useDisplayTimeZone();
  return (
    <FormationSectionHeader Icon={PlayCircleIcon} label="영상" count={videoCount}>
      {sort === "recent" && newestAt ? <HeaderFact label="최근">{formatDate(newestAt, timeZone)}</HeaderFact> : null}
    </FormationSectionHeader>
  );
}

// A party of six or fewer takes six columns, so every party of every card lines up; a larger party takes two rows, its
// students as wide as six to a row so they match the other parties'.
const PARTY_SLOTS = 6;
function partyColumns(size: number) {
  return size <= PARTY_SLOTS ? PARTY_SLOTS : Math.ceil(size / 2);
}

// Every party of the formation, each a row of portraits, with the names over them when the Sensei shows names. More
// than one party puts a light number on the left of each row. A single party keeps the number's space empty, so every
// card's portraits share their size and left edge.
export function FormationParties({
  parties,
  studentName,
  isUnrecruited,
  showNames,
}: {
  parties: string[][];
  studentName: (uid: string) => string;
  isUnrecruited: (uid: string) => boolean;
  showNames: boolean;
}) {
  const numbered = parties.length > 1;
  return (
    <ol className="flex flex-col gap-2">
      {parties.map((party, index) => (
        <li key={party.join(",")} className="flex min-w-0 items-center gap-1.5">
          {/* A lone party has no number, so its portraits start on the card's edge like the boss and the headers. */}
          {numbered ? (
            <span className="w-2.5 shrink-0 text-center text-xs font-medium text-v2-fg-tertiary tabular-nums">
              <span className="sr-only">파티 </span>
              {index + 1}
            </span>
          ) : null}
          <StudentThumbList
            columns={partyColumns(party.length)}
            slots={Math.max(PARTY_SLOTS, partyColumns(party.length))}
            className="min-w-0 flex-1"
          >
            {party.map((uid) => {
              const { name, variant } = splitVisibleStudentName(studentName(uid));
              const unrecruited = isUnrecruited(uid);
              return (
                // An unrecruited student's portrait turns gray and carries a 「미모집」 label on its top-right corner, as
                // `StudentThumb`'s overlay recruitment label; the name and variant over it keep their color. With names
                // hidden the portrait stands alone, and the name stays for screen readers.
                <li key={uid} className={cn("relative min-w-0", unrecruited && "[&_img]:grayscale")}>
                  {showNames ? (
                    <StudentThumb studentUid={uid} name={name} variant={variant} captionPlacement="overlay" fluid />
                  ) : (
                    <>
                      <StudentThumb studentUid={uid} name={name} variant={variant} showCaption={false} fluid />
                      <span className="sr-only">{variant ? `${name}(${variant})` : name}</span>
                    </>
                  )}
                  {unrecruited ? (
                    <span className="pointer-events-none absolute top-0.5 right-0.5 flex items-center rounded-sm bg-v2-scrim px-1 text-[0.5625rem] leading-4 font-medium text-v2-on-media">
                      미모집
                    </span>
                  ) : null}
                </li>
              );
            })}
          </StudentThumbList>
        </li>
      ))}
    </ol>
  );
}

// A row's secondary facts on one line, set apart by quiet dots so each reads as its own fact rather than one run of
// text. Missing facts leave no dot behind.
type MetaPart = { key: string; node: ReactNode } | null;
function MetaLine({ className, parts }: { className?: string; parts: MetaPart[] }) {
  const present = parts.filter((part): part is NonNullable<MetaPart> => part !== null);
  return (
    <span className={cn("flex min-w-0 items-baseline gap-x-1.5 text-xs", className)}>
      {present.map((part, index) => (
        <Fragment key={part.key}>
          {index > 0 ? (
            <span aria-hidden="true" className="shrink-0 text-v2-fg-tertiary">
              ·
            </span>
          ) : null}
          {part.node}
        </Fragment>
      ))}
    </span>
  );
}

// A guide in a formation as a flat row, like the videos' rows: its title opens it; author, date, visibility, and likes
// follow.
export function FormationGuideItem({ guide, signedIn }: { guide: RaidFormationCardGuide; signedIn: boolean }) {
  const timeZone = useDisplayTimeZone();
  return (
    <div className="relative -m-1 flex min-w-0 items-center gap-3 rounded-md p-1">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          {guide.isAuto ? <WalkthroughAutoBadge /> : null}
          <Link
            to={`/timelines/${guide.uid}`}
            className="truncate text-sm font-semibold text-v2-fg outline-none after:absolute after:inset-0 after:rounded-md after:content-[''] hover:after:bg-v2-hover focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-v2-focus after:v2-interaction-transition"
          >
            {guide.title}
          </Link>
          {guide.clearableWithTiers ? <FormationTierBadge /> : null}
        </p>
        <MetaLine
          className="mt-0.5 tabular-nums"
          parts={[
            guide.author
              ? {
                  key: "author",
                  node: <span className="min-w-0 truncate font-medium text-v2-fg-secondary">@{guide.author}</span>,
                }
              : null,
            {
              key: "date",
              node: (
                <time dateTime={guide.updatedAt} className="shrink-0 text-v2-fg-tertiary">
                  {formatDate(guide.updatedAt, timeZone)}
                </time>
              ),
            },
            guide.visibility !== "public"
              ? {
                  key: "visibility",
                  node: <span className="shrink-0 text-v2-fg-tertiary">{visibilityLabel[guide.visibility]}</span>,
                }
              : null,
          ]}
        />
      </div>
      {guide.visibility === "public" ? (
        <WalkthroughLikeButton
          timelineUid={guide.uid}
          liked={guide.liked}
          likeCount={guide.likeCount}
          signedIn={signedIn}
          canLike={guide.canLike}
          variant="text"
          className="relative z-10 shrink-0"
        />
      ) : null}
    </div>
  );
}

function openVideo() {
  trackGoogleAnalyticsEventIfAllowed("raid_video_opened", { raid_type: "formation" });
}

// The video's facts that are numbers or dates, each named before its value. The raid type is not among them: it names
// the kind of video and sits with the channel.
// Each fact keeps its own column in a narrow card, whichever others the video has.
function videoFacts(video: RaidFormationCardVideo, timeZone: string) {
  return [
    { label: "점수", column: "col-start-1", value: raidVideoScoreLabel(video) },
    {
      label: "순위",
      column: "col-start-2",
      value: video.rank !== null && video.rank > 0 ? `${video.rank.toLocaleString("ko-KR")}위` : null,
    },
    {
      label: "게시일",
      column: "col-start-3",
      value: video.publishedAt ? formatDate(video.publishedAt, timeZone) : null,
    },
  ].filter((fact): fact is { label: string; column: string; value: string } => fact.value !== null);
}

// A video as one block: the thumbnail beside its title and the raid type with the channel, which together run about as
// tall as the thumbnail, then the named facts under both, so the block has no hole whatever facts it has. A wide card
// sets each name before its value on one line. A card too narrow for all three on one line sets every video's facts in
// the same three columns, each name over its value: 점수, 순위, and 게시일 each keep their column in every row, and a
// fact a video lacks leaves its column empty, so the eye runs down a column across the rows (owner: alignment across
// rows over closing empty cells).
export function FormationVideoRow({
  video,
  createTimelinePath,
}: {
  video: RaidFormationCardVideo;
  // Adds "타임라인 만들기" under the row, which goes here. The row itself still opens YouTube.
  createTimelinePath?: string;
}) {
  const timeZone = useDisplayTimeZone();
  const raidType = RAID_TYPE_LABEL[video.raidType] ?? null;
  const facts = videoFacts(video, timeZone);
  const row = (
    <a
      href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={openVideo}
      className="@container/video -m-1 flex min-w-0 flex-col gap-2 rounded-md p-1 outline-none hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <span className="flex min-w-0 items-start gap-3">
        <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-v2-inset">
          <img src={video.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
          {video.clearableWithTiers ? (
            <FormationTierBadge className="absolute inset-x-0 bottom-0 justify-center rounded-none px-0.5 text-[10px] tracking-tight" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-5 text-v2-fg">{video.title}</span>
          {raidType || video.channelTitle ? (
            <MetaLine
              className="mt-0.5"
              parts={[
                raidType
                  ? { key: "raid", node: <span className="shrink-0 font-medium text-v2-fg-secondary">{raidType}</span> }
                  : null,
                video.channelTitle
                  ? {
                      key: "channel",
                      node: <span className="min-w-0 truncate text-v2-fg-tertiary">{video.channelTitle}</span>,
                    }
                  : null,
              ]}
            />
          ) : null}
        </span>
      </span>
      {facts.length > 0 ? (
        <dl className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)] gap-x-3 tabular-nums @min-[20.5rem]/video:flex @min-[20.5rem]/video:flex-wrap @min-[20.5rem]/video:gap-x-4 @min-[20.5rem]/video:gap-y-1">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className={cn(
                "row-start-1 flex min-w-0 flex-col @min-[20.5rem]/video:flex-row @min-[20.5rem]/video:items-baseline @min-[20.5rem]/video:gap-1.5",
                fact.column,
              )}
            >
              <FactName>{fact.label}</FactName>
              <dd className="text-xs leading-4 font-semibold whitespace-nowrap text-v2-fg">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </a>
  );
  if (!createTimelinePath) return row;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <div className="flex w-full min-w-0 flex-col">{row}</div>
      <CreateTimelineLink to={createTimelinePath} />
    </div>
  );
}

const moreButtonClassName =
  "inline-flex min-h-v2-control-min cursor-pointer items-center justify-center self-start rounded-md bg-v2-inset px-3 text-xs font-medium text-v2-fg-secondary tabular-nums hover:bg-v2-hover hover:text-v2-fg disabled:cursor-default disabled:opacity-60 v2-interaction-transition";

export function MoreVideosButton({
  count,
  pending,
  onClick,
}: {
  /** How many videos remain, or null when the card's count is older than the videos and cannot tell. */
  count: number | null;
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-busy={pending}
      className={cn(moreButtonClassName, "self-center")}
    >
      {count === null ? "영상 더 보기" : `영상 ${count.toLocaleString("ko-KR")}개 더 보기`}
    </button>
  );
}

// A button that opens or closes a part of the card in place, with a chevron that points the way it moves the part.
export function ShowAllButton({
  expanded,
  controls,
  onClick,
  className,
  children,
}: {
  expanded: boolean;
  /** The id of the part it opens, when that part stays in the page while closed. */
  controls?: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
      className={cn(moreButtonClassName, "gap-1", className)}
    >
      {children}
      {expanded ? (
        <ChevronUpIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
