import { ArchiveBoxIcon } from "@heroicons/react/24/outline";
import { type CSSProperties, Fragment, useEffect, useMemo, useState } from "react";
import { Form, useNavigation } from "react-router";
import { StudentThumb } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import { TierInput } from "~/components/v2/features/students/TierInput";
import { useV2Page } from "~/components/v2/layout/V2Page";
import { NumberInput } from "~/components/v2/primitives/NumberInput";
import { SectionTabs } from "~/components/v2/primitives/SectionTabs";
import { ToggleChip } from "~/components/v2/primitives/ToggleChip";
import {
  type NumberInputFlowNavigationInputProps,
  useNumberInputFlowNavigation,
} from "~/components/v2/primitives/use-number-input-flow-navigation";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import type {
  StudentStateDraftCurrentValue,
  StudentStateDraftTargetValue,
  StudentStateDraftValue,
} from "~/domain/student-state";
import {
  isStudentStateCurrentChanged,
  isStudentStateCurrentFieldUpdateTarget,
  isStudentStateDraftFieldProvided,
  isStudentStateTargetChanged,
  isStudentStateTargetFieldUpdateTarget,
  mergeStudentStateDraftValueForUpdate,
  type StudentStateComparisonField,
  type StudentStateCurrentComparisonValue,
  type StudentStateTargetComparisonValue,
  setStudentStateDraftFieldPresence,
  studentStateComparisonFields,
  studentStateCurrentFields,
  studentStateTargetFields,
} from "~/domain/student-state";
import { studentStateMessage } from "~/domain/student-state-messages";
import { defineMessages } from "~/lib/messages";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { cn } from "~/lib/utils";
import { formatVisibleName } from "~/models/student-name";
import type { SyncDraft } from "~/models/sync-draft";
import { ConnectStateMessage } from "../connect._components/ConnectStateMessage";
import { parseConfidence } from "../connect._components/sync-draft-labels";
import {
  DraftApplyBar,
  ReviewLegend,
  ReviewWarningMark,
  reviewChangedClassName,
  SelectionCheckbox,
  type SyncDraftDisplayMetadata,
  type SyncDraftReviewActionData,
  TierFace,
} from "./review-shared";

export type StudentStateCurrentValues = Record<string, StudentStateStoredValue>;

export type StudentStateStoredValue = {
  current: StudentStateStoredCurrentValue;
  target: StudentStateStoredTargetValue;
};

export type StudentStateStoredCurrentValue = StudentStateCurrentComparisonValue;

export type StudentStateStoredTargetValue = StudentStateTargetComparisonValue;

export type StudentStateProposedValues = Record<string, { value: StudentStateDraftValue | null; error: string | null }>;

type Section = "current" | "target";
type ReviewFilter = "all" | "changed" | "review";

/** A recognition confidence below this needs a second look (the scanner's review uses the same line). */
const LOW_CONFIDENCE_THRESHOLD = 0.7;

type StudentStateDraftReviewProps = {
  draft: SyncDraft;
  metadataByKey: Record<string, SyncDraftDisplayMetadata>;
  currentValues: StudentStateCurrentValues;
  proposedValues: StudentStateProposedValues;
  writeMode: "legacy" | "nullable";
  actionData?: SyncDraftReviewActionData;
};

type ReviewRow = {
  entry: SyncDraft["entries"][number];
  metadata: SyncDraftDisplayMetadata;
  currentValue: StudentStateStoredValue;
  proposed: StudentStateProposedValues[string];
  draftValue: StudentStateDraftValue | null;
  confidence: number | null;
  currentIsUpdate: boolean;
  targetIsUpdate: boolean;
  submittedCurrent: StudentStateDraftValue["current"];
  submittedTarget: StudentStateDraftValue["target"];
  hasGear: boolean;
  initialTier: number;
};

type NumberInputFlow = ReturnType<typeof useNumberInputFlowNavigation>;

const currentFields = studentStateCurrentFields;
const targetFields = studentStateTargetFields;

export function getStudentStateDraftReviewChanges(
  draftValue: StudentStateDraftValue | null,
  currentValue: StudentStateStoredValue,
  options: { initialTier: number; hasGear: boolean },
  writeMode: "legacy" | "nullable",
  visibleFields = getVisibleComparisonFields(options.hasGear),
): {
  currentIsUpdate: boolean;
  targetIsUpdate: boolean;
  submittedCurrent: StudentStateDraftValue["current"];
  submittedTarget: StudentStateDraftValue["target"];
} {
  const currentIsUpdate =
    draftValue?.current != null &&
    (writeMode === "nullable" || !isMinimumCurrentDraftValue(draftValue.current, visibleFields, options.initialTier)) &&
    isStudentStateCurrentChanged(draftValue.current, currentValue.current, options, writeMode);
  const targetIsUpdate = isStudentStateTargetChanged(
    draftValue?.target ?? null,
    currentValue.target,
    options,
    writeMode,
  );
  const mergedValue = draftValue
    ? mergeStudentStateDraftValueForUpdate(draftValue, currentValue, options, writeMode)
    : null;
  return {
    currentIsUpdate,
    targetIsUpdate,
    submittedCurrent: currentIsUpdate ? (mergedValue?.current ?? null) : null,
    submittedTarget: targetIsUpdate ? (mergedValue?.target ?? null) : null,
  };
}

