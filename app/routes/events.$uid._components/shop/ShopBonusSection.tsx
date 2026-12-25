import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/16/solid";
import Decimal from "decimal.js";
import { useId, useState } from "react";
import { ResourceThumb } from "~/components/v2/features/resources/ResourceThumb";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { Button } from "~/components/v2/primitives/Button";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { gameNameLang } from "~/domain/event-shop/game-name";
import { ResourceTypeEnum } from "~/graphql/graphql";
import type { EventShopPlanContext } from "~/lib/event-shop/plan-context";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { formatCount, ShopSection, ShopSectionHeader } from "./shop-ui";

type BonusItem = EventShopPlanContext["eventRewardBonus"][number];
type BonusStudent = BonusItem["rewardBonuses"][number]["student"];

const messages = defineMessages({
  ko: {
    favorite: "관심 학생",
    title: "학생 보너스",
    description: "재화마다 보너스가 높은 학생부터 스트라이커 4명, 스페셜 2명까지 적용돼요.",
    selectStudents: (selected: number, total: number) => `학생 선택 · ${formatCount(selected)} / ${formatCount(total)}`,
    applyRecruited: "모집한 학생 반영",
    selectAll: "모두 선택",
    reset: "초기화",
    viewLabel: "학생 보너스 보기",
    byStudent: "학생별",
    byCurrency: "재화별",
    perItemNotice: "재화마다 서로 다른 보너스 학생을 선택했어요. 재화별 탭에서 확인해주세요.",
    maximum: (ratio: string) => `최대 ${ratio}`,
    applied: (ratio: string) => `적용 ${ratio}`,
    shared: "모든 재화 동일",
    perItem: "재화마다 다르게",
    striker: "스트라이커",
    special: "스페셜",
    recruited: "모집",
  },
  en: {
    favorite: "Favorite",
    title: "Student Bonuses",
    description: "For each currency, up to 4 Strikers and 2 Specials apply, highest bonus first.",
    selectStudents: (selected: number, total: number) =>
      `Select students · ${formatCount(selected)} / ${formatCount(total)}`,
    applyRecruited: "Use recruited students",
    selectAll: "Select all",
    reset: "Reset",
    viewLabel: "Student bonus view",
    byStudent: "By Student",
    byCurrency: "By Currency",
    perItemNotice: "You picked different bonus students for each currency. Check the By Currency tab.",
    maximum: (ratio: string) => `Max ${ratio}`,
    applied: (ratio: string) => `Applied ${ratio}`,
    shared: "Same for All",
    perItem: "Per Currency",
    striker: "Striker",
    special: "Special",
    recruited: "Recruited",
  },
});
const STUDENT_PICK_GRID = "grid grid-cols-7 gap-v2-block-gap md:grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))]";

function percent(value: Decimal) {
  return value.mul(100).toFixed(0);
}

