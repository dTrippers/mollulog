import { type CSSProperties, type ReactNode, useId } from "react";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { type RaidRecordSnapshotField, type RaidRecordUnit, raidRecordFieldName } from "~/domain/raid-record";
import { STUDENT_GROWTH_EDIT_RANGES } from "~/domain/student-growth-edit";
import { defineMessages } from "~/lib/messages";
import type { SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { useNumberInputFlowNavigation } from "../../primitives/use-number-input-flow-navigation";
import { GrowthValueInput } from "../students/GrowthValueInput";
import { RoundStudentImage } from "../students/RoundStudentImage";
import { getTierMeaning, TierFace, TierInput } from "../students/TierInput";
import { formatRaidStudentName, isRaidGrowthFieldApplicable, type RaidPartyStudent } from "./raid-party-student";
import { changedRaidFormFields, type RaidFormUnit, setRaidFormUnitValue } from "./raid-record-form-state";

type GrowthCell = { field: RaidRecordSnapshotField; label: Record<SiteLanguage, string> };
type GrowthGroupKey = "basic" | "skill" | "equipment" | "gear" | "ability";
type GrowthGroup = {
  key: GrowthGroupKey;
  label: Record<SiteLanguage, string>;
  labelHidden?: boolean;
  cells: GrowthCell[];
};

// The groups and column names of the 학생 성장 플래너 table, without 인연, which a guide does not record.
const GROUPS: GrowthGroup[] = [
  {
    key: "basic",
    label: { ko: "기본 정보", en: "Basics" },
    cells: [
      { field: "tier", label: { ko: "성급", en: "Star" } },
      { field: "level", label: { ko: "Lv", en: "Lv" } },
      { field: "weaponLevel", label: { ko: "고유무기", en: "Wpn" } },
    ],
  },
  {
    key: "skill",
    label: { ko: "스킬", en: "Skills" },
    cells: [
      { field: "skillEx", label: { ko: "EX", en: "EX" } },
      { field: "skillNormal", label: { ko: "기본", en: "Basic" } },
      { field: "skillEnhanced", label: { ko: "강화", en: "Enh." } },
      { field: "skillSub", label: { ko: "서브", en: "Sub" } },
    ],
  },
  {
    key: "equipment",
    label: { ko: "장비 티어", en: "Equipment Tier" },
    cells: [
      { field: "equip1", label: { ko: "1", en: "1" } },
      { field: "equip2", label: { ko: "2", en: "2" } },
      { field: "equip3", label: { ko: "3", en: "3" } },
    ],
  },
  {
    key: "gear",
    label: { ko: "애용품", en: "Unique Item" },
    labelHidden: true,
    cells: [{ field: "equipSpecial", label: { ko: "애용품", en: "Unique Item" } }],
  },
  {
    key: "ability",
    label: { ko: "능력 개방", en: "Talent Unlock" },
    cells: [
      { field: "abilityHp", label: { ko: "체력", en: "HP" } },
      { field: "abilityAtk", label: { ko: "공격력", en: "ATK" } },
      { field: "abilityHeal", label: { ko: "치유력", en: "Heal" } },
    ],
  },
];

const messages = defineMessages({
  ko: {
    caption: (title: string) => `${title} 성장 정보`,
    student: "학생",
    assist: "조력자",
    required: "필수",
    changed: "모집한 학생 정보에서 수정한 값",
    unknownStudent: "알 수 없는 학생",
    none: "없음",
    tierLabel: (name: string) => `${name} 성급`,
    requiredTierLabel: (name: string) => `${name} 성급 (필수)`,
  },
  en: {
    caption: (title: string) => `${title} growth values`,
    student: "Student",
    assist: "Assist",
    required: "Required",
    changed: "Changed from your Recruited Students values",
    unknownStudent: "Unknown student",
    none: "None",
    tierLabel: (name: string) => `${name} Star Level`,
    requiredTierLabel: (name: string) => `${name} Star Level (required)`,
  },
});

const SKILL_FIELDS: ReadonlySet<RaidRecordSnapshotField> = new Set([
  "skillEx",
  "skillNormal",
  "skillEnhanced",
  "skillSub",
]);

// The planner's cell widths without the step buttons. "Unique Item" is wider than its Korean name.
function cellWidthRem(cell: GrowthCell, language: SiteLanguage): number {
  if (cell.field === "tier") return 3.5;
  return language === "en" && cell.field === "equipSpecial" ? 4.5 : 2.75;
}

function columnsStyle(cells: readonly GrowthCell[], language: SiteLanguage): CSSProperties {
  return { gridTemplateColumns: cells.map((cell) => `${cellWidthRem(cell, language)}rem`).join(" ") };
}

// The student column stays in view while the values scroll sideways. Both cards that hold the table are the surface
// color, so the column covers the values under it with that color.
const stickyColumn = "sticky left-0 z-10 bg-v2-surface";
const segmentClassName = "rounded-none border-0 bg-transparent focus-visible:-outline-offset-2";
// Forced colors drop the fill that marks a changed value, so the cell also gets a dashed outline there.
const changedClassName =
  "bg-v2-accent-subtle forced-colors:outline-2 forced-colors:outline-offset-[-3px] forced-colors:outline-dashed";

type Row = { unit: RaidFormUnit; slot: number; student: RaidPartyStudent | undefined; name: string };

type FrameRow = { key: number; studentUid: string; name: string; nameLanguage?: string; assist: boolean };

// The 학생 성장 플래너 table: one row per student, the values of a group side by side in one box. A box narrower than
// the table scrolls sideways, with the student column kept in view. The editor and the read-only view fill the boxes.
function GrowthTableFrame({
  title,
  rows,
  tierRequired,
  renderGroup,
}: {
  title: string;
  rows: readonly FrameRow[];
  tierRequired: boolean;
  renderGroup: (rowKey: number, group: GrowthGroup) => ReactNode;
}) {
  const headerCell = "text-xs font-semibold text-v2-fg-secondary";
  const language = useSiteLanguage();
  const text = messages[language];
  return (
    <div className="relative w-fit max-w-full min-w-0 overflow-x-auto">
      <table className="w-max border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{text.caption(title)}</caption>
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className={cn(headerCell, stickyColumn, "pr-1 pb-1.5 text-left align-bottom")}>
              {text.student}
            </th>
            {GROUPS.map((group) => (
              <th key={group.key} scope="colgroup" className={cn(headerCell, "h-8 px-1.5 text-left align-bottom")}>
                <span className="block leading-4">
                  {group.labelHidden ? <span className="sr-only">{group.label[language]}</span> : group.label[language]}
                  {group.labelHidden ? <span aria-hidden="true">&nbsp;</span> : null}
                </span>
              </th>
            ))}
          </tr>
          <tr>
            {GROUPS.map((group) => (
              <th key={group.key} scope="colgroup" className="h-7 px-1.5 text-xs font-medium text-v2-fg-tertiary">
                <span className="grid text-center" style={columnsStyle(group.cells, language)}>
                  {group.cells.map((cell) => (
                    <span key={cell.field} className="truncate">
                      {cell.label[language]}
                      {cell.field === "tier" && tierRequired ? (
                        <span aria-hidden="true" className="text-v2-danger">
                          *
                        </span>
                      ) : null}
                    </span>
                  ))}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className={cn(stickyColumn, "py-1.5 pr-1 text-left font-normal sm:w-36 sm:max-w-36")}>
                {/* On a phone the column is the portrait alone, to leave the width to the values: the name is read
                    only by assistive technology, and an assist is an A on the portrait's corner, as the ranking's
                    party cards mark it. */}
                <span className="flex min-w-0 items-center gap-2">
                  <span className="relative shrink-0">
                    <RoundStudentImage studentUid={row.studentUid} size="md" className="sm:size-6" />
                    {row.assist ? (
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -bottom-0.5 rounded-sm bg-v2-accent-solid px-1 text-[0.625rem] leading-3.5 font-bold text-v2-on-accent-solid sm:hidden"
                      >
                        A
                      </span>
                    ) : null}
                  </span>
                  <span className="sr-only sm:not-sr-only sm:min-w-0">
                    <span lang={row.nameLanguage} className="block truncate text-sm font-semibold text-v2-fg">
                      {row.name}
                    </span>
                  </span>
                  {row.assist ? (
                    <span className="sr-only shrink-0 items-center rounded bg-v2-inset text-[0.6875rem] font-semibold text-v2-fg-secondary sm:not-sr-only sm:inline-flex sm:min-h-[1.125rem] sm:px-1.5">
                      {text.assist}
                    </span>
                  ) : null}
                </span>
              </th>
              {GROUPS.map((group) => (
                <td key={group.key} className="px-1.5 py-1.5">
                  {renderGroup(row.key, group)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The growth values of a party's students, editable. 성급 can be required, as a guide asks.
export function PartyGrowthTable({
  slots,
  title,
  studentsByUid,
  tierRequired = false,
  missingTier = false,
  onChange,
}: {
  slots: readonly (RaidFormUnit | null)[];
  title: string;
  studentsByUid: ReadonlyMap<string, RaidPartyStudent>;
  // 성급 must be filled, as a guide asks; the other values may stay empty.
  tierRequired?: boolean;
  // A save was refused because a student of this party has no 성급.
  missingTier?: boolean;
  onChange: (slot: number, unit: RaidFormUnit) => void;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const { getInputProps } = useNumberInputFlowNavigation();
  const changedLegendId = useId();
  const rows: Row[] = slots.flatMap((unit, slot) => {
    if (!unit) return [];
    const student = studentsByUid.get(unit.studentUid);
    const name = student ? formatRaidStudentName(student.name, language) : text.unknownStudent;
    return [{ unit, slot, student, name }];
  });
  const rowsBySlot = new Map(rows.map((row) => [row.slot, row]));
  const anyChanged = rows.some(({ unit }) => changedRaidFormFields(unit).size > 0);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <GrowthTableFrame
        title={title}
        rows={rows.map((row) => ({
          key: row.slot,
          studentUid: row.unit.studentUid,
          name: row.name,
          nameLanguage: row.student?.nameLanguage,
          assist: row.unit.assist,
        }))}
        tierRequired={tierRequired}
        renderGroup={(slot, group) => {
          const row = rowsBySlot.get(slot);
          if (!row) return null;
          return (
            <GrowthFieldBox
              group={group}
              row={row}
              tierRequired={tierRequired}
              missingTier={missingTier}
              changedLegendId={changedLegendId}
              flowProps={getInputProps}
              onChange={(field, value) => onChange(row.slot, setRaidFormUnitValue(row.unit, field, value))}
            />
          );
        }}
      />
      {tierRequired || anyChanged ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-v2-fg-tertiary">
          {tierRequired ? (
            <span>
              <span aria-hidden="true" className="text-v2-danger">
                *
              </span>{" "}
              {text.required}
            </span>
          ) : null}
          {anyChanged ? (
            <span className="flex items-center gap-1">
              <span aria-hidden="true" className={cn("size-3.5 rounded-sm", changedClassName)} />
              <span id={changedLegendId}>{text.changed}</span>
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

type ReadOnlyUnit = Pick<RaidRecordUnit, "slot" | "studentUid" | "assist" | "snapshot">;

// The growth values of a saved party's students, in the same table as the editor. A box is a fill rather than an
// input's outline, so it does not read as editable.
export function PartyGrowthReadOnlyTable({
  units,
  title,
  studentsByUid,
}: {
  units: readonly ReadOnlyUnit[];
  title: string;
  studentsByUid: ReadonlyMap<string, Pick<RaidPartyStudent, "name" | "nameLanguage" | "exSkillMaxLevel">>;
}) {
  const language = useSiteLanguage();
  const unitsBySlot = new Map(units.map((unit) => [unit.slot, unit]));
  const nameOf = (uid: string) => {
    const student = studentsByUid.get(uid);
    return student ? formatRaidStudentName(student.name, language) : messages[language].unknownStudent;
  };
  return (
    <GrowthTableFrame
      title={title}
      rows={units.map((unit) => ({
        key: unit.slot,
        studentUid: unit.studentUid,
        name: nameOf(unit.studentUid),
        nameLanguage: studentsByUid.get(unit.studentUid)?.nameLanguage,
        assist: unit.assist,
      }))}
      tierRequired={false}
      renderGroup={(slot, group) => {
        const unit = unitsBySlot.get(slot);
        if (!unit) return null;
        return (
          <span className="grid rounded-md bg-v2-inset" style={columnsStyle(group.cells, language)}>
            {group.cells.map((cell) => (
              <span
                key={cell.field}
                className="flex h-7 min-w-0 items-center justify-center text-sm text-v2-fg tabular-nums"
              >
                <GrowthValueText
                  field={cell.field}
                  value={unit.snapshot[cell.field]}
                  exSkillMaxLevel={studentsByUid.get(unit.studentUid)?.exSkillMaxLevel}
                />
              </span>
            ))}
          </span>
        );
      }}
    />
  );
}

function GrowthValueText({
  field,
  value,
  exSkillMaxLevel,
}: {
  field: RaidRecordSnapshotField;
  value: number | undefined;
  exSkillMaxLevel?: number | null;
}) {
  const language = useSiteLanguage();
  if (value === undefined) {
    return (
      <span className="text-v2-fg-tertiary">
        <span aria-hidden="true">–</span>
        <span className="sr-only">{messages[language].none}</span>
      </span>
    );
  }
  if (field === "tier") {
    return (
      <>
        <span aria-hidden="true">
          <TierFace tier={value} />
        </span>
        <span className="sr-only">{getTierMeaning(value, language)}</span>
      </>
    );
  }
  // A skill at its highest level reads "MAX", as the editor shows it.
  if (
    SKILL_FIELDS.has(field) &&
    value === (field === "skillEx" ? exSkillMaxLevel : STUDENT_GROWTH_EDIT_RANGES[field].max)
  )
    return "MAX";
  return value;
}

function GrowthFieldBox({
  group,
  row,
  tierRequired,
  missingTier,
  changedLegendId,
  flowProps,
  onChange,
}: {
  group: GrowthGroup;
  row: Row;
  tierRequired: boolean;
  missingTier: boolean;
  changedLegendId: string;
  flowProps: ReturnType<typeof useNumberInputFlowNavigation>["getInputProps"];
  onChange: (field: RaidRecordSnapshotField, value: number | null) => void;
}) {
  const language = useSiteLanguage();
  const text = messages[language];
  const changed = changedRaidFormFields(row.unit);
  return (
    <fieldset
      aria-label={`${row.name} ${group.label[language]}`}
      className="m-0 grid min-w-0 divide-x divide-v2-control-border overflow-hidden rounded-md border border-v2-control-border bg-v2-surface p-0"
      style={columnsStyle(group.cells, language)}
    >
      {group.cells.map((cell) => {
        const value = row.unit.snapshot[cell.field] ?? null;
        const range = STUDENT_GROWTH_EDIT_RANGES[cell.field];
        const isChanged = changed.has(cell.field);
        const describedBy = isChanged ? changedLegendId : undefined;
        // A stored value that the tier no longer allows stays editable, so it can be corrected.
        const editable = isRaidGrowthFieldApplicable(cell.field, row.student, row.unit.snapshot.tier) || value !== null;
        if (cell.field === "tier") {
          return (
            <div key={cell.field} className={cn("min-w-0", isChanged && changedClassName)}>
              <TierInput
                label={tierRequired ? text.requiredTierLabel(row.name) : text.tierLabel(row.name)}
                value={value}
                initialTier={row.student?.initialTier ?? 1}
                min={range.min}
                max={range.max}
                compact
                describedBy={describedBy}
                flowProps={flowProps()}
                onChange={(tier) => onChange("tier", tier)}
                // An empty 성급 asks to be filled; after a refused save it shows as the error.
                className={cn(
                  segmentClassName,
                  tierRequired && value === null && (missingTier ? "bg-v2-danger-subtle" : "bg-v2-warning-subtle"),
                )}
              />
            </div>
          );
        }
        const max = cell.field === "skillEx" ? row.student?.exSkillMaxLevel : range.max;
        if (max == null && value !== null) {
          return (
            <span key={cell.field} className="flex h-7 items-center justify-center tabular-nums">
              {value}
            </span>
          );
        }
        if (!editable || max == null) {
          return <span key={cell.field} aria-hidden="true" className="block h-7 bg-v2-inset" />;
        }
        return (
          <div key={cell.field} className={cn("min-w-0", isChanged && changedClassName)}>
            <GrowthValueInput
              label={`${row.name} ${raidRecordFieldName(cell.field, language)}`}
              value={value}
              min={range.min}
              max={max}
              showSteps={false}
              flowProps={flowProps()}
              describedBy={describedBy}
              onChange={(next) => onChange(cell.field, next)}
              // A skill at its highest level reads "MAX", as the planner shows it.
              maxText={SKILL_FIELDS.has(cell.field) ? "MAX" : undefined}
            />
          </div>
        );
      })}
    </fieldset>
  );
}