function getVisibleComparisonFields(hasGear: boolean): readonly StudentStateComparisonField[] {
  return studentStateComparisonFields.filter((field) => hasGear || !field.gearOnly);
}

function isMinimumCurrentDraftValue(
  value: StudentStateDraftCurrentValue,
  fields: readonly StudentStateComparisonField[],
  initialTier: number,
): boolean {
  return fields.every((field) => {
    const key = field.currentKey;
    if (!key) return true;
    const currentValue = value[key];
    const minimumValue = key === "tier" ? initialTier : field.min;
    return currentValue == null || currentValue <= minimumValue;
  });
}

type FieldKey = keyof StudentStateStoredCurrentValue;
type GroupKey = "basic" | "skill" | "equipment" | "ability";

// The review groups in column order. A field is found by its current key, which every comparison field has.
type ReviewGroup = {
  key?: GroupKey;
  fields: readonly { currentKey: FieldKey; width: string; englishWidth?: string }[];
};

const REVIEW_GROUPS: readonly ReviewGroup[] = [
  { fields: [{ currentKey: "tier", width: "3.75rem" }] },
  {
    key: "basic",
    fields: [
      { currentKey: "level", width: "2.75rem" },
      { currentKey: "weaponLevel", width: "3.25rem" },
      { currentKey: "bond", width: "2.75rem" },
    ],
  },
  {
    key: "skill",
    fields: [
      { currentKey: "skillEx", width: "2.5rem" },
      { currentKey: "skillNormal", width: "2.5rem" },
      { currentKey: "skillEnhanced", width: "2.5rem" },
      { currentKey: "skillSub", width: "2.5rem" },
    ],
  },
  {
    key: "equipment",
    fields: [
      { currentKey: "equip1", width: "2.75rem" },
      { currentKey: "equip2", width: "2.75rem" },
      { currentKey: "equip3", width: "2.75rem" },
    ],
  },
  { fields: [{ currentKey: "equipSpecial", width: "3.25rem", englishWidth: "4.75rem" }] },
  {
    key: "ability",
    fields: [
      { currentKey: "abilityHp", width: "2.75rem" },
      { currentKey: "abilityAtk", width: "3.25rem" },
      { currentKey: "abilityHeal", width: "3.25rem" },
    ],
  },
];

const count = (value: number, language: SiteLanguage) => value.toLocaleString(NUMBER_LOCALES[language]);
const englishCount = (value: number, one: string, other: string) =>
  `${count(value, "en")} ${value === 1 ? one : other}`;

