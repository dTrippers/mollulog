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
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

const messages = defineMessages({
  ko: {
    typesIntro:
      "모집은 크게 픽업이 끝난 뒤 픽업 학생을 어디에서 모집할 수 있는지에 따라 통상, 한정, 페스로 나뉩니다. 통상과 한정은 커뮤니티에서 많이 쓰는 이름이고, 게임에서는 픽업 모집과 특별 픽업 모집이라고 합니다.",
    types: {
      standard: {
        term: "통상",
        gameTerm: "픽업 모집",
        description: "픽업이 끝난 뒤에도 다른 모집에서 낮은 확률로 나옵니다.",
      },
      limited: {
        term: "한정",
        gameTerm: "특별 픽업 모집",
        description: "해당 학생의 픽업 기간에만 나옵니다. 기간이 끝나면 복각을 기다려야 합니다.",
      },
      fest: { term: "페스", gameTerm: "페스 모집", description: "페스 모집에서만 나옵니다." },
    },
    choiceHeading: "학생을 골라서 모집하는 경우",
    choiceIntro: "목록에서 원하는 학생 한 명을 골라 픽업으로 지정합니다.",
    choices: {
      archive: {
        term: "아카이브",
        description:
          "대상 학생은 이후 다른 모집에 나오지 않습니다. 스택 대신 아카이브 포인트가 쌓이고, 포인트는 사라지지 않습니다.",
      },
      recollect: {
        term: "리콜렉트",
        description: "지난 페스 학생이 대상입니다. 이후 페스 모집에는 나오지 않습니다. 특별 스택이 쌓입니다.",
      },
      encore: {
        term: "앙코르",
        description: "지난 한정 학생이 대상입니다. 이후 별도의 한정 픽업이 열리지 않습니다. 특별 스택이 쌓입니다.",
      },
    },
    specialStackNote:
      "리콜렉트와 앙코르의 특별 스택은 일본 서버를 기준으로 한 예상입니다. 한국 서버의 공식 안내는 아직 없습니다.",
    stackMileageIntro:
      "스택은 픽업 학생이 나오지 않을 때마다, 마일리지는 모집할 때마다 1씩 쌓입니다. 쓰임과 사라지는 때도 다릅니다.",
    stack: "스택",
    stackRules: (star3: number, pickup: number) =>
      `픽업 학생을 확정으로 얻기 위한 값입니다. ${star3}이 되면 ★3 학생이 확정되고, 그 학생이 픽업 학생일 확률은 50%입니다. ${pickup}이 되면 픽업 학생이 확정됩니다. 흔히 ${pickup} 스택을 천장이라고 부릅니다.`,
    stackReset:
      "픽업 학생이 나오면 0으로 돌아갑니다. 모집 기간이 끝나도 사라지지 않고 같은 종류의 다음 모집으로 이어집니다.",
    mileage: "마일리지",
    mileageRewards:
      "모집한 횟수에 따라 보상을 받는 값입니다. 10이 되면 첫 보상을 받고, 그 뒤로 20이 쌓일 때마다 엘리그마, 선물 상자, 상급 기술 노트 선택 상자, 10회 모집 티켓 등을 받습니다.",
    mileageTickets: (thresholds: readonly number[]) =>
      `10회 모집 티켓은 마일리지가 ${thresholds.join(", ")}이 될 때 1장씩 받습니다.`,
    mileageReset: "픽업 학생이 나와도 계속 쌓입니다. 모집 기간이 끝나면 사라집니다.",
    stackMileageExample:
      "예를 들어 60번째 모집에서 픽업 학생이 처음 나오면 스택은 0이 되지만, 마일리지는 60 그대로입니다.",
    carryOverIntroBefore: "스택은 통상끼리, 한정끼리 함께 쌓이고, 같은 스택을 쓰는 다음 모집으로 이어집니다. ",
    carryOverIntroAfter: "에 시작한 모집을 예로 들면 다음과 같습니다.",
    currentColumn: "이번 모집",
    stackColumn: "쌓인 스택",
    nextColumn: "이어지는 모집",
    pulls: (pulls: number) => `${pulls}회`,
    carryOverNote:
      "픽업 학생이 나오지 않은 모집 횟수를 예로 들었습니다. 두 스택은 서로 합쳐지지 않습니다. 다음 모집의 학생은 미래시의 예상 일정이고, 리콜렉트·앙코르 모집의 특별 스택은 일본 서버를 기준으로 한 예상입니다.",
    nameUnavailable: "이름 확인 불가",
  },
  en: {
    typesIntro:
      "Recruitment mainly splits into Standard, Limited and Fest, depending on where you can get the Pick-Up student after the Pick-Up ends. Standard and Limited are community names; the game calls them Pick-Up Recruitment and Unique Pick-Up Recruitment.",
    types: {
      standard: {
        term: "Standard",
        gameTerm: "Pick-Up Recruitment",
        description: "After the Pick-Up ends, the student still appears at a low rate in other recruitments.",
      },
      limited: {
        term: "Limited",
        gameTerm: "Unique Pick-Up Recruitment",
        description: "The student appears only during their own Pick-Up. Once it ends, you have to wait for a rerun.",
      },
      fest: { term: "Fest", gameTerm: "Fest Recruitment", description: "Appears only in Fest Recruitment." },
    },
    choiceHeading: "When you choose the student",
    choiceIntro: "You pick one student from a list as your Pick-Up.",
    choices: {
      archive: {
        term: "Archive",
        description:
          "Eligible students no longer appear in other recruitments. You earn Archive Points instead of Recruitment Charges, and the points never expire.",
      },
      recollect: {
        term: "Recollection",
        description:
          "For past Fest students, who no longer appear in later Fest Recruitments. You earn Unique Recruitment Charges.",
      },
      encore: {
        term: "Encore",
        description:
          "For past Limited students, who get no separate Limited Pick-Up afterward. You earn Unique Recruitment Charges.",
      },
    },
    specialStackNote:
      "That Recollection and Encore give Unique Recruitment Charges is an expectation based on the Japanese server. The Korean server has no official notice yet.",
    stackMileageIntro:
      "Your Recruitment Charge goes up by 1 each time you miss the Pick-Up student, and your Recruitment Mileage goes up by 1 with every pull. They also differ in what they give and when they expire.",
    stack: "Recruitment Charge",
    stackRules: (star3: number, pickup: number) =>
      `Recruitment Charge leads to a guaranteed Pick-Up student. At ${star3}, you are guaranteed a ★3 student, with a 50% chance that it is the Pick-Up student. At ${pickup}, the Pick-Up student is guaranteed. Players often call ${pickup} Charges "pity".`,
    stackReset:
      "It returns to 0 when you get the Pick-Up student. It does not expire when a recruitment period ends; it carries over to the next recruitment of the same kind.",
    mileage: "Recruitment Mileage",
    mileageRewards:
      "Mileage gives rewards for the number of pulls. You get the first reward at 10 and another every 20 after that, including Eligma, Gift Boxes, Advanced Tech Notes Choice Boxes and 10-Recruitment Tickets.",
    mileageTickets: (thresholds: readonly number[]) =>
      `You get one 10-Recruitment Ticket each time your Mileage reaches ${thresholds.join(", ")}.`,
    mileageReset: "It keeps growing after you get the Pick-Up student, and expires when the recruitment period ends.",
    stackMileageExample:
      "For example, if you first get the Pick-Up student on your 60th pull, your Recruitment Charge drops to 0, but your Mileage stays at 60.",
    carryOverIntroBefore:
      "Standard recruitments share one Charge count and Limited recruitments share another, and each carries over to the next recruitment that uses it. Here is an example with the recruitments that started on ",
    carryOverIntroAfter: ".",
    currentColumn: "This Recruitment",
    stackColumn: "Saved Charges",
    nextColumn: "Carries Over To",
    pulls: (pulls: number) => `×${pulls}`,
    carryOverNote:
      "The counts are example pulls without getting the Pick-Up student. The two Charge counts are never combined. Students in the next recruitment come from the Content Forecast, and the Unique Recruitment Charges from Recollection and Encore Recruitment are an expectation based on the Japanese server.",
    nameUnavailable: "Name unavailable",
  },
});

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
  const t = useMessages();
  const proseClassName = "mt-2 text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary";
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>{t.stackMileageIntro}</p>
      <div className="mt-4 grid gap-6 @min-[34rem]/guide:grid-cols-2 @min-[34rem]/guide:gap-8">
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{t.stack}</h3>
          <p className={proseClassName}>{t.stackRules(GUIDE_STACK_STAR3_GUARANTEE, GUIDE_STACK_PICKUP_GUARANTEE)}</p>
          <p className={proseClassName}>{t.stackReset}</p>
        </div>
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{t.mileage}</h3>
          <p className={proseClassName}>{t.mileageRewards}</p>
          <p className={proseClassName}>{t.mileageTickets(GUIDE_MILEAGE_TICKET_THRESHOLDS)}</p>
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
      <div className="min-w-0">
        <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">{row.label}</h3>
        <StudentThumbList className="mt-2">
          {row.recruited.map((student) => (
            <li key={student.uid} className="flex flex-col items-center">
              <StudentThumb
                studentUid={student.uid}
                {...shownStudentName(student, studentNames, t.nameUnavailable)}
                showRecruitmentLabel={false}
              />
              <span className={cn("mt-0.5 text-sm font-semibold", tone.text)}>{t.pulls(student.pulls)}</span>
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
            className={cn("rounded-lg px-3 py-2.5 text-[0.8125rem] leading-snug font-semibold text-v2-fg", tone.box)}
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
