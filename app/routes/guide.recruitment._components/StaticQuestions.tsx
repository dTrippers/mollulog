import { ArrowDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { StudentThumbList } from "~/components/v2/features/students/StudentThumbList";
import {
  GUIDE_CARRY_OVER_EXAMPLE_DATE,
  GUIDE_CARRY_OVER_ROWS,
  GUIDE_MILEAGE_TICKET_THRESHOLDS,
  GUIDE_STACK_PICKUP_GUARANTEE,
  GUIDE_STACK_STAR3_GUARANTEE,
  type GuideCarryOverRow,
  type GuideCarryOverStudent,
  getGuideCarryOverStack,
} from "~/domain/recruitment-guide";
import { cn } from "~/lib/utils";
import { GuideQuestion, guidePanelClassName, guideProseClassName } from "./GuideQuestion";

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
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>
        모집은 크게 픽업이 끝난 뒤 픽업 학생을 어디에서 모집할 수 있는지에 따라 통상, 한정, 페스로 나뉩니다. 통상과
        한정은 커뮤니티에서 많이 쓰는 이름이고, 게임에서는 픽업 모집과 특별 픽업 모집이라고 합니다.
      </p>
      <TermList
        rows={[
          {
            term: "통상",
            gameTerm: "픽업 모집",
            description: "픽업이 끝난 뒤에도 다른 모집에서 낮은 확률로 나옵니다.",
          },
          {
            term: "한정",
            gameTerm: "특별 픽업 모집",
            description: "해당 학생의 픽업 기간에만 나옵니다. 기간이 끝나면 복각을 기다려야 합니다.",
          },
          { term: "페스", gameTerm: "페스 모집", description: "페스 모집에서만 나옵니다." },
        ]}
      />
      <h3 className={subheadingClassName}>학생을 골라서 모집하는 경우</h3>
      <p className="mt-1 max-w-prose text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary">
        목록에서 원하는 학생 한 명을 골라 픽업으로 지정합니다.
      </p>
      <TermList
        rows={[
          {
            term: "아카이브",
            description:
              "대상 학생은 이후 다른 모집에 나오지 않습니다. 스택 대신 아카이브 포인트가 쌓이고, 포인트는 사라지지 않습니다.",
          },
          {
            term: "리콜렉트",
            description: "지난 페스 학생이 대상입니다. 이후 페스 모집에는 나오지 않습니다. 특별 스택이 쌓입니다.",
          },
          {
            term: "앙코르",
            description: "지난 한정 학생이 대상입니다. 이후 별도의 한정 픽업이 열리지 않습니다. 특별 스택이 쌓입니다.",
          },
        ]}
      />
      <p className="mt-4 max-w-prose text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
        리콜렉트와 앙코르의 특별 스택은 일본 서버를 기준으로 한 예상입니다. 한국 서버의 공식 안내는 아직 없습니다.
      </p>
    </GuideQuestion>
  );
}