const messages = defineMessages({
  ko: {
    groups: { basic: "기본 정보", skill: "스킬", equipment: "장비 티어", ability: "능력 해방" },
    columns: {
      tier: "성급",
      level: "Lv",
      weaponLevel: "고유무기",
      bond: "인연",
      skillEx: "EX",
      skillNormal: "기본",
      skillEnhanced: "강화",
      skillSub: "서브",
      equip1: "1",
      equip2: "2",
      equip3: "3",
      equipSpecial: "애용품",
      abilityHp: "HP",
      abilityAtk: "공격력",
      abilityHeal: "치유력",
    },
    fieldNames: {
      tier: "성급",
      level: "학생 Lv",
      weaponLevel: "고유무기 Lv",
      bond: "인연 랭크",
      skillEx: "EX 스킬",
      skillNormal: "기본 스킬",
      skillEnhanced: "강화 스킬",
      skillSub: "서브 스킬",
      equip1: "장비1",
      equip2: "장비2",
      equip3: "장비3",
      equipSpecial: "애용품",
      abilityHp: "HP 해방",
      abilityAtk: "공격력 해방",
      abilityHeal: "치유력 해방",
    },
    decreased: {
      tier: "성급이 지금 값보다 낮아져요.",
      level: "Lv가 지금 값보다 낮아져요.",
      weaponLevel: "고유무기 Lv가 지금 값보다 낮아져요.",
      bond: "인연 랭크가 지금 값보다 낮아져요.",
      skillEx: "EX 스킬이 지금 값보다 낮아져요.",
      skillNormal: "기본 스킬이 지금 값보다 낮아져요.",
      skillEnhanced: "강화 스킬이 지금 값보다 낮아져요.",
      skillSub: "서브 스킬이 지금 값보다 낮아져요.",
      equip1: "장비 1 티어가 지금 값보다 낮아져요.",
      equip2: "장비 2 티어가 지금 값보다 낮아져요.",
      equip3: "장비 3 티어가 지금 값보다 낮아져요.",
      equipSpecial: "애용품이 지금 값보다 낮아져요.",
      abilityHp: "HP 해방이 지금 값보다 낮아져요.",
      abilityAtk: "공격력 해방이 지금 값보다 낮아져요.",
      abilityHeal: "치유력 해방이 지금 값보다 낮아져요.",
    },
    inputLabel: (student: string, target: boolean, field: string) => `${student} ${target ? "목표 " : ""}${field}`,
    lowConfidence: "인식 신뢰도가 낮아요.",
    unreadable: "가져온 학생 데이터를 읽을 수 없어요",
    tabCurrent: (value: number) => `학생 현재 상태 ${count(value, "ko")}`,
    tabTarget: (value: number) => `육성 목표 ${count(value, "ko")}`,
    tabsLabel: "가져온 데이터 종류",
    filtersLabel: "검토 필터",
    all: (value: number) => `전체 ${count(value, "ko")}`,
    changedOnly: (value: number) => `바뀌는 학생만 ${count(value, "ko")}`,
    needsReview: (value: number) => `확인 필요 ${count(value, "ko")}`,
    arrowKeys: "화살표 키로 입력칸 사이를 이동할 수 있어요.",
    nothingToReview: "검토할 항목이 없어요",
    nothingChanges: "바뀌는 값이 없어요",
    selectAll: "보이는 학생 모두 선택",
    student: "학생",
    changeColumn: "변화",
    applyStudent: (name: string) => `${name} 반영`,
    rowChanges: (value: number) => `${count(value, "ko")}개`,
    cardChanges: (value: number) => `${count(value, "ko")}개 변화`,
    currentValue: "지금 값 ",
    summary: (students: number, values: number) =>
      `학생 ${count(students, "ko")}명 · 바뀌는 값 ${count(values, "ko")}개`,
    discardNote: (unselected: number) =>
      unselected > 0
        ? `선택하지 않은 학생 ${count(unselected, "ko")}명의 값은 반영되지 않고 삭제돼요.`
        : "선택하지 않은 학생의 값은 반영되지 않고 삭제돼요.",
  },
  en: {
    groups: { basic: "Basics", skill: "Skills", equipment: "Equipment Tier", ability: "Talent Unlock" },
    columns: {
      tier: "Star",
      level: "Lv",
      weaponLevel: "Wpn",
      bond: "Rank",
      skillEx: "EX",
      skillNormal: "Basic",
      skillEnhanced: "Enh.",
      skillSub: "Sub",
      equip1: "1",
      equip2: "2",
      equip3: "3",
      equipSpecial: "Unique Item",
      abilityHp: "HP",
      abilityAtk: "ATK",
      abilityHeal: "Heal",
    },
    fieldNames: {
      tier: "Star Level",
      level: "Level",
      weaponLevel: "Exclusive Weapon Level",
      bond: "Relationship Rank",
      skillEx: "EX Skill",
      skillNormal: "Basic Skill",
      skillEnhanced: "Enhanced Skill",
      skillSub: "Sub Skill",
      equip1: "Equipment Slot 1 Tier",
      equip2: "Equipment Slot 2 Tier",
      equip3: "Equipment Slot 3 Tier",
      equipSpecial: "Unique Item",
      abilityHp: "Talent Unlock Max HP",
      abilityAtk: "Talent Unlock ATK",
      abilityHeal: "Talent Unlock Healing",
    },
    decreased: {
      tier: "Star Level is lower than the current value.",
      level: "Level is lower than the current value.",
      weaponLevel: "Exclusive Weapon Level is lower than the current value.",
      bond: "Relationship Rank is lower than the current value.",
      skillEx: "EX Skill is lower than the current value.",
      skillNormal: "Basic Skill is lower than the current value.",
      skillEnhanced: "Enhanced Skill is lower than the current value.",
      skillSub: "Sub Skill is lower than the current value.",
      equip1: "Equipment Slot 1 Tier is lower than the current value.",
      equip2: "Equipment Slot 2 Tier is lower than the current value.",
      equip3: "Equipment Slot 3 Tier is lower than the current value.",
      equipSpecial: "Unique Item is lower than the current value.",
      abilityHp: "Talent Unlock Max HP is lower than the current value.",
      abilityAtk: "Talent Unlock ATK is lower than the current value.",
      abilityHeal: "Talent Unlock Healing is lower than the current value.",
    },
    inputLabel: (student: string, target: boolean, field: string) => `${student} ${target ? "Target " : ""}${field}`,
    lowConfidence: "Recognition confidence is low.",
    unreadable: "Couldn't read the imported student data.",
    tabCurrent: (value: number) => `Current State ${count(value, "en")}`,
    tabTarget: (value: number) => `Growth Goals ${count(value, "en")}`,
    tabsLabel: "Imported data type",
    filtersLabel: "Review filters",
    all: (value: number) => `All ${count(value, "en")}`,
    changedOnly: (value: number) => `Changed Students ${count(value, "en")}`,
    needsReview: (value: number) => `Needs Review ${count(value, "en")}`,
    arrowKeys: "Use the arrow keys to move between fields.",
    nothingToReview: "Nothing to review",
    nothingChanges: "No values will change",
    selectAll: "Select all shown students",
    student: "Student",
    changeColumn: "Changes",
    applyStudent: (name: string) => `Apply ${name}`,
    rowChanges: (value: number) => count(value, "en"),
    cardChanges: (value: number) => englishCount(value, "change", "changes"),
    currentValue: "Current value ",
    summary: (students: number, values: number) =>
      `${englishCount(students, "student", "students")} · ${englishCount(values, "change", "changes")}`,
    discardNote: (unselected: number) =>
      unselected > 0
        ? `Values for ${englishCount(unselected, "unselected student", "unselected students")} won't be applied and will be discarded.`
        : "Values for unselected students won't be applied and will be discarded.",
  },
});

function findComparisonField(currentKey: keyof StudentStateStoredCurrentValue): StudentStateComparisonField {
  const field = studentStateComparisonFields.find((candidate) => candidate.currentKey === currentKey);
  if (!field) throw new Error(`Unknown student state field: ${currentKey}`);
  return field;
}

function getSectionKey(field: StudentStateComparisonField, section: Section): string | undefined {
  return section === "current" ? field.currentKey : field.targetKey;
}