// The student bonus leads with its result, the applied bonus of each currency, and keeps the student picker folded
// until asked for. The picker reads two ways like the earlier calculator: by student, one pick for every currency, or
// by currency, where each currency lists its strikers and specials with their bonus and can keep its own picks.
export function ShopBonusSection({ plan }: { plan: EventShopPlanContext }) {
  const t = messages[useSiteLanguage()];
  const [view, setView] = useState<"student" | "item">("student");
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerId = useId();
  const bonusItems = plan.eventRewardBonus.filter(({ rewardBonuses }) => rewardBonuses.length > 0);
  if (bonusItems.length === 0) return null;
  const students = bonusStudents(bonusItems);
  const mode = plan.state.bonusStudentSelectionMode;
  const itemUids = bonusItems.map(({ uid }) => uid);
  const selectedCount = students.filter(({ uid }) =>
    mode === "shared"
      ? plan.state.selectedBonusStudentUids.includes(uid)
      : bonusItems.some((item) => selectedUidsForItem(plan, item.uid).includes(uid)),
  ).length;
  const hasSelection =
    plan.state.selectedBonusStudentUids.length > 0 ||
    Object.values(plan.state.selectedBonusStudentUidsByItem).some((uids) => uids.length > 0);

  const chooseAll = () => {
    const uids = students.map(({ uid }) => uid);
    plan.actions.setBonusStudents(uids);
    if (mode === "perItem") plan.actions.setBonusStudentsForItems(itemUids, uids);
  };
  const clear = () => {
    plan.actions.setBonusStudents([]);
    if (mode === "perItem") plan.actions.setBonusStudentsForItems(itemUids, []);
  };
  const applyRecruited = () => {
    plan.actions.setBonusStudents([...new Set([...plan.state.selectedBonusStudentUids, ...plan.recruitedStudentUids])]);
    if (mode === "perItem") {
      for (const studentUid of plan.recruitedStudentUids)
        plan.actions.setBonusStudentForItems(itemUids, studentUid, true);
    }
  };

  return (
    <ShopSection id="student-bonus-title" region="student-bonus">
      <ShopSectionHeader id="student-bonus-title" title={t.title} description={t.description} />
      <BonusSummary plan={plan} bonusItems={bonusItems} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          size="sm"
          aria-expanded={pickerOpen}
          aria-controls={pickerOpen ? pickerId : undefined}
          onClick={() => setPickerOpen(!pickerOpen)}
        >
          {t.selectStudents(selectedCount, students.length)}
          {pickerOpen ? (
            <ChevronUpIcon className="size-4" aria-hidden="true" />
          ) : (
            <ChevronDownIcon className="size-4" aria-hidden="true" />
          )}
        </Button>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            disabled={!plan.signedIn || plan.recruitedStudentUids.length === 0}
            onClick={applyRecruited}
          >
            {t.applyRecruited}
          </Button>
          <Button size="sm" onClick={chooseAll}>
            {t.selectAll}
          </Button>
          <Button size="sm" variant="danger-subtle" disabled={!hasSelection} onClick={clear}>
            {t.reset}
          </Button>
        </div>
      </div>
      {pickerOpen ? (
        <div id={pickerId}>
          <SectionTabs
            label={t.viewLabel}
            selectedId={view}
            onChange={(id) => setView(id as "student" | "item")}
            items={[
              { id: "student", label: t.byStudent },
              { id: "item", label: t.byCurrency },
            ]}
          />
          {view === "student" ? (
            <>
              {mode === "perItem" ? (
                <p className="my-3 rounded-md bg-v2-surface p-v2-tile-p text-sm text-v2-fg-secondary">
                  {t.perItemNotice}
                </p>
              ) : null}
              <div className={cn(STUDENT_PICK_GRID, mode === "perItem" ? null : "mt-4")}>
                {students.map((student) => {
                  const selected =
                    mode === "shared"
                      ? plan.state.selectedBonusStudentUids.includes(student.uid)
                      : bonusItems.every(({ uid }) => selectedUidsForItem(plan, uid).includes(student.uid));
                  return (
                    <BonusStudentThumb
                      key={student.uid}
                      student={student}
                      plan={plan}
                      selected={selected}
                      onSelect={() => {
                        if (mode === "shared") plan.actions.toggleBonusStudent(student.uid);
                        else plan.actions.setBonusStudentForItems(itemUids, student.uid, !selected);
                      }}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <div className="mt-4">
              <ItemBonusView plan={plan} bonusItems={bonusItems} />
            </div>
          )}
        </div>
      ) : null}
    </ShopSection>
  );
}

function BonusSummary({ plan, bonusItems }: { plan: EventShopPlanContext; bonusItems: BonusItem[] }) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    // Three currencies side by side even on a phone: each card stacks its parts there so the result stays one row.
    <div className="grid grid-cols-3 gap-2">
      {bonusItems.map((item) => {
        const ratios = bonusRatios(plan, item.uid);
        return (
          <div
            key={item.uid}
            className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg bg-v2-surface p-2.5 text-center md:flex-row md:gap-2.5 md:p-3 md:text-left"
          >
            <ResourceThumb
              itemUid={item.uid}
              resourceType={ResourceTypeEnum.Item}
              name={item.name}
              rarity={1}
              size="drop"
              tooltip
            />
            <div className="w-full min-w-0 md:w-auto md:grow">
              <p
                className="truncate text-xs font-semibold text-v2-fg md:text-sm"
                lang={gameNameLang(item.name, language)}
              >
                {item.name}
              </p>
              <p className="flex flex-col items-center tabular-nums md:flex-row md:items-baseline md:gap-1.5">
                <span
                  className={cn(
                    "text-lg font-bold",
                    ratios && ratios.applied === ratios.maximum && ratios.maximum !== "0"
                      ? "text-v2-success"
                      : "text-v2-fg",
                  )}
                >
                  {ratios ? `${ratios.applied}%` : "—"}
                </span>
                <span className="text-xs text-v2-fg-tertiary">{t.maximum(ratios ? `${ratios.maximum}%` : "—")}</span>
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ItemBonusView({ plan, bonusItems }: { plan: EventShopPlanContext; bonusItems: BonusItem[] }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const itemUids = bonusItems.map(({ uid }) => uid);
  return (
    <div className="flex flex-col gap-v2-group-gap">
      <div className="flex flex-wrap gap-v2-block-gap">
        <ToggleChip
          pressed={plan.state.bonusStudentSelectionMode === "shared"}
          onPressedChange={(pressed) => pressed && plan.actions.setBonusStudentSelectionMode("shared", itemUids)}
        >
          {t.shared}
        </ToggleChip>
        <ToggleChip
          pressed={plan.state.bonusStudentSelectionMode === "perItem"}
          onPressedChange={(pressed) => pressed && plan.actions.setBonusStudentSelectionMode("perItem", itemUids)}
        >
          {t.perItem}
        </ToggleChip>
      </div>
      {bonusItems.map((item) => {
        const ratios = bonusRatios(plan, item.uid);
        return (
          <section key={item.uid} aria-label={item.name} className="flex flex-col gap-v2-block-gap">
            <div className="flex min-w-0 items-center gap-2">
              <ResourceThumb
                itemUid={item.uid}
                resourceType={ResourceTypeEnum.Item}
                name={item.name}
                size="sm"
                bare
                tooltip
              />
              <h3
                className="min-w-0 flex-1 truncate text-sm font-medium text-v2-fg"
                lang={gameNameLang(item.name, language)}
              >
                {item.name}
              </h3>
              <p className="shrink-0 text-xs tabular-nums text-v2-fg-tertiary">
                <span className="font-medium text-v2-fg">{t.applied(ratios ? `${ratios.applied}%` : "—")}</span> /{" "}
                {t.maximum(ratios ? `${ratios.maximum}%` : "—")}
              </p>
            </div>
            <BonusRoleRow studentRole="striker" label={t.striker} item={item} plan={plan} />
            <BonusRoleRow studentRole="special" label={t.special} item={item} plan={plan} />
          </section>
        );
      })}
    </div>
  );
}

function BonusRoleRow({
  studentRole,
  label,
  item,
  plan,
}: {
  studentRole: "striker" | "special";
  label: string;
  item: BonusItem;
  plan: EventShopPlanContext;
}) {
  const students = item.rewardBonuses
    .filter(({ student }) => student.role.toLowerCase() === studentRole)
    .sort((a, b) => Number(b.ratio) - Number(a.ratio));
  if (students.length === 0) return null;
  const perItem = plan.state.bonusStudentSelectionMode === "perItem";
  return (
    <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-start">
      <p className="text-xs font-medium text-v2-fg-secondary md:w-20 md:shrink-0 md:pt-1">{label}</p>
      <div className={cn(STUDENT_PICK_GRID, "min-w-0 flex-1")}>
        {students.map(({ student, ratio }) => (
          <div key={student.uid} className="min-w-0">
            <BonusStudentThumb
              student={student}
              plan={plan}
              selected={selectedUidsForItem(plan, item.uid).includes(student.uid)}
              onSelect={() =>
                perItem
                  ? plan.actions.toggleBonusStudentForItem(item.uid, student.uid)
                  : plan.actions.toggleBonusStudent(student.uid)
              }
            />
            <p className="mt-0.5 text-center text-[0.625rem] leading-none font-semibold tabular-nums text-v2-fg-tertiary">
              {new Decimal(ratio).mul(100).toFixed(0)}%
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function BonusStudentThumb({
  student,
  plan,
  selected,
  onSelect,
}: {
  student: BonusStudent;
  plan: EventShopPlanContext;
  selected: boolean;
  onSelect: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const recruited = plan.recruitedStudentUids.includes(student.uid);
  const { name, variant } = splitVisibleStudentName(student.name);
  return (
    <StudentThumb
      studentUid={student.uid}
      name={name}
      variant={variant}
      nameLanguage={gameNameLang(student.name, language)}
      recruitmentLabel={recruited ? t.recruited : ""}
      isNew={false}
      favorite={{ visible: false, icon: "unfavorited", countText: null, accessibleName: t.favorite }}
      onSelect={onSelect}
      selected={selected}
      selectedIndicatorPosition="mobile-bottom-left"
      selectedIndicatorSize="small"
      fluid
      captionPlacement="overlay"
      hideOverlayCaptionOnMobile
      grayscaleWhenUnselected
      showRecruitmentLabel={recruited}
    />
  );
}

function bonusRatios(plan: EventShopPlanContext, itemUid: string) {
  const summary = plan.bonusSummary?.find(({ uid }) => uid === itemUid);
  if (!summary) return null;
  return {
    applied: percent(summary.appliedStrikerRatio.plus(summary.appliedSpecialRatio)),
    maximum: percent(summary.maxStrikerRatio.plus(summary.maxSpecialRatio)),
  };
}

function bonusStudents(items: BonusItem[]) {
  const students = new Map<string, BonusStudent>();
  for (const bonus of items) {
    for (const { student } of bonus.rewardBonuses) students.set(student.uid, student);
  }
  return [...students.values()];
}

function selectedUidsForItem(plan: EventShopPlanContext, itemUid: string) {
  return plan.state.bonusStudentSelectionMode === "shared"
    ? plan.state.selectedBonusStudentUids
    : (plan.state.selectedBonusStudentUidsByItem[itemUid] ?? plan.state.selectedBonusStudentUids);
}
