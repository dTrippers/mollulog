import { CheckCircleIcon } from "@heroicons/react/16/solid";
import { useId, useState } from "react";
import { Link } from "react-router";
import { EmptyPartySlot } from "~/components/v2/features/raid-records/PartySlotGroups";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { StudentThumbList } from "~/components/v2/features/students/StudentThumbList";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { TierFace, tierMeaning } from "~/components/v2/features/students/TierFace";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { useImageFailure } from "~/components/v2/primitives/use-image-failure";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { raidSeasonPagePath } from "~/domain/raid";
import { formatInstant } from "~/lib/date-time";
import { cn } from "~/lib/utils";
import { raidTypeLocale, terrainLocale } from "~/locales/ko";
import { bossImageUrl } from "~/models/assets";
import type { RaidType } from "~/models/content.d";
import type { Party } from "~/models/party";
import type { RaidScheduleListItem } from "~/models/raid";

export type PartyViewStudent = {
  uid: string;
  name: string;
  // The profile owner's growth tier, or null when they have not recruited the student.
  tier: number | null;
};

export type PartyViewRaid = Pick<RaidScheduleListItem, "raidType" | "seasonIndex" | "terrain" | "startAt"> & {
  raidBoss: Pick<RaidScheduleListItem["raidBoss"], "uid" | "name">;
};

// The memo shows this many characters until the reader opens the rest.
const MEMO_PREVIEW_LENGTH = 100;

// A squad keeps six slots to a row, so a squad of six fits a phone and a longer one wraps.
const SQUAD_COLUMNS = 6;

const memoToggleClassName = cn(
  "cursor-pointer rounded-sm text-v2-fg-tertiary hover:underline hover:decoration-2 v2-interaction-transition",
  v2FocusRing,
);

// A party registered with the retired party editor, read-only: its raid, its squads, and its memo.
export default function PartyView({
  party,
  students,
  raids,
}: {
  party: Party;
  students: PartyViewStudent[];
  raids: PartyViewRaid[];
}) {
  const titleId = useId();
  const studentsByUid = new Map(students.map((student) => [student.uid, student]));
  const raid =
    party.raidType && party.seasonIndex !== null
      ? (raids.find(
          (candidate) => candidate.raidType === party.raidType && candidate.seasonIndex === party.seasonIndex,
        ) ?? null)
      : null;

  return (
    <article
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-v2-group-gap rounded-lg bg-v2-surface p-v2-block-p"
    >
      <h2 id={titleId} className="text-base font-semibold text-v2-fg">
        {party.name}
      </h2>
      {raid ? <PartyRaid raid={raid} showAsRaidTip={party.showAsRaidTip} /> : null}
      {party.studentIds.map((squad, index) =>
        squad.length > 0 ? (
          // Squads keep their saved order, and a squad has no identity of its own.
          // biome-ignore lint/suspicious/noArrayIndexKey: The position is the squad's identity.
          <StudentThumbList key={index} columns={SQUAD_COLUMNS}>
            {squad.map((uid, slot) => {
              // A null slot and a student the list no longer holds are both an empty slot, as the party editor showed.
              const student = uid ? studentsByUid.get(uid) : undefined;
              // biome-ignore lint/suspicious/noArrayIndexKey: Slots keep their saved order, and an empty slot has no uid.
              return student ? <PartySlot key={slot} student={student} /> : <EmptySquadSlot key={slot} />;
            })}
          </StudentThumbList>
        ) : null,
      )}
      {party.memo ? <PartyMemo memo={party.memo} /> : null}
    </article>
  );
}

function EmptySquadSlot() {
  return <EmptyPartySlot className="min-w-0 self-start" />;
}

// A student with the tier the profile owner has. A student they have not recruited carries no tier mark.
function PartySlot({ student }: { student: PartyViewStudent }) {
  const { name, variant } = splitVisibleStudentName(student.name);
  const hasTier = typeof student.tier === "number" && student.tier > 0;
  return (
    <li className="min-w-0">
      <StudentThumb
        studentUid={student.uid}
        name={name}
        variant={variant}
        fluid
        scrimLabel={hasTier ? <TierFace tier={student.tier as number} iconClassName="size-3" /> : undefined}
      />
      {hasTier ? <span className="sr-only">, {tierMeaning(student.tier as number)}</span> : null}
    </li>
  );
}

// The raid the party was made for: the boss, its type, terrain, and date. It links to the season page when there is one.
function PartyRaid({ raid, showAsRaidTip }: { raid: PartyViewRaid; showAsRaidTip: boolean }) {
  const timeZone = useDisplayTimeZone();
  // A raid type without season pages, such as allied, shows the raid without a link.
  const raidPath = raidSeasonPagePath(raid);
  const src = bossImageUrl(raid.raidBoss.uid);
  // A new boss can have no image yet; the row then goes without it rather than a broken image frame.
  const image = useImageFailure(src);
  const details = [
    raid.terrain ? terrainLocale[raid.terrain] : null,
    raid.startAt ? formatInstant(raid.startAt, { timeZone, format: "YYYY/MM/DD" }) : null,
  ].filter(Boolean);

  const content = (
    <>
      {image.failed ? null : (
        <img
          ref={image.ref}
          src={src}
          alt={raid.raidBoss.name === null ? "" : `${raid.raidBoss.name} 레이드`}
          loading="lazy"
          onError={image.onError}
          className="h-12 w-24 shrink-0 rounded-md bg-v2-inset object-cover object-left"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-semibold text-v2-fg", raidPath && "group-hover:underline")}>
          {raidTypeLocale[raid.raidType as RaidType] ?? raid.raidType} {raid.raidBoss.name}
        </p>
        {details.length > 0 ? (
          <p className="mt-0.5 text-xs text-v2-fg-secondary tabular-nums">{details.join(" · ")}</p>
        ) : null}
        {showAsRaidTip ? (
          <p className="mt-1 flex items-center gap-1 text-xs text-v2-success">
            <CheckCircleIcon className="size-4 shrink-0" aria-hidden="true" />
            컨텐츠 공략으로 공개중
          </p>
        ) : null}
      </div>
    </>
  );

  return raidPath ? (
    <Link to={raidPath} className={cn("group flex min-w-0 items-center gap-3 rounded-md", v2FocusRing)}>
      {content}
    </Link>
  ) : (
    <div className="flex min-w-0 items-center gap-3">{content}</div>
  );
}

// The memo is cut at its preview length; "... 더보기" shows the rest and "... 감추기" cuts it again.
function PartyMemo({ memo }: { memo: string }) {
  const [opened, setOpened] = useState(false);
  const cut = memo.length > MEMO_PREVIEW_LENGTH;
  const toggle = cut ? (
    <button type="button" aria-expanded={opened} className={memoToggleClassName} onClick={() => setOpened(!opened)}>
      {opened ? "... 감추기" : "... 더보기"}
    </button>
  ) : null;

  return (
    <div className="text-sm break-words whitespace-pre-line text-v2-fg">
      {opened || !cut ? (
        <>
          <p>{memo}</p>
          {toggle ? <p className="mt-2">{toggle}</p> : null}
        </>
      ) : (
        <p>
          {memo.slice(0, MEMO_PREVIEW_LENGTH)}
          {toggle}
        </p>
      )}
    </div>
  );
}