function getStoredNumber(value: object | null | undefined, key: string | undefined): number | null {
  if (!value || !key) return null;
  const entry = (value as Record<string, unknown>)[key];
  return typeof entry === "number" ? entry : null;
}

function isFieldUpdateTarget(
  row: ReviewRow,
  section: Section,
  field: StudentStateComparisonField,
  writeMode: "legacy" | "nullable",
): boolean {
  const isUpdate = section === "current" ? row.currentIsUpdate : row.targetIsUpdate;
  const draftSection = row.draftValue?.[section];
  if (!isUpdate || !draftSection) return false;
  if (section === "current") {
    return field.currentKey
      ? isStudentStateCurrentFieldUpdateTarget(
          field.currentKey,
          draftSection as StudentStateDraftCurrentValue,
          row.currentValue.current,
          { initialTier: row.initialTier, hasGear: row.hasGear },
          writeMode,
        )
      : false;
  }
  return field.targetKey
    ? isStudentStateTargetFieldUpdateTarget(
        field.targetKey,
        draftSection as StudentStateDraftTargetValue,
        row.currentValue.target,
        { initialTier: row.initialTier, hasGear: row.hasGear },
        writeMode,
      )
    : false;
}

type FieldState = {
  field: StudentStateComparisonField;
  group: ReviewGroup["fields"][number];
  key: string | undefined;
  visible: boolean;
  imported: number | null;
  stored: number | null;
  changed: boolean;
  decreased: boolean;
};

function getFieldStates(row: ReviewRow, section: Section, writeMode: "legacy" | "nullable"): FieldState[] {
  return REVIEW_GROUPS.flatMap((group) =>
    group.fields.map((groupField) => {
      const field = findComparisonField(groupField.currentKey);
      const key = getSectionKey(field, section);
      const visible = key != null && (row.hasGear || !field.gearOnly);
      const imported = visible ? getStoredNumber(row.draftValue?.[section], key) : null;
      const stored = visible ? getStoredNumber(row.currentValue[section], key) : null;
      const changed = visible && isFieldUpdateTarget(row, section, field, writeMode);
      return {
        field,
        group: groupField,
        key,
        visible,
        imported,
        stored,
        changed,
        decreased: changed && imported != null && stored != null && imported < stored,
      };
    }),
  );
}

function getWarningReasons(
  row: ReviewRow,
  section: Section,
  writeMode: "legacy" | "nullable",
  language: SiteLanguage,
): string[] {
  const reasons: string[] = [];
  if (row.confidence !== null && row.confidence < LOW_CONFIDENCE_THRESHOLD) {
    reasons.push(messages[language].lowConfidence);
  }
  for (const state of getFieldStates(row, section, writeMode)) {
    if (state.decreased) reasons.push(messages[language].decreased[state.group.currentKey]);
  }
  return reasons;
}

