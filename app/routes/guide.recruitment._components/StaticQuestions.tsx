import { ArrowDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { StudentThumbList } from "~/components/v2/features/students/StudentThumbList";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  GUIDE_CARRY_OVER_EXAMPLE_DATE,
  GUIDE_MILEAGE_TICKET_THRESHOLDS,
  GUIDE_STACK_PICKUP_GUARANTEE,
  GUIDE_STACK_STAR3_GUARANTEE,
  type GuideCarryOverRow,
  type GuideCarryOverStudent,
  getGuideCarryOverRows,
  getGuideCarryOverStack,
} from "~/domain/recruitment-guide";
import { type GameText, type GameTextLanguage, gameTextLang, gameTextValue } from "~/lib/game-text";
import { cn } from "~/lib/utils";
import { messages } from "~/messages/guide/static-questions";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

function useMessages() {
  return messages[useSiteLanguage()];
}

/** The example's students by uid in the page's language; null on the Korean page, which shows the recorded names. */
export type GuideStudentNames = Record<string, GameText | null> | null;

type ShownStudentName = { name: string; variant: string | null; nameLanguage?: GameTextLanguage };

function shownStudentName(
  student: GuideCarryOverStudent,
  names: GuideStudentNames,
  unavailable: string,
): ShownStudentName {
  if (!names) return { name: student.name, variant: student.variant };
  const name = names[student.uid];
  if (!name) return { name: unavailable, variant: null };
  return { ...splitVisibleStudentName(gameTextValue(name)), nameLanguage: gameTextLang(name) };
}

const subheadingClassName = "mt-6 text-[0.9375rem] leading-snug font-semibold text-v2-fg";

// A term as the community and the game each say it: a row of a definition list, read as a table, so a line
// divides the rows.
function TermList({ rows }: { rows: readonly { term: string; gameTerm?: string; description: string }[] }) {
  return (
    <dl className="mt-3 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 @min-[34rem]/guide:grid-cols-[8rem_minmax(0,1fr)]">
      {rows.map((row) => (
        <div key={row.term} className="col-span-2 grid grid-cols-subgrid border-t border-v2-divider py-2.5">
          <dt className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">
            {row.term}
            {row.gameTerm ? (
              <span className="block text-[0.8125rem] font-normal text-v2-fg-tertiary">{row.gameTerm}</span>
            ) : null}
          </dt>
          <dd className="text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary">{row.description}</dd>
        </div>
      ))}
    </dl>
  );
}

// Text only: the kinds of recruitment and the terms that go with them.
export function TypesQuestion({ id, title }: { id: string; title: string }) {
  const t = useMessages();
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.typesIntro}</p>
      <TermList rows={[t.types.standard, t.types.limited, t.types.fest]} />
      <h3 className={subheadingClassName}>{t.choiceHeading}</h3>
      <p className="mt-1 max-w-prose text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary">
        {t.choiceIntro}
      </p>
      <TermList rows={[t.choices.archive, t.choices.recollect, t.choices.encore]} />
      <p className="mt-4 max-w-prose text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
        {t.specialStackNote}
      </p>
    </GuideQuestion>
  );
}

// Text only: what a stack and mileage are, side by side. The thresholds are the ones the simulator and the planner use.
export function StackMileageQuestion({ id, title, footer }: { id: string; title: string; footer: ReactNode }) {
  const language = useSiteLanguage();
  const t = useMessages();
  const proseClassName = "mt-2 text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary";
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.stackMileageIntro}</p>
      <div className="mt-4 grid gap-6 @min-[34rem]/guide:grid-cols-2 @min-[34rem]/guide:gap-8">
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{t.stack}</h3>
          <p className={proseClassName}>
            {t.stackRules({ star3: GUIDE_STACK_STAR3_GUARANTEE, pickup: GUIDE_STACK_PICKUP_GUARANTEE })}
          </p>
          <p className={proseClassName}>{t.stackReset}</p>
        </div>
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{t.mileage}</h3>
          <p className={proseClassName}>{t.mileageRewards}</p>
          <p className={proseClassName}>
            {t.mileageTickets({ thresholds: GUIDE_MILEAGE_TICKET_THRESHOLDS.join(language === "ja" ? "・" : ", ") })}
          </p>
          <p className={proseClassName}>{t.mileageReset}</p>
        </div>
      </div>
      <p className="mt-6 max-w-prose text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary">
        {t.stackMileageExample}
      </p>
      {footer}
    </GuideQuestion>
  );
}

function ExampleDate() {
  const language = useSiteLanguage();
  const [year, month, day] = GUIDE_CARRY_OVER_EXAMPLE_DATE.split("-");
  const text =
    language === "en"
      ? new Date(`${GUIDE_CARRY_OVER_EXAMPLE_DATE}T00:00:00Z`).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        })
      : `${year}/${month}/${day}`;
  return <time dateTime={GUIDE_CARRY_OVER_EXAMPLE_DATE}>{text}</time>;
}

function StudentName({ student }: { student: ShownStudentName }) {
  return (
    <span lang={student.nameLanguage} className="min-w-0 text-xs leading-tight font-medium text-v2-fg">
      {student.name}
      {student.variant ? (
        <span className="block text-[0.6875rem] font-normal text-v2-fg-tertiary">{student.variant}</span>
      ) : null}
    </span>
  );
}

