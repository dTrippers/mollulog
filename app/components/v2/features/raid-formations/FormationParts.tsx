import { BookOpenIcon, ChevronDownIcon, ChevronUpIcon, PlayCircleIcon } from "@heroicons/react/16/solid";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import type { RaidFormationCard, RaidFormationCardGuide, RaidFormationCardVideo } from "~/domain/raid-formation";
import { formatInstant } from "~/lib/date-time";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { cn } from "~/lib/utils";
import { defenseTypeLocale } from "~/locales/ko";
import { bossImageUrl } from "~/models/assets";
import { raidVideoScoreLabel, raidVideoScoreRangeLabel } from "~/models/raid-videos";
import { DefenseTypeLabel } from "../raid-records/RaidRecordBits";
import { StudentThumb } from "../students/StudentThumb";
import { StudentThumbList } from "../students/StudentThumbList";
import { splitVisibleStudentName } from "../students/split-student-name";
import { WalkthroughAutoBadge } from "../walkthroughs/WalkthroughConditions";
import { WalkthroughLikeButton } from "../walkthroughs/WalkthroughEngagement";

const RAID_TYPE_LABEL: Record<string, string> = {
  total_assault: "총력전",
  elimination: "대결전",
  unlimit: "제약해제결전",
};

const visibilityLabel = { unlisted: "목록 미노출", private: "나만 보기" } as const;

// The site calls a student's tiers 학생 성장도; the label follows it (owner's wording).
const TIER_BADGE_LABEL = "내 학생 성장도로 가능";

// Marks a guide or video the Sensei can clear with their students' tiers and one helper. It is as tall as a line of
// text-xs, so it sits after a guide's title without raising the line, and a video carries it as a strip along its
// thumbnail's bottom, in smaller type to fit the thumbnail's width: a row with it keeps the height of a row without it.
function FormationTierBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md bg-v2-accent-subtle px-1.5 text-xs leading-4 font-semibold whitespace-nowrap text-v2-accent",
        className,
      )}
    >
      {TIER_BADGE_LABEL}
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

// The boss's name and armor, and the range of scores the formation's videos reached under the filters when any has a
// score, with the boss's image to their right. The text takes the width it needs and the image only what is left (at
// most 3/5), so the image never runs under the text; it fades in from its left edge and is fully drawn at the right
// edge, so the boss stays recognizable in both themes.
export function FormationBossBand({
  boss,
  bossName,
  defenseType,
  scoreRange,
}: Pick<RaidFormationCard, "boss" | "bossName" | "defenseType" | "scoreRange">) {
  const src = bossImageUrl(boss);
  // A new boss can have no image yet; the band then goes without it rather than a broken image frame.
  const image = useImageFailure(src);
  return (
    <div className="flex gap-2 overflow-hidden">
      <div className="min-w-0 max-w-full shrink-0 py-2">
        <h2 className="flex min-w-0 flex-col items-start gap-1">
          <span className="max-w-full truncate text-base font-bold text-v2-fg">
            {bossName ?? "보스 정보 확인 불가"}
          </span>
          <FormationDefenseLabel defenseType={defenseType} />
        </h2>
        {scoreRange ? (
          <p className="mt-1 text-xs whitespace-nowrap text-v2-fg-secondary tabular-nums">
            <span className="font-semibold">점수</span> {raidVideoScoreRangeLabel(scoreRange)}
          </p>
        ) : null}
      </div>
      {image.failed ? null : (
        <div className="relative ml-auto w-3/5 min-w-0 shrink">
          <img
            ref={image.ref}
            src={src}
            alt=""
            aria-hidden="true"
            loading="lazy"
            onError={image.onError}
            className="pointer-events-none absolute inset-0 size-full object-cover object-[50%_30%] formation-boss-mask"
          />
        </div>
      )}
    </div>
  );
}

// A section's header: an icon, the section's name in bold and its count in regular weight, so the count sits on the
// rows it counts. Facts about the rows follow on the right.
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
    <h3 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm tabular-nums">
      <span className="inline-flex items-center gap-1.5">
        <Icon className="size-4 shrink-0 text-v2-fg-tertiary" aria-hidden="true" />
        <span className="font-semibold text-v2-fg">{label}</span>
        {count !== null ? <span className="text-v2-fg-secondary">{count.toLocaleString("ko-KR")}</span> : null}
      </span>
      {children}
    </h3>
  );
}

// A fact on the right of a header, its name in bold: "최근 2026/12/01".
function HeaderFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="ml-auto text-xs text-v2-fg-secondary">
      <span className="font-semibold">{label}</span> {children}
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
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs text-v2-fg-secondary tabular-nums">
          {guide.author ? <span className="min-w-0 truncate">@{guide.author}</span> : null}
          <time dateTime={guide.updatedAt}>{formatDate(guide.updatedAt, timeZone)}</time>
          {guide.visibility !== "public" ? <span>{visibilityLabel[guide.visibility]}</span> : null}
        </p>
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

function videoMetaParts(video: RaidFormationCardVideo, timeZone: string): string[] {
  return [
    RAID_TYPE_LABEL[video.raidType] ?? null,
    raidVideoScoreLabel(video),
    video.rank !== null && video.rank > 0 ? `${video.rank.toLocaleString("ko-KR")}위` : null,
    video.publishedAt ? formatDate(video.publishedAt, timeZone) : null,
  ].filter((part): part is string => part !== null);
}

function openVideo() {
  trackGoogleAnalyticsEventIfAllowed("raid_video_opened", { raid_type: "formation" });
}

// A video as a row: the thumbnail on the left, the title, channel, and facts beside it. The facts wrap rather than
// cut off, so the date stays readable on a narrow card.
export function FormationVideoRow({ video }: { video: RaidFormationCardVideo }) {
  const timeZone = useDisplayTimeZone();
  return (
    <a
      href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={openVideo}
      className="-m-1 flex min-w-0 items-start gap-3 rounded-md p-1 outline-none hover:bg-v2-hover focus-visible:outline-2 focus-visible:outline-v2-focus v2-interaction-transition"
    >
      <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-v2-inset">
        <img src={video.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
        {video.clearableWithTiers ? <FormationTierBadge className="absolute inset-x-0 bottom-0 justify-center rounded-none px-0.5 text-[10px] tracking-tight" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm leading-5 text-v2-fg">{video.title}</span>
        {video.channelTitle ? (
          <span className="mt-0.5 block truncate text-xs text-v2-fg-secondary">{video.channelTitle}</span>
        ) : null}
        <span className="flex flex-wrap gap-x-2 text-xs text-v2-fg-tertiary tabular-nums">
          {videoMetaParts(video, timeZone).map((part) => (
            <span key={part}>{part}</span>
          ))}
        </span>
      </span>
    </a>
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