export default function StudentStateDraftReview({
  draft,
  metadataByKey,
  currentValues,
  proposedValues,
  writeMode,
  actionData,
}: StudentStateDraftReviewProps) {
  const { stacked } = useV2Page();
  const language = useSiteLanguage();
  const t = messages[language];
  const flow = useNumberInputFlowNavigation();
  const formId = "student-state-draft-review-form";
  const initialDraftValues = useMemo(
    () => Object.fromEntries(Object.entries(proposedValues).map(([uid, proposed]) => [uid, proposed.value])),
    [proposedValues],
  );
  const [draftValues, setDraftValues] = useState(initialDraftValues);
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(new Set());
  const [section, setSection] = useState<Section>("current");
  const [filter, setFilter] = useState<ReviewFilter>("changed");
  const navigation = useNavigation();
  const submitting = navigation.state === "submitting";

  useEffect(() => {
    setDraftValues(initialDraftValues);
    setDeselected(new Set());
  }, [initialDraftValues]);

  const rows: ReviewRow[] = draft.entries.flatMap((entry) => {
    const metadata = metadataByKey[entry.entryKey];
    if (!metadata) return [];
    const proposed = proposedValues[entry.uid] ?? { value: null, error: t.unreadable };
    const draftValue = draftValues[entry.uid] ?? proposed.value;
    const currentValue = currentValues[entry.entryKey] ?? emptyStoredValue();
    const initialTier = metadata.initialTier ?? 1;
    const hasGear = metadata.hasGear ?? true;
    const changes = getStudentStateDraftReviewChanges(
      draftValue,
      currentValue,
      { initialTier, hasGear },
      writeMode,
      getVisibleComparisonFields(hasGear),
    );
    return [
      {
        entry,
        metadata,
        currentValue,
        proposed,
        draftValue,
        confidence: parseConfidence(entry.meta),
        hasGear,
        initialTier,
        ...changes,
      },
    ];
  });

  const hasSection = (row: ReviewRow, target: Section) =>
    row.proposed.error != null || row.draftValue?.[target] != null;
  const sections = (["current", "target"] as const).filter((target) =>
    rows.some((row) => row.draftValue?.[target] != null),
  );
  const activeSection: Section = sections.includes(section) ? section : (sections[0] ?? "current");
  const tabRows = rows.filter((row) => hasSection(row, activeSection));
  const isChangedIn = (row: ReviewRow, target: Section) =>
    target === "current" ? row.currentIsUpdate : row.targetIsUpdate;
  const needsReview = (row: ReviewRow) =>
    row.proposed.error != null || getWarningReasons(row, activeSection, writeMode, language).length > 0;
  const counts = {
    all: tabRows.length,
    changed: tabRows.filter((row) => row.proposed.error != null || isChangedIn(row, activeSection)).length,
    review: tabRows.filter(needsReview).length,
  };
  const visibleRows = tabRows.filter((row) =>
    filter === "all"
      ? true
      : filter === "changed"
        ? row.proposed.error != null || isChangedIn(row, activeSection)
        : needsReview(row),
  );

  const isSelectable = (row: ReviewRow) => row.proposed.error == null && (row.currentIsUpdate || row.targetIsUpdate);
  const selectedRows = rows.filter((row) => isSelectable(row) && !deselected.has(row.entry.entryKey));
  const unselectedCount = rows.filter((row) => isSelectable(row) && deselected.has(row.entry.entryKey)).length;
  const changedValueCount = selectedRows.reduce(
    (total, row) =>
      total +
      getFieldStates(row, "current", writeMode).filter((state) => state.changed).length +
      getFieldStates(row, "target", writeMode).filter((state) => state.changed).length,
    0,
  );
  const visibleSelectable = visibleRows.filter(isSelectable);
  const selectedVisibleCount = visibleSelectable.filter((row) => !deselected.has(row.entry.entryKey)).length;
  const allVisibleSelected = visibleSelectable.length > 0 && selectedVisibleCount === visibleSelectable.length;

  const toggleRow = (entryKey: string, selected: boolean) =>
    setDeselected((current) => {
      const next = new Set(current);
      if (selected) next.delete(entryKey);
      else next.add(entryKey);
      return next;
    });
  const toggleVisible = (selected: boolean) =>
    setDeselected((current) => {
      const next = new Set(current);
      for (const row of visibleSelectable) {
        if (selected) next.delete(row.entry.entryKey);
        else next.add(row.entry.entryKey);
      }
      return next;
    });

  const updateValue = (entryUid: string, target: Section, field: string, value: number | null) => {
    setDraftValues((values) => {
      const draftValue = values[entryUid];
      const draftSection = draftValue?.[target];
      if (!draftValue || !draftSection) return values;
      const providedCurrent = currentFields
        .filter(({ key }) => isStudentStateDraftFieldProvided(draftValue, "current", key))
        .map(({ key }) => key as string);
      const providedTarget = targetFields
        .filter(({ key }) => isStudentStateDraftFieldProvided(draftValue, "target", key))
        .map(({ key }) => key as string);
      return {
        ...values,
        [entryUid]: setStudentStateDraftFieldPresence(
          { ...draftValue, [target]: { ...draftSection, [field]: value } } as StudentStateDraftValue,
          {
            current: target === "current" ? [...providedCurrent, field] : providedCurrent,
            target: target === "target" ? [...providedTarget, field] : providedTarget,
          },
        ),
      };
    });
  };

  const fieldErrors = actionData?.fieldErrors ?? {};
  const invalidInputCount = Object.keys(fieldErrors).length;
  const tabItems = sections.map((target) => ({
    id: target,
    label: (target === "current" ? t.tabCurrent : t.tabTarget)(
      rows.filter((row) => row.draftValue?.[target] != null).length,
    ),
  }));

  const table =
    visibleRows.length === 0 ? (
      <div className="rounded-lg bg-v2-surface">
        {tabRows.length === 0 ? (
          <ConnectStateMessage Icon={ArchiveBoxIcon} title={t.nothingToReview} />
        ) : (
          <ConnectStateMessage Icon={ArchiveBoxIcon} title={t.nothingChanges} />
        )}
      </div>
    ) : stacked ? (
      <ul className="flex flex-col gap-v2-list-gap">
        {visibleRows.map((row) => (
          <li key={row.entry.uid} className="rounded-lg bg-v2-surface p-v2-block-p">
            <ReviewCard
              row={row}
              section={activeSection}
              writeMode={writeMode}
              flow={flow}
              selected={isSelectable(row) && !deselected.has(row.entry.entryKey)}
              selectable={isSelectable(row)}
              disabled={submitting}
              fieldError={fieldErrors[row.entry.entryKey]}
              onSelectedChange={(selected) => toggleRow(row.entry.entryKey, selected)}
              onValueChange={(field, value) => updateValue(row.entry.uid, activeSection, field, value)}
            />
          </li>
        ))}
      </ul>
    ) : (
      <div className="relative overflow-x-auto rounded-lg bg-v2-surface py-1">
        <table className="w-max min-w-full border-collapse">
          <thead>
            <ReviewTableHead
              allSelected={allVisibleSelected}
              someSelected={selectedVisibleCount > 0 && !allVisibleSelected}
              disabled={visibleSelectable.length === 0}
              onToggle={toggleVisible}
            />
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <ReviewTableRow
                key={row.entry.uid}
                row={row}
                section={activeSection}
                writeMode={writeMode}
                flow={flow}
                selected={isSelectable(row) && !deselected.has(row.entry.entryKey)}
                selectable={isSelectable(row)}
                disabled={submitting}
                fieldError={fieldErrors[row.entry.entryKey]}
                onSelectedChange={(selected) => toggleRow(row.entry.entryKey, selected)}
                onValueChange={(field, value) => updateValue(row.entry.uid, activeSection, field, value)}
              />
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className={cn("flex flex-col gap-v2-block-gap", stacked && "pb-28")}>
      <SectionTabs
        items={tabItems}
        selectedId={activeSection}
        onChange={(id) => setSection(id === "target" ? "target" : "current")}
        label={t.tabsLabel}
      />
      <fieldset className="m-0 min-w-0 border-0 p-0 flex flex-wrap items-center gap-2" aria-label={t.filtersLabel}>
        <ToggleChip pressed={filter === "all"} onPressedChange={() => setFilter("all")}>
          {t.all(counts.all)}
        </ToggleChip>
        <ToggleChip pressed={filter === "changed"} onPressedChange={() => setFilter("changed")}>
          {t.changedOnly(counts.changed)}
        </ToggleChip>
        <ToggleChip pressed={filter === "review"} onPressedChange={() => setFilter("review")}>
          {t.needsReview(counts.review)}
        </ToggleChip>
        {stacked ? null : <span className="ml-auto text-xs text-v2-fg-tertiary">{t.arrowKeys}</span>}
      </fieldset>
      <ReviewLegend />
      <Form method="post" id={formId} className="flex flex-col gap-v2-block-gap">
        <input type="hidden" name="stateFormat" value={writeMode} />
        {selectedRows.map((row) => (
          <Fragment key={`selected:${row.entry.uid}`}>
            <input type="hidden" name="selected" value={row.entry.entryKey} />
            <StudentStateDraftHiddenInputs
              entryUid={row.entry.uid}
              submittedCurrent={row.submittedCurrent}
              submittedTarget={row.submittedTarget}
              writeMode={writeMode}
            />
          </Fragment>
        ))}
        {table}
      </Form>
      <DraftApplyBar
        applyFormId={formId}
        summary={t.summary(selectedRows.length, changedValueCount)}
        discardNote={t.discardNote(unselectedCount)}
        canApply={!submitting && selectedRows.length > 0}
        actionData={actionData}
        invalidInputCount={invalidInputCount}
      />
    </div>
  );
}