// Text only: what a stack and mileage are, side by side. The thresholds are the ones the simulator and the planner use.
export function StackMileageQuestion({ id, title, footer }: { id: string; title: string; footer: ReactNode }) {
  const proseClassName = "mt-2 text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary";
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>
        스택은 픽업 학생이 나오지 않을 때마다, 마일리지는 모집할 때마다 1씩 쌓입니다. 쓰임과 사라지는 때도 다릅니다.
      </p>
      <div className="mt-4 grid gap-6 @min-[34rem]/guide:grid-cols-2 @min-[34rem]/guide:gap-8">
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">스택</h3>
          <p className={proseClassName}>
            픽업 학생을 확정으로 얻기 위한 값입니다. {GUIDE_STACK_STAR3_GUARANTEE}이 되면 ★3 학생이 확정되고, 그 학생이
            픽업 학생일 확률은 50%입니다. {GUIDE_STACK_PICKUP_GUARANTEE}이 되면 픽업 학생이 확정됩니다. 흔히{" "}
            {GUIDE_STACK_PICKUP_GUARANTEE} 스택을 천장이라고 부릅니다.
          </p>
          <p className={proseClassName}>
            픽업 학생이 나오면 0으로 돌아갑니다. 모집 기간이 끝나도 사라지지 않고 같은 종류의 다음 모집으로 이어집니다.
          </p>
        </div>
        <div>
          <h3 className="text-[0.9375rem] leading-snug font-semibold text-v2-fg">마일리지</h3>
          <p className={proseClassName}>
            모집한 횟수에 따라 보상을 받는 값입니다. 10이 되면 첫 보상을 받고, 그 뒤로 20이 쌓일 때마다 엘리그마, 선물
            상자, 상급 기술 노트 선택 상자, 10회 모집 티켓 등을 받습니다.
          </p>
          <p className={proseClassName}>
            10회 모집 티켓은 마일리지가 {GUIDE_MILEAGE_TICKET_THRESHOLDS.join(", ")}이 될 때 1장씩 받습니다.
          </p>
          <p className={proseClassName}>픽업 학생이 나와도 계속 쌓입니다. 모집 기간이 끝나면 사라집니다.</p>
        </div>
      </div>
      <p className="mt-6 max-w-prose text-[0.9375rem] leading-relaxed break-keep text-v2-fg-secondary">
        예를 들어 60번째 모집에서 픽업 학생이 처음 나오면 스택은 0이 되지만, 마일리지는 60 그대로입니다.
      </p>
      {footer}
    </GuideQuestion>
  );
}

function ExampleDate() {
  const [year, month, day] = GUIDE_CARRY_OVER_EXAMPLE_DATE.split("-");
  return <time dateTime={GUIDE_CARRY_OVER_EXAMPLE_DATE}>{`${year}/${month}/${day}`}</time>;
}

function StudentName({ student }: { student: GuideCarryOverStudent }) {
  return (
    <span className="min-w-0 text-xs leading-tight font-medium text-v2-fg">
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

function CarryOverRow({ row }: { row: GuideCarryOverRow }) {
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
                name={student.name}
                variant={student.variant}
                showRecruitmentLabel={false}
              />
              <span className={cn("mt-0.5 text-sm font-semibold", tone.text)}>{student.pulls}회</span>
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
                {next.students.map((student) => (
                  <li key={student.uid} className="flex items-center gap-1.5">
                    <StudentThumb
                      studentUid={student.uid}
                      name={student.name}
                      variant={student.variant}
                      showCaption={false}
                      showRecruitmentLabel={false}
                      small
                    />
                    <StudentName student={student} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </li>
  );
}

// A static picture, dated: no control. The stacks are those of the pulls without a pickup, per row.
export function CarryOverQuestion({ id, title, footer }: { id: string; title: string; footer: ReactNode }) {
  return (
    <GuideQuestion id={id} title={title}>
      <p className={guideProseClassName}>
        스택은 통상끼리, 한정끼리 함께 쌓이고, 같은 스택을 쓰는 다음 모집으로 이어집니다. <ExampleDate />에 시작한
        모집을 예로 들면 다음과 같습니다.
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
          <span>이번 모집</span>
          <span className="col-start-3 text-center">쌓인 스택</span>
          <span className="col-start-5">이어지는 모집</span>
        </div>
        <ul className="grid gap-8 @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:mt-1 @min-[40rem]/guide:grid-cols-subgrid @min-[40rem]/guide:gap-y-6">
          {GUIDE_CARRY_OVER_ROWS.map((row) => (
            <CarryOverRow key={row.id} row={row} />
          ))}
        </ul>
        <p className="max-w-prose @min-[40rem]/guide:col-span-5 @min-[40rem]/guide:mt-3 text-[0.8125rem] leading-normal break-keep text-v2-fg-tertiary">
          픽업 학생이 나오지 않은 모집 횟수를 예로 들었습니다. 두 스택은 서로 합쳐지지 않습니다. 다음 모집의 학생은
          미래시의 예상 일정이고, 리콜렉트·앙코르 모집의 특별 스택은 일본 서버를 기준으로 한 예상입니다.
        </p>
      </div>
      {footer}
    </GuideQuestion>
  );
}