// The two stacks are never shared, so each kind keeps its own tint from its students to the recruitments it goes on to.
const ROW_TONE: Record<GuideCarryOverRow["id"], { text: string; line: string; box: string }> = {
  regular: { text: "text-v2-accent", line: "bg-v2-accent", box: "bg-v2-accent-subtle" },
  limited: { text: "text-v2-banner-pink-fg", line: "bg-v2-banner-pink-fg", box: "bg-v2-banner-pink" },
};

// Fills the space between two columns, so the row reads as one flow; below 40rem the row stacks and it points down.
function FlowArrow({ tone }: { tone: { text: string; line: string } }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex items-center justify-self-stretch @max-[40rem]/guide:justify-center", tone.text)}
    >
      <span className={cn("hidden h-0.5 flex-1 rounded-full @min-[40rem]/guide:block", tone.line)} />
      <ArrowDownIcon className="size-5 @min-[40rem]/guide:hidden" />
      <ChevronRightIcon strokeWidth={2.5} className="-ml-2.5 hidden size-4 shrink-0 @min-[40rem]/guide:block" />
    </span>
  );
}

function CarryOverRow({ row, studentNames }: { row: GuideCarryOverRow; studentNames: GuideStudentNames }) {
  const t = useMessages();
  const tone = ROW_TONE[row.id];
  return (
    <li className="grid justify-items-start gap-3 @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:grid-cols-subgrid @min-[40rem]/guide:items-center">
      <div className="min-w-0 @min-[40rem]/guide:min-w-52">
        <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{row.label}</h3>
        <StudentThumbList className="mt-2">
          {row.recruited.map((student) => (
            <li key={student.uid} className="flex flex-col items-center">
              <StudentThumb
                studentUid={student.uid}
                {...shownStudentName(student, studentNames, t.nameUnavailable)}
                showRecruitmentLabel={false}
              />
              <span className={cn("mt-0.5 text-sm font-semibold", tone.text)}>{t.pulls({ pulls: student.pulls })}</span>
            </li>
          ))}
        </StudentThumbList>
      </div>
      <FlowArrow tone={tone} />
      <div
        className={cn(
          "rounded-lg px-4 py-2.5 text-center text-[0.8125rem] leading-snug text-v2-fg-secondary @max-[40rem]/guide:flex @max-[40rem]/guide:items-baseline @max-[40rem]/guide:gap-2.5 @max-[40rem]/guide:justify-self-center",
          tone.box,
        )}
      >
        <span className="block">{row.stackLabel}</span>
        <b className={cn("block text-2xl leading-tight font-semibold", tone.text)}>{getGuideCarryOverStack(row)}</b>
      </div>
      <FlowArrow tone={tone} />
      <div className="grid min-w-0 gap-2 justify-self-stretch">
        {row.next.map((next) => (
          <div
            key={next.label}
            className={cn(
              "rounded-lg px-3 py-2.5 text-[0.8125rem] leading-snug font-semibold text-v2-fg [&:lang(en)]:text-balance",
              tone.box,
            )}
          >
            {next.label}
            {next.students.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-2">
                {next.students.map((student) => {
                  const shown = shownStudentName(student, studentNames, t.nameUnavailable);
                  return (
                    <li key={student.uid} className="flex items-center gap-1.5">
                      <StudentThumb
                        studentUid={student.uid}
                        {...shown}
                        showCaption={false}
                        showRecruitmentLabel={false}
                        small
                      />
                      <StudentName student={shown} />
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </li>
  );
}

// A static picture, dated: no control. The stacks are those of the pulls without a pickup, per row.
export function CarryOverQuestion({
  id,
  title,
  footer,
  studentNames,
}: {
  id: string;
  title: string;
  footer: ReactNode;
  studentNames: GuideStudentNames;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>
        {t.carryOverIntroBefore}
        <ExampleDate />
        {t.carryOverIntroAfter}
      </p>
      <div
        className={cn(
          guidePanelClassName,
          "mt-4 grid gap-8 p-4 tabular-nums @min-[34rem]/guide:p-5 @min-[40rem]/guide:grid-cols-[auto_minmax(1.5rem,1fr)_6.25rem_minmax(1.5rem,1fr)_minmax(12rem,auto)] @min-[40rem]/guide:gap-x-3 @min-[40rem]/guide:gap-y-0",
        )}
      >
        <div
          aria-hidden="true"
          className="hidden pb-1 text-[0.8125rem] text-v2-fg-tertiary @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:grid @min-[40rem]/guide:grid-cols-subgrid"
        >
          <span>{t.currentColumn}</span>
          <span className="col-start-3 text-center">{t.stackColumn}</span>
          <span className="col-start-5">{t.nextColumn}</span>
        </div>
        <ul className="grid gap-8 @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:mt-1 @min-[40rem]/guide:grid-cols-subgrid @min-[40rem]/guide:gap-y-6">
          {getGuideCarryOverRows(language).map((row) => (
            <CarryOverRow key={row.id} row={row} studentNames={studentNames} />
          ))}
        </ul>
        <p className="max-w-prose @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:mt-3 text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
          {t.carryOverNote}
        </p>
      </div>
      {footer}
    </GuideQuestion>
  );
}