const groupCellClassName = "px-1.5 py-2 align-top";
const headerCellClassName = "px-1.5 text-left text-xs font-medium text-v2-fg-tertiary";

function gridStyle(group: ReviewGroup, mobile: boolean, language: SiteLanguage): CSSProperties {
  return {
    gridTemplateColumns: mobile
      ? `repeat(${group.fields.length}, minmax(0, 1fr))`
      : group.fields.map((field) => (language === "en" ? (field.englishWidth ?? field.width) : field.width)).join(" "),
  };
}

function ReviewTableHead({
  allSelected,
  someSelected,
  disabled,
  onToggle,
}: {
  allSelected: boolean;
  someSelected: boolean;
  disabled: boolean;
  onToggle: (selected: boolean) => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <>
      <tr>
        <th className="pl-v2-block-p" />
        {REVIEW_GROUPS.map((group) => (
          <th
            key={group.fields[0]?.currentKey}
            className={cn(headerCellClassName, "pt-2 pb-1 font-semibold text-v2-fg-secondary")}
          >
            {group.key ? t.groups[group.key] : ""}
          </th>
        ))}
        <th />
      </tr>
      <tr>
        <th scope="col" className={cn(headerCellClassName, "pb-1 pl-v2-block-p")}>
          <span className="inline-flex items-center gap-2">
            <SelectionCheckbox
              checked={allSelected}
              mixed={someSelected}
              disabled={disabled}
              label={t.selectAll}
              onCheckedChange={onToggle}
            />
            {t.student}
          </span>
        </th>
        {REVIEW_GROUPS.map((group) => (
          <th key={group.fields[0]?.currentKey} scope="colgroup" className={cn(headerCellClassName, "pb-1")}>
            <div className="grid text-center" style={gridStyle(group, false, language)}>
              {group.fields.map((field) => (
                <span key={field.currentKey}>{t.columns[field.currentKey]}</span>
              ))}
            </div>
          </th>
        ))}
        <th scope="col" className={cn(headerCellClassName, "pr-v2-block-p pb-1 text-right")}>
          {t.changeColumn}
        </th>
      </tr>
    </>
  );
}

type RowProps = {
  row: ReviewRow;
  section: Section;
  writeMode: "legacy" | "nullable";
  flow: NumberInputFlow;
  selected: boolean;
  selectable: boolean;
  disabled: boolean;
  fieldError?: string;
  onSelectedChange: (selected: boolean) => void;
  onValueChange: (field: string, value: number | null) => void;
};

function ReviewTableRow(props: RowProps) {
  const { row, section, writeMode, selected, selectable, fieldError, onSelectedChange } = props;
  const language = useSiteLanguage();
  const t = messages[language];
  const failed = row.proposed.error != null || row.draftValue?.[section] == null;
  const states = failed ? [] : getFieldStates(row, section, writeMode);
  const changedCount = states.filter((state) => state.changed).length;
  return (
    <tr className={cn("border-t border-v2-divider first:border-t-0", selectable && !selected && "opacity-60")}>
      <td className="py-2 pl-v2-block-p align-top">
        <div className="flex items-center gap-2">
          <SelectionCheckbox
            checked={selected}
            disabled={!selectable}
            label={t.applyStudent(row.metadata.label)}
            onCheckedChange={onSelectedChange}
          />
          <ReviewStudentIdentity row={row} section={section} writeMode={writeMode} fieldError={fieldError} />
        </div>
      </td>
      {failed ? (
        <td colSpan={REVIEW_GROUPS.length + 1} className="px-1.5 py-2 text-sm text-v2-danger">
          {row.proposed.error ? studentStateMessage(row.proposed.error, language, t.unreadable) : t.unreadable}
        </td>
      ) : (
        <>
          {REVIEW_GROUPS.map((group) => (
            <td key={group.fields[0]?.currentKey} className={groupCellClassName}>
              <ReviewGroupFields group={group} states={states} mobile={false} {...props} />
            </td>
          ))}
          <td className="py-2 pr-v2-block-p text-right align-top text-xs text-v2-fg-tertiary tabular-nums">
            {changedCount > 0 ? t.rowChanges(changedCount) : ""}
          </td>
        </>
      )}
    </tr>
  );
}

function ReviewCard(props: RowProps) {
  const { row, section, writeMode, selected, selectable, fieldError, onSelectedChange } = props;
  const language = useSiteLanguage();
  const t = messages[language];
  const failed = row.proposed.error != null || row.draftValue?.[section] == null;
  const states = failed ? [] : getFieldStates(row, section, writeMode);
  const changedCount = states.filter((state) => state.changed).length;
  return (
    <div className={cn("flex flex-col gap-3", selectable && !selected && "opacity-60")}>
      <div className="flex items-center gap-2">
        <SelectionCheckbox
          checked={selected}
          disabled={!selectable}
          label={t.applyStudent(row.metadata.label)}
          onCheckedChange={onSelectedChange}
        />
        <div className="min-w-0 flex-1">
          <ReviewStudentIdentity row={row} section={section} writeMode={writeMode} fieldError={fieldError} />
        </div>
        {changedCount > 0 ? (
          <span className="shrink-0 text-xs text-v2-fg-tertiary tabular-nums">{t.cardChanges(changedCount)}</span>
        ) : null}
      </div>
      {failed ? (
        <p className="text-sm text-v2-danger">
          {row.proposed.error ? studentStateMessage(row.proposed.error, language, t.unreadable) : t.unreadable}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {REVIEW_GROUPS.filter((group) =>
            group.fields.some((field) => states.some((state) => state.group === field && state.visible)),
          ).map((group) => (
            <div key={group.fields[0]?.currentKey} className="flex min-w-0 flex-col gap-1.5">
              <p className="text-sm font-semibold text-v2-fg-secondary">
                {group.key ? t.groups[group.key] : t.columns[group.fields[0].currentKey]}
              </p>
              <div
                className="grid text-center text-xs leading-4 text-v2-fg-tertiary"
                style={gridStyle(group, true, language)}
                aria-hidden="true"
              >
                {group.fields.map((field) => (
                  <span key={field.currentKey}>{t.columns[field.currentKey]}</span>
                ))}
              </div>
              <ReviewGroupFields group={group} states={states} mobile {...props} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewStudentIdentity({
  row,
  section,
  writeMode,
  fieldError,
}: {
  row: ReviewRow;
  section: Section;
  writeMode: "legacy" | "nullable";
  fieldError?: string;
}) {
  const language = useSiteLanguage();
  const { name, variant } = splitVisibleStudentName(row.metadata.label);
  const reasons = row.proposed.error == null ? getWarningReasons(row, section, writeMode, language) : [];
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="block shrink-0">
        <StudentThumb
          studentUid={row.metadata.studentUid ?? row.entry.entryKey}
          name={row.metadata.label}
          variant={null}
          nameLanguage={row.metadata.nameLang}
          recruitmentLabel=""
          isNew={false}
          favorite={NO_FAVORITE_LABEL}
          compact
          showCaption={false}
        />
      </span>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1">
          <span
            className="truncate text-sm font-medium text-v2-fg"
            title={formatVisibleName(row.metadata.label)}
            lang={row.metadata.nameLang}
          >
            {name}
          </span>
          <ReviewWarningMark reasons={reasons} />
        </div>
        {variant ? (
          <span className="block truncate text-xs text-v2-fg-tertiary" lang={row.metadata.nameLang}>
            {variant}
          </span>
        ) : null}
        {fieldError ? <span className="block text-xs text-v2-danger">{fieldError}</span> : null}
      </div>
    </div>
  );
}

const NO_FAVORITE_LABEL = { visible: false, icon: "unfavorited", countText: null, accessibleName: "" } as const;

// A segment of a grouped box: no border or corners of its own, and a focus ring drawn inside, so the group clips nothing.
const segmentInputClassName =
  "rounded-none border-0 bg-transparent px-0 outline-offset-[-2px] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

// One group of values: one bordered box split by inner rules, with the caption line (the saved value) under each value.
function ReviewGroupFields({
  group,
  states,
  mobile,
  row,
  section,
  flow,
  disabled,
  onValueChange,
}: RowProps & { group: ReviewGroup; states: FieldState[]; mobile: boolean }) {
  const language = useSiteLanguage();
  const t = messages[language];
  const groupStates = states.filter((state) => group.fields.includes(state.group));
  if (!groupStates.some((state) => state.visible) && !mobile) {
    return <span className="block text-center text-sm text-v2-fg-tertiary">—</span>;
  }
  const studentName = row.metadata.label;
  return (
    <div className="flex flex-col">
      <div
        className="grid divide-x divide-v2-control-border overflow-hidden rounded-md border border-v2-control-border bg-v2-surface focus-within:border-v2-control-border-strong"
        style={gridStyle(group, mobile, language)}
      >
        {groupStates.map((state) => {
          const label = t.inputLabel(studentName, section === "target", t.fieldNames[state.group.currentKey]);
          if (!state.visible) {
            return (
              <span
                key={state.group.currentKey}
                className="flex min-h-7 items-center justify-center text-sm text-v2-fg-tertiary"
              >
                —
              </span>
            );
          }
          const isExSkill = state.field.currentKey === "skillEx";
          const inputDisabled = disabled || (isExSkill && row.metadata.exSkillMaxLevel == null);
          const warning = state.decreased;
          const cellClassName = cn(
            segmentInputClassName,
            state.changed ? reviewChangedClassName : "text-v2-fg-secondary focus:text-v2-fg",
            warning && "bg-v2-warning-subtle",
          );
          if (state.field.kind === "tier") {
            return (
              <TierInput
                key={state.group.currentKey}
                label={studentName}
                value={state.imported}
                initialTier={row.initialTier}
                min={state.field.min}
                // Both tier fields define their max (9: the exclusive weapon levels after ★5); the type only makes it optional.
                max={state.field.max ?? 9}
                disabled={disabled}
                warning={warning}
                compact
                flowProps={flow.getInputProps({ disabled })}
                onChange={(tier) => onValueChange(state.key as string, tier)}
                className={cn(cellClassName, "h-full")}
              />
            );
          }
          return (
            <NumberInput
              key={state.group.currentKey}
              {...(flow.getInputProps({ disabled: inputDisabled }) as NumberInputFlowNavigationInputProps)}
              compact
              min={state.field.min}
              max={isExSkill ? (row.metadata.exSkillMaxLevel ?? undefined) : state.field.max}
              value={state.imported ?? ""}
              disabled={inputDisabled}
              warning={warning}
              className={cellClassName}
              aria-label={label}
              onChange={(event) => {
                const next = event.currentTarget.value === "" ? null : Number(event.currentTarget.value);
                onValueChange(state.key as string, next);
              }}
            />
          );
        })}
      </div>
      <div className="grid" style={gridStyle(group, mobile, language)}>
        {groupStates.map((state) => (
          <span
            key={state.group.currentKey}
            className="block h-4 truncate text-center text-[0.6875rem] leading-4 text-v2-fg-tertiary tabular-nums"
          >
            {state.changed && state.stored != null ? (
              <>
                <span className="sr-only">{t.currentValue}</span>
                {state.field.kind === "tier" ? <TierFace tier={state.stored} /> : state.stored}
                {state.decreased ? <span aria-hidden="true"> ↓</span> : null}
              </>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

function StudentStateDraftHiddenInputs({
  entryUid,
  submittedCurrent,
  submittedTarget,
  writeMode,
}: {
  entryUid: string;
  submittedCurrent: StudentStateDraftValue["current"];
  submittedTarget: StudentStateDraftValue["target"];
  writeMode: "legacy" | "nullable";
}) {
  const submitCurrent = submittedCurrent != null;
  const submitTarget = submittedTarget != null;
  const currentPresence = submittedCurrent?.providedFields ?? [];
  const targetPresence = submittedTarget?.providedFields ?? [];

  return (
    <>
      <input type="hidden" name={`studentState:${entryUid}:hasCurrent`} value={submitCurrent ? "1" : "0"} />
      {submitCurrent && writeMode === "nullable" ? (
        <input
          type="hidden"
          name={`studentState:${entryUid}:current:providedFields`}
          value={currentPresence.join(",")}
        />
      ) : null}
      {submitCurrent
        ? currentFields.map(({ key }) => (
            <input
              key={`current:${key}`}
              type="hidden"
              name={`studentState:${entryUid}:current:${key}`}
              value={formatFormValue(submittedCurrent?.[key])}
            />
          ))
        : null}
      <input type="hidden" name={`studentState:${entryUid}:hasTarget`} value={submitTarget ? "1" : "0"} />
      {submitTarget && writeMode === "nullable" ? (
        <input type="hidden" name={`studentState:${entryUid}:target:providedFields`} value={targetPresence.join(",")} />
      ) : null}
      {submitTarget
        ? targetFields.map(({ key }) => (
            <input
              key={`target:${key}`}
              type="hidden"
              name={`studentState:${entryUid}:target:${key}`}
              value={formatFormValue(submittedTarget?.[key])}
            />
          ))
        : null}
    </>
  );
}

function formatFormValue(value: number | null | undefined): string {
  return value == null ? "" : String(value);
}

function emptyStoredValue(): StudentStateStoredValue {
  return {
    current: {
      level: null,
      tier: null,
      weaponLevel: null,
      skillEx: null,
      skillNormal: null,
      skillEnhanced: null,
      skillSub: null,
      equip1: null,
      equip2: null,
      equip3: null,
      equipSpecial: null,
      abilityHp: null,
      abilityAtk: null,
      abilityHeal: null,
      bond: null,
    },
    target: {
      targetBond: null,
      targetLevel: null,
      targetTier: null,
      targetWeaponLevel: null,
      targetSkillEx: null,
      targetSkillNormal: null,
      targetSkillEnhanced: null,
      targetSkillSub: null,
      targetEquip1: null,
      targetEquip2: null,
      targetEquip3: null,
      targetEquipSpecial: null,
      targetAbilityHp: null,
      targetAbilityAtk: null,
      targetAbilityHeal: null,
    },
  };
}
