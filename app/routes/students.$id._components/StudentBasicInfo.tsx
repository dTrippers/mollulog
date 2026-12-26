import { ExclamationTriangleIcon, LockClosedIcon, PencilSquareIcon, SparklesIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { ArrowPathIcon, ArrowRightIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { StarIcon } from "@heroicons/react/24/solid";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useFetcher, useLocation, useNavigationType } from "react-router";
import { calculateStudentStats, getEquipmentMaxLevel, getEquipmentSlotUnlockLevel, renderStudentSkillDescriptionParts, resolveStudentCalculatorState, type StudentCalculatorCatalog, type StudentCalculatorSource, type StudentCalculatorState, type DisplayedLinkedStudentSkill, type DisplayedStudentSkill, selectDisplayedStudentSkills, selectStudentSkills } from "~/domain/student-calculator";
import { applyStudentGrowthEdits, createStudentGrowthDraftStorageKey, dropSavedStudentGrowthEdits, getStudentGrowthDraftEdits, getStudentGrowthDraftState, parseStudentGrowthDraft, serializeStudentGrowthDraft, type StudentGrowthEdits } from "~/domain/student-growth-draft";
import { getWeaponLevelMaxByTier } from "~/domain/student-growth-state";
import { isStaleStudentStateActionResult, } from "~/domain/student-state-errors";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { trackGoogleAnalyticsEvent } from "~/lib/google-analytics-events.client";
import { NUMBER_LOCALES, type SiteLanguage } from "~/lib/site-language";
import { gameTerms } from "~/locales";
import { StudentSkillSelectionCondition, type Attack, type StudentCatalogStat, type StudentSkillTypeEnum } from "~/graphql/graphql";
import { equipmentImageUrl } from "~/models/assets";
import type { PublicKnowledgeEntry } from "~/models/knowledge-entry";
import { Button } from "~/components/v2/primitives/Button";
import { RangeSlider } from "~/components/v2/primitives/RangeSlider";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";
import { Switch } from "~/components/v2/primitives/Switch";
import { StudentSkillIcon } from "~/components/v2/features/students/StudentSkillIcon";
import { StudentPreparingState } from "~/components/v2/features/students/StudentPreparingState";
import { ResourceThumb, resourceThumbImageSrc } from "~/components/v2/features/resources/ResourceThumb";
import { v2FocusRing } from "~/components/v2/layout/styles";
import { EQUIPMENT_TYPE_LABELS } from "~/domain/growth-resource";
import { findWeaponSkillEnhancement, selectSkillMaterials, type StudentSkillStepMaterials } from "~/domain/student-skill-growth";
import { messages } from "~/messages/student-detail/student-basic-info";
import { deepCounselMaxStep, deepCounselModifiersUpTo, type StudentDeepCounselRead } from "~/domain/student-deep-counsel";
import GrowthEditorSheet from "./GrowthEditorSheet";
import { StudentDeepCounselSection } from "./StudentDeepCounselSection";
import { KnowledgeAnnotatedDescription } from "./StudentKnowledgeAnnotations";

type StudentBasicInfoProps = {
  student: StudentCalculatorSource;
  schaleDbId: string | null;
  catalog: StudentCalculatorCatalog;
  signedIn: boolean;
  currentUserId: number | null;
  released: boolean;
  recruited: boolean;
  savedState: StudentCalculatorState;
  relatedRelationshipLevels: Record<string, number | null>;
  /** Called with the page's current 인연 랭크 (`state.bond`) whenever it changes, saved or not. */
  onBondChange?: (bond: number | null) => void;
  nullableSemantics: boolean;
  knowledgeEntries: PublicKnowledgeEntry[];
  knowledgeLookupStatus: "available" | "failed";
  aiSummary?: ReactNode;
  gradingSummary?: ReactNode;
  /** The materials of each skill level-up, for the 재료 panel of each skill row. */
  skillStepMaterials: StudentSkillStepMaterials;
  /** The 심층상담 tree, a student without one, or a failed read. */
  deepCounsel: StudentDeepCounselRead;
};

/** What Sensei opened or switched on in the 스킬 section. It changes only what is shown, never the 성장도. */
type SkillViewState = {
  studentUid: string;
  /** The keys of the rows whose 재료 panel is open. */
  openMaterials: string[];
  cumulativeMaterials: boolean;
  /** Shows the enhanced skill below the 고유무기 star that enhances it. */
  weaponPreview: boolean;
};

type SaveResult = { ok: true } | { ok: false; error: string; code?: string; retryable?: boolean };
type StudentBasicInfoSavePayload = Record<string, number | null | string>;

const nullableCurrentStateFields = [
  "level", "skillEx", "skillNormal", "skillEnhanced", "skillSub", "equip1", "equip2", "equip3",
  "equip1Level", "equip2Level", "equip3Level", "equipSpecial", "weaponLevel", "abilityHp", "abilityAtk", "abilityHeal",
] as const satisfies (keyof StudentCalculatorState)[];


const primaryStats = [
  { stat: "MAX_HP" as StudentCatalogStat, label: "maxHp" },
  { stat: "ATTACK_POWER" as StudentCatalogStat, label: "attack" },
  { stat: "DEFENSE_POWER" as StudentCatalogStat, label: "defense" },
  { stat: "HEAL_POWER" as StudentCatalogStat, label: "heal" },
] as const;

export function normalizeNullableStudentBasicInfoField(
  field: (typeof nullableCurrentStateFields)[number],
  value: number | null,
): number | null {
  return field === "equipSpecial" && value === 0 ? null : value;
}

export function getSkillSelectionConditionLabel(
  condition: StudentSkillSelectionCondition,
  language: SiteLanguage = "ko",
): string {
  const { conditions } = messages[language];
  return condition === StudentSkillSelectionCondition.Enemy ? conditions.enemy : conditions.self;
}

export function scrollToStudentBasicInfo() {
  document.getElementById("student-basic-info")?.scrollIntoView({ block: "start" });
}

export function getAbilityReleaseDisabledReason(tier: number, level = 90, language: SiteLanguage = "ko"): string | null {
  if (tier <= 5) return messages[language].abilityNeedsWeapon;
  if (level < 90) return messages[language].abilityNeedsLevel;
  return null;
}

export default function StudentBasicInfo({
  student, catalog, signedIn, currentUserId, released, recruited, savedState,
  relatedRelationshipLevels, onBondChange, nullableSemantics, knowledgeEntries, knowledgeLookupStatus, aiSummary, gradingSummary,
  skillStepMaterials, deepCounsel,
}: StudentBasicInfoProps) {
  const language = useSiteLanguage();
  const t = messages[language];
  const fetcher = useFetcher<SaveResult>();
  const { hash } = useLocation();
  const navigationType = useNavigationType();
  const stateStudentUid = student.studentVariant.primaryStudent.uid;
  // Only the fields Sensei changed are held here; every other field follows savedState, which the route reloads.
  const [edits, setEdits] = useState<StudentGrowthEdits>({});
  const state = useMemo(() => applyStudentGrowthEdits(savedState, edits), [savedState, edits]);
  const savedStateRef = useRef(savedState);
  const [skillEffectsState, setSkillEffectsState] = useState({ studentUid: student.uid, enabled: false });
  const [growthSheetOpen, setGrowthSheetOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [staleWriteBlocked, setStaleWriteBlocked] = useState(false);
  const [retryAvailable, setRetryAvailable] = useState(false);
  const staleWriteBlockedRef = useRef(false);
  const submittedPayloadRef = useRef<StudentBasicInfoSavePayload | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [, setDraftStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const draftStorageKey = useMemo(
    () => (currentUserId === null ? null : createStudentGrowthDraftStorageKey(currentUserId, stateStudentUid)),
    [currentUserId, stateStudentUid],
  );
  const resolved = useMemo(() => resolveStudentCalculatorState(student, state, catalog), [student, state, catalog]);
  useEffect(() => {
    onBondChange?.(state.bond);
  }, [onBondChange, state.bond]);
  const selectedGearTier = student.catalog?.gear?.tiers.find((tier) => tier.tier === resolved.equipSpecial);
  const relatedFavorStates = useMemo(
    () => student.character.studentVariants.flatMap((variant) => {
      const primary = variant.primaryStudent;
      if (primary.uid === stateStudentUid || !primary.catalog) return [];
      return [{ favorRewards: primary.catalog.favorRewards, bond: relatedRelationshipLevels[primary.uid] ?? null }];
    }),
    [student.character.studentVariants, stateStudentUid, relatedRelationshipLevels],
  );
  const includeSkillEffects = skillEffectsState.studentUid === student.uid && skillEffectsState.enabled;
  // The 심층상담 step Sensei is looking at. It is view state only: it raises the 능력치 shown here, and is never part of
  // the growth draft or of what 내 프로필에 반영 saves.
  const [deepCounselView, setDeepCounselView] = useState({ studentUid: student.uid, step: 0 });
  const deepCounselStep =
    deepCounsel.status === "available" && deepCounselView.studentUid === student.uid
      ? Math.min(deepCounselView.step, deepCounselMaxStep(deepCounsel.deepCounsel))
      : 0;
  const deepCounselModifiers = useMemo(
    () => (deepCounsel.status === "available" ? deepCounselModifiersUpTo(deepCounsel.deepCounsel, deepCounselStep) : []),
    [deepCounsel, deepCounselStep],
  );
  const stats = useMemo(
    () => calculateStudentStats(student, catalog, state, relatedFavorStates, includeSkillEffects, deepCounselModifiers),
    [student, catalog, state, relatedFavorStates, includeSkillEffects, deepCounselModifiers],
  );
  const displayedSkills = useMemo(
    () => selectDisplayedStudentSkills(selectStudentSkills(student, state), student.skills),
    [student, state],
  );
  const [storedSkillView, setSkillView] = useState<SkillViewState>(() => initialSkillViewState(student.uid));
  const skillView = storedSkillView.studentUid === student.uid ? storedSkillView : initialSkillViewState(student.uid);
  const updateSkillView = (update: (view: SkillViewState) => Partial<SkillViewState>) =>
    setSkillView((current) => {
      const view = current.studentUid === student.uid ? current : initialSkillViewState(student.uid);
      return { ...view, ...update(view) };
    });
  const weaponEnhancement = useMemo(
    () => findWeaponSkillEnhancement(student.catalog?.weapon.stages),
    [student.catalog?.weapon.stages],
  );
  // The skills as they are once the 고유무기 reaches the enhancing stage, for the rows below that stage.
  const enhancedSkills = useMemo(
    () =>
      weaponEnhancement
        ? selectDisplayedStudentSkills(
            selectStudentSkills(student, { ...state, tier: 5 + weaponEnhancement.stage }),
            student.skills,
          )
        : [],
    [student, state, weaponEnhancement],
  );
  const statValues = useMemo(() => new Map(stats.map(({ stat, value }) => [stat, value])), [stats]);
  const primaryStatValues = primaryStats.flatMap(({ stat, label }) => {
    const value = statValues.get(stat);
    return value === undefined ? [] : [{ stat, label, value }];
  });
  const primaryStatsAvailable = primaryStatValues.length === primaryStats.length;
  const abilityReleaseDisabledReason = getAbilityReleaseDisabledReason(resolved.tier, resolved.level, language);
  const saveAvailable = signedIn && released;
  const saveDisabled = fetcher.state !== "idle" || (!recruited && !draftReady) || staleWriteBlocked;
  const saving = fetcher.state !== "idle";
  const saveLabel = t.save;
  const saveError = staleWriteBlocked
    ? t.stale
    : fetcher.data && !fetcher.data.ok
      ? fetcher.data.error
      : null;

  useEffect(() => {
    if (hash !== "#student-basic-info" || navigationType !== "PUSH") return;
    const frameId = window.requestAnimationFrame(scrollToStudentBasicInfo);
    return () => window.cancelAnimationFrame(frameId);
  }, [hash, navigationType]);

  useEffect(() => {
    savedStateRef.current = savedState;
  });

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (isStaleStudentStateActionResult(fetcher.data)) {
      staleWriteBlockedRef.current = true;
      setStaleWriteBlocked(true);
      setSaved(false);
      setRetryAvailable(false);
      return;
    }
    setSaved(fetcher.data.ok);
    if (fetcher.data.ok) {
      if (submittedPayloadRef.current) {
        trackGoogleAnalyticsEvent("student_state_saved", { source: "manual", scope: "single" });
      }
      submittedPayloadRef.current = null;
      setRetryAvailable(false);
      // The route has reloaded savedState by the time the fetcher is idle.
      setEdits((current) => dropSavedStudentGrowthEdits(current, savedStateRef.current));
    } else {
      setRetryAvailable(fetcher.data.retryable === true);
    }
    if (fetcher.data.ok && draftStorageKey) {
      try { localStorage.removeItem(draftStorageKey); } catch { /* Server state remains authoritative. */ }
    }
  }, [draftStorageKey, fetcher.state, fetcher.data]);

  useEffect(() => {
    setDraftReady(false);
    setDraftStatus("idle");
    if (!draftStorageKey || recruited) {
      setDraftReady(true);
      return;
    }
    try {
      const serializedDraft = localStorage.getItem(draftStorageKey);
      const draft = serializedDraft ? parseStudentGrowthDraft(serializedDraft) : null;
      if (draft) {
        setEdits((current) => ({ ...current, ...getStudentGrowthDraftEdits(draft) }));
        setDraftStatus("saved");
      }
    } catch {
      setDraftStatus("error");
    } finally {
      setDraftReady(true);
    }
  }, [draftStorageKey, recruited]);

  useEffect(() => {
    if (!draftReady || !draftStorageKey || released || recruited) return;
    setDraftStatus("saving");
    const timeout = window.setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, serializeStudentGrowthDraft(getStudentGrowthDraftState(edits)));
        setDraftStatus("saved");
      } catch { setDraftStatus("error"); }
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [draftReady, draftStorageKey, recruited, released, edits]);

  const updateState = <K extends keyof StudentCalculatorState>(key: K, value: StudentCalculatorState[K]) => {
    setSaved(false);
    setEdits((current) => ({ ...current, [key]: value }));
  };
  const updateTier = (tier: number) => {
    const weaponLevelMax = getWeaponLevelMaxByTier(tier);
    setSaved(false);
    setEdits((current) => {
      const next = applyStudentGrowthEdits(savedState, current);
      return {
        ...current,
        tier,
        weaponLevel: weaponLevelMax === 0 ? null : Math.min(next.weaponLevel ?? 1, weaponLevelMax),
        ...(tier <= 5 ? { abilityHp: null, abilityAtk: null, abilityHeal: null } : {}),
      };
    });
  };
  const submitSave = (payload: StudentBasicInfoSavePayload) => {
    if (staleWriteBlockedRef.current) return;
    submittedPayloadRef.current = payload;
    setRetryAvailable(false);
    fetcher.submit(payload, { method: "post", encType: "application/json" });
  };
  const handleSave = () => {
    if (staleWriteBlockedRef.current) return;
    if (nullableSemantics) {
      const payload: StudentBasicInfoSavePayload = { stateFormat: "nullable" };
      if (!recruited || state.tier !== savedState.tier) payload.tier = resolved.tier;
      for (const field of nullableCurrentStateFields) {
        if (state[field] !== savedState[field]) payload[field] = normalizeNullableStudentBasicInfoField(field, state[field]);
      }
      if (state.bond !== savedState.bond) payload.bond = state.bond;
      if (recruited && Object.keys(payload).length === 1) return;
      submitSave(payload);
      return;
    }
    submitSave({
      tier: resolved.tier, bond: state.bond, level: state.level, skillEx: state.skillEx, skillNormal: state.skillNormal,
      skillEnhanced: state.skillEnhanced, skillSub: state.skillSub, equip1: state.equip1, equip2: state.equip2,
      equip3: state.equip3, equip1Level: resolved.equip1Level, equip2Level: resolved.equip2Level,
      equip3Level: resolved.equip3Level, equipSpecial: state.equipSpecial && state.equipSpecial > 0 ? state.equipSpecial : null,
      weaponLevel: state.weaponLevel, abilityHp: state.abilityHp, abilityAtk: state.abilityAtk, abilityHeal: state.abilityHeal,
    });
  };
  const handleRetry = () => {
    if (staleWriteBlockedRef.current || !retryAvailable || !submittedPayloadRef.current) return;
    submitSave(submittedPayloadRef.current);
  };
  const refresh = () => window.location.reload();

  return (
    <>
    <section id="student-basic-info" className="scroll-mt-[calc(var(--v2-toolbar-sticky-height,0px)+1rem)]">
        <SectionHeading title={t.statsTitle}>
          <Switch
            id="student-skill-effects"
            checked={includeSkillEffects}
            onCheckedChange={(enabled) => setSkillEffectsState({ studentUid: student.uid, enabled })}
            label={t.skillEffects}
            size="sm"
            layout="inline"
          />
        </SectionHeading>
        <div className="rounded-lg bg-v2-surface p-v2-block-p">
          {primaryStatsAvailable ? (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-[10px] sm:grid-cols-4 sm:gap-3">
              {primaryStatValues.map(({ stat, label, value }) => (
                <div key={stat} className="min-w-0">
                  <dt className="truncate text-xs leading-[1.43] text-v2-fg-tertiary">{t.stats[label]}</dt>
                  <dd className="truncate text-lg font-semibold leading-[1.4] text-v2-fg tabular-nums">
                    {value.toLocaleString(NUMBER_LOCALES[language])}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <StudentPreparingState compact />
          )}
          <div className="mt-4 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <GrowthSummaryRow growth={resolved} abilityReleaseDisabledReason={abilityReleaseDisabledReason} />
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {saved && !growthSheetOpen ? <span className="text-xs leading-[1.43] font-medium text-v2-success">{t.saved}</span> : null}
              <Button size="sm" onClick={() => setGrowthSheetOpen(true)}>
                <PencilSquareIcon className="size-4" aria-hidden="true" />{t.editGrowth}
              </Button>
              {saveAvailable ? (
                <Button size="sm" variant="primary" disabled={saveDisabled} onClick={handleSave}>
                  {saving ? t.saving : saveLabel}
                </Button>
              ) : released && !signedIn ? (
                <span className="whitespace-nowrap text-xs leading-[1.43] text-v2-fg-tertiary">{t.signInToUse}</span>
              ) : null}
            </div>
          </div>
        </div>
        {saveError && !growthSheetOpen ? (
          <StatusNotice
            className="mt-[10px] [&>svg]:hidden"
            tone={staleWriteBlocked ? "warning" : "danger"}
            action={staleWriteBlocked ? <Button className="-my-1" size="sm" variant="text" onClick={refresh}><ArrowPathIcon className="size-3.5" aria-hidden="true" />{t.reload}</Button> : retryAvailable ? <Button className="-my-1" size="sm" variant="text" onClick={handleRetry}><ArrowPathIcon className="size-3.5" aria-hidden="true" />{t.retry}</Button> : undefined}
          >
            <span className="relative block pl-6 leading-[1.43]">
              {staleWriteBlocked ? <ExclamationTriangleIcon className="absolute top-0.5 left-0 size-4 text-v2-warning" aria-hidden="true" /> : <XCircleIcon className="absolute top-0.5 left-0 size-4 text-v2-danger" aria-hidden="true" />}
              {saveError}
            </span>
          </StatusNotice>
        ) : null}
        <GrowthEditorSheet
          open={growthSheetOpen}
          onClose={() => setGrowthSheetOpen(false)}
          initialTier={student.initialTier}
          growth={resolved}
          abilityReleaseDisabledReason={abilityReleaseDisabledReason}
          onTierChange={updateTier}
          onLevelChange={(value) => updateState("level", value)}
          onBondChange={(value) => updateState("bond", value)}
          onAbilityHpChange={(value) => updateState("abilityHp", value)}
          onAbilityAtkChange={(value) => updateState("abilityAtk", value)}
          onAbilityHealChange={(value) => updateState("abilityHeal", value)}
          saveAvailable={saveAvailable}
          signedIn={signedIn}
          released={released}
          saved={saved}
          saving={saving}
          saveDisabled={saveDisabled}
          saveLabel={saveLabel}
          saveError={saveError}
          staleWriteBlocked={staleWriteBlocked}
          retryAvailable={retryAvailable}
          onSave={handleSave}
          onRefresh={refresh}
          onRetry={handleRetry}
        />
      </section>

      {/* The AI 요약 card, only with a published summary; it stays after 능력치 when 학생 평가 요약 moves to the end. */}
      {aiSummary}

      {knowledgeLookupStatus === "failed" ? <StatusNotice className="mt-6 [&>div:first-of-type]:leading-[1.43]" tone="neutral">{t.knowledgeFailed}</StatusNotice> : null}

      <section className="mt-6">
        <SectionHeading title={t.skills} />
        <div className="rounded-lg bg-v2-surface p-v2-block-p">
          {displayedSkills.length === 0 ? (
            <p className="text-sm leading-[1.43] text-v2-fg-secondary">{t.skillsUnavailable}</p>
          ) : (
            displayedSkills.map((row) => {
              // Not the skill uid: the 고유무기 stage replaces the skill, and the row keeps its open panel and focus.
              const rowKey = `${row.skill.slot}-${row.skill.position}`;
              let enhancement: SkillRowEnhancement | null = null;
              let shownRow = row;
              if (weaponEnhancement?.slot === row.skill.slot) {
                const { stage } = weaponEnhancement;
                if (resolved.weaponStar >= stage) {
                  enhancement = { stage, state: "applied" };
                } else {
                  const enhancedRow = enhancedSkills.find(
                    (candidate) => candidate.skill.slot === row.skill.slot && candidate.skill.position === row.skill.position,
                  );
                  if (enhancedRow) {
                    enhancement = { stage, state: skillView.weaponPreview ? "preview" : "available" };
                    if (skillView.weaponPreview) shownRow = enhancedRow;
                  }
                }
              }
              return (
                <SkillRow
                  key={rowKey}
                  id={rowKey}
                  row={shownRow}
                  entries={knowledgeEntries}
                  attackType={student.attackType}
                  enhancement={enhancement}
                  onTogglePreview={() => updateSkillView((view) => ({ weaponPreview: !view.weaponPreview }))}
                  materials={skillStepMaterials}
                  materialsOpen={skillView.openMaterials.includes(rowKey)}
                  onToggleMaterials={() =>
                    updateSkillView((view) => ({
                      openMaterials: view.openMaterials.includes(rowKey)
                        ? view.openMaterials.filter((key) => key !== rowKey)
                        : [...view.openMaterials, rowKey],
                    }))
                  }
                  cumulative={skillView.cumulativeMaterials}
                  onCumulativeChange={(cumulativeMaterials) => updateSkillView(() => ({ cumulativeMaterials }))}
                  onLevelChange={(value) => updateState(skillFieldForSlot(row.skill.slot), value)}
                />
              );
            })
          )}
        </div>
      </section>

      <div className="mt-6 grid items-start gap-y-6 md:grid-cols-2 md:gap-x-4">
        <section className="flex min-w-0 flex-col">
          <SectionHeading title={t.weapon} />
          <div className="flex items-center rounded-lg bg-v2-surface px-v2-block-p py-3">
            <div className="grid w-full grid-cols-[9.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 max-[767px]:grid-cols-[8.5rem_minmax(0,1fr)]">
              <div className="relative flex h-[4.75rem] min-h-0 min-w-0 items-center justify-center rounded-md bg-v2-inset max-[767px]:h-[4.25rem]">
                {student.catalog?.weapon.imageUrl ? <img src={student.catalog.weapon.imageUrl} alt={student.catalog.weapon.name} lang={student.catalog.weapon.nameLang} className="h-full w-full object-contain" /> : null}
                <span className="absolute right-2 bottom-1.5 inline-flex items-center gap-px" {...(resolved.weaponStar > 0 ? { role: "img", "aria-label": t.weaponStars({ stars: resolved.weaponStar }) } : {})}>
                  {/* biome-ignore lint/suspicious/noArrayIndexKey: decorative stars have no state and are added or removed as the weapon tier changes. */}
                  {Array.from({ length: Math.max(0, resolved.weaponStar) }, (_, index) => <StarIcon key={index} className="size-3.5 text-v2-perk" aria-hidden="true" />)}
                  {resolved.weaponStar === 0 ? <span className="text-xs leading-[1.43] text-v2-fg-secondary">{t.weaponLocked}</span> : null}
                </span>
              </div>
              <div className="min-w-0">
                <strong lang={student.catalog?.weapon.nameLang} className={`mb-1 block ${language === "en" ? "break-words hyphens-auto md:max-xl:text-xs" : "truncate"} text-sm leading-[1.43] font-semibold text-v2-fg`}>{student.catalog?.weapon.name}</strong>
                <div className="w-[129px] max-w-full [&>label]:!gap-0 [&_label_span]:!leading-[1.43]">
                  <RangeSlider className="!w-full" layout="stacked" label={t.levelShort} accessibleLabel={t.level} value={resolved.weaponLevel} min={resolved.weaponStar > 0 ? 1 : 0} max={getWeaponLevelMaxByTier(resolved.tier)} disabled={resolved.weaponStar === 0} disabledAppearance="track" onChange={(value) => updateState("weaponLevel", value)} />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="flex min-w-0 flex-col">
          <SectionHeading title={t.equipment} />
          <div className="grid flex-1 grid-cols-3 gap-y-3 gap-x-4 rounded-lg bg-v2-surface px-v2-block-p py-3 max-[767px]:gap-x-3">
            {student.equipments.map((category, index) => {
              const key = ["equip1", "equip2", "equip3"][index] as "equip1" | "equip2" | "equip3";
              const levelKey = `${key}Level` as "equip1Level" | "equip2Level" | "equip3Level";
              const availableEquipmentTiers = catalog.equipment.filter((equipment) => equipment.category === category);
              const maxTier = availableEquipmentTiers.length > 0 ? Math.max(...availableEquipmentTiers.map((equipment) => equipment.tier)) : null;
              const selectedEquipment = availableEquipmentTiers.find((equipment) => equipment.tier === resolved[key]);
              const equipmentLabel = (language === "en" ? gameTerms.en.equipmentType : EQUIPMENT_TYPE_LABELS)[category] ?? t.equipment;
              const unlockLevel = getEquipmentSlotUnlockLevel(index);
              const locked = resolved.level < unlockLevel;
              return (
                <div key={key} className="flex min-w-0 flex-col gap-1">
                  <div className="relative flex aspect-[16/9] items-center justify-center overflow-hidden rounded-md bg-v2-inset">
                    {selectedEquipment ? <img src={equipmentImageUrl(selectedEquipment.uid)} alt={selectedEquipment.name} lang={selectedEquipment.nameLang} className={`size-10 -translate-y-1 object-contain ${locked ? "opacity-40" : ""}`} /> : null}
                    <span className="absolute bottom-1.5 left-2 text-xs leading-[1.43] text-v2-fg-secondary md:max-xl:[&:lang(en)]:left-1 md:max-xl:[&:lang(en)]:text-[0.625rem] md:max-xl:[&:lang(en)]:tracking-tight">{equipmentLabel}</span>
                  </div>
                  {locked ? (
                    <p className="flex min-h-12 items-start gap-1 pt-1 text-xs leading-[1.43] text-v2-fg-tertiary"><LockClosedIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" /><span className="break-keep">{t.equipmentLocked({ level: unlockLevel })}</span></p>
                  ) : selectedEquipment && maxTier !== null ? (
                  <div className="flex flex-col [&>label]:grid-cols-[auto_minmax(0,1fr)_20px] [&_label_span]:!leading-[1.43]">
                      <RangeSlider label={t.tier} accessibleLabel={t.equipmentTier({ name: equipmentLabel })} value={resolved[key]} min={1} max={maxTier} showValue onChange={(value) => {
                        const maxLevel = getEquipmentMaxLevel(catalog, category, value);
                        setSaved(false);
                        setEdits((current) => ({ ...current, [key]: value, [levelKey]: maxLevel }));
                      }} valueClassName="text-[13px]" />
                      <RangeSlider label={t.levelShort} accessibleLabel={t.equipmentLevel({ name: equipmentLabel })} value={resolved[levelKey]} min={1} max={selectedEquipment.maxLevel} showValue onChange={(value) => updateState(levelKey, value)} valueClassName="text-[13px]" />
                    </div>
                  ) : (
                    <StudentPreparingState compact />
                  )}
                </div>
              );
            })}
            {student.catalog?.gear ? (
              <div className="col-span-3 flex items-center gap-2 border-t border-v2-divider pt-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-v2-inset"><SparklesIcon className="size-4 text-v2-fg-tertiary" aria-hidden="true" /></span>
                <div lang={student.catalog.gear.nameLang} className="min-w-0 flex-1 [&>label]:grid-cols-[auto_minmax(0,1fr)_20px] [&_label_span]:!leading-[1.43]">
                  <RangeSlider label={student.catalog.gear.name} value={resolved.equipSpecial} valuePrefix="T" min={0} max={2} showValue onChange={(value) => updateState("equipSpecial", value)} />
                  {selectedGearTier && resolved.bond < selectedGearTier.openFavorLevel ? (
                    <p lang={student.catalog.gear.nameLang ? language : undefined} className="mt-0.5 text-xs leading-[1.43] text-v2-fg-tertiary">{t.gearApplies({ rank: selectedGearTier.openFavorLevel })}</p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {deepCounsel.status !== "none" ? (
        <section className="mt-6">
          <SectionHeading title={t.deepCounsel} titleLang={language === "en" ? "ja" : undefined} />
          <StudentDeepCounselSection
            key={student.uid}
            read={deepCounsel}
            step={deepCounselStep}
            onStepChange={(step) => setDeepCounselView({ studentUid: student.uid, step })}
          />
        </section>
      ) : null}

      {/* 학생 평가 요약 is the centre column's last section, after the in-game information (능력치 to 장비). */}
      {gradingSummary ? (
        <section className="mt-6">
          <SectionHeading title={t.reviewSummary}>
            <Link to={`/students/${student.uid}/gradings`} className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-xs leading-[1.43] font-medium text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg active:bg-v2-filled-hover v2-interaction-transition">
              {t.allReviews}
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          </SectionHeading>
          {gradingSummary}
        </section>
      ) : null}
    </>
  );
}

function SectionHeading({ title, titleLang, children }: { title: string; titleLang?: string; children?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
      <h2 lang={titleLang} className="text-base leading-[1.4] font-semibold text-v2-fg" style={{ fontFamily: 'Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }}>{title}</h2>
      {children}
    </div>
  );
}

export function GrowthSummaryRow({
  growth,
  abilityReleaseDisabledReason,
}: {
  growth: ReturnType<typeof resolveStudentCalculatorState>;
  abilityReleaseDisabledReason: string | null;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  return (
    <p className="flex min-w-0 flex-auto flex-wrap items-center gap-x-[10px] gap-y-[2px] text-[13px] leading-[1.43] text-v2-fg-secondary tabular-nums">
      <span className="inline-flex items-center gap-[3px] whitespace-nowrap font-semibold text-v2-fg">{growth.tier <= 5 ? `★${growth.tier}` : <><img src="/icons/exclusive_weapon.png" alt="" className="size-3.5 shrink-0" />{growth.tier - 5}</>}</span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">Lv. <strong className="font-semibold text-v2-fg">{growth.level}</strong></span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{t.bond} <strong className="font-semibold text-v2-fg">{growth.bond}</strong></span>
      {abilityReleaseDisabledReason === null ? <span className={`inline-flex items-center gap-1.5 ${language === "en" ? "flex-wrap" : "whitespace-nowrap"}`}>{t.abilityRelease} {t.abilityHp} <strong className="font-semibold text-v2-fg">{growth.abilityHp}</strong> · {t.stats.attack} <strong className="font-semibold text-v2-fg">{growth.abilityAtk}</strong> · {t.stats.heal} <strong className="font-semibold text-v2-fg">{growth.abilityHeal}</strong></span> : null}
    </p>
  );
}

function initialSkillViewState(studentUid: string): SkillViewState {
  return { studentUid, openMaterials: [], cumulativeMaterials: false, weaponPreview: false };
}

/**
 * The 고유무기 enhancement of a skill row: applied once the page's star reaches the stage; below it, available to look
 * at, or being looked at (preview).
 */
type SkillRowEnhancement = { stage: number; state: "applied" | "available" | "preview" };

function SkillRow({
  id, row, entries, attackType, enhancement, onTogglePreview, materials, materialsOpen, onToggleMaterials,
  cumulative, onCumulativeChange, onLevelChange,
}: {
  id: string;
  row: DisplayedStudentSkill;
  entries: PublicKnowledgeEntry[];
  attackType: Attack;
  enhancement: SkillRowEnhancement | null;
  onTogglePreview: () => void;
  materials: StudentSkillStepMaterials;
  materialsOpen: boolean;
  onToggleMaterials: () => void;
  cumulative: boolean;
  onCumulativeChange: (cumulative: boolean) => void;
  onLevelChange: (value: number) => void;
}) {
  const t = messages[useSiteLanguage()];
  const { skill } = row;
  const materialsId = `student-skill-materials-${id}`;
  const materialsView = selectSkillMaterials(materials, skill.slot, skill.selectedLevel, cumulative);
  return (
    <div data-skill-row className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-[14px] gap-y-1 px-0 pt-[14px] pb-[15px] first:pt-0 last:pb-0 md:grid-cols-[2.5rem_minmax(0,1fr)_9.5rem]">
      <StudentSkillIcon attackType={attackType} iconUrl={skill.iconUrl} size="sm" plus={enhancement !== null && enhancement.state !== "available"} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs leading-[1.43] text-v2-fg-tertiary">{t.skillSlots[skill.slot]}</span>
          {enhancement ? <WeaponEnhancementChip enhancement={enhancement} onToggle={onTogglePreview} /> : null}
        </div>
        <SkillName
          name={skill.name}
          lang={skill.nameLang}
          cost={exSkillCost(skill, skill.slot, skill.selectedLevel)}
          className="text-sm leading-[1.43] font-semibold text-v2-fg"
        />
        {row.showsOwnDescription ? <SkillDescription skill={skill} entries={entries} /> : null}
        {row.linkedSkills.map((linked) => (
          <LinkedSkill key={linked.skill.uid} linked={linked} slot={skill.slot} level={skill.selectedLevel} entries={entries} />
        ))}
      </div>
      {/* One line on a phone; from md a column of the level, the slider and 재료, which fits beside the description. */}
      <div className="col-span-2 flex flex-wrap items-center gap-x-[10px] gap-y-1.5 max-md:mt-1 md:col-span-1 md:flex-col md:flex-nowrap md:items-stretch md:gap-y-1">
        <div className="min-w-28 flex-1 md:order-2 md:min-w-0 md:flex-none">
          <RangeSlider hideLabel showValue={false} label={t.level} accessibleLabel={t.skillLevel({ skill: skill.name })} value={skill.selectedLevel} min={1} max={skill.maxLevel} onChange={onLevelChange} />
        </div>
        <span aria-hidden="true" className="flex items-center text-xs leading-[1.43] whitespace-nowrap text-v2-fg-tertiary md:order-1 md:justify-between">
          {t.level}<span className="ml-1 min-w-4 text-right text-sm font-semibold text-v2-fg tabular-nums">{skill.selectedLevel}</span>
        </span>
        <div className="flex md:order-3">
          <SkillMaterialsChip panelId={materialsId} view={materialsView} open={materialsOpen} onToggle={onToggleMaterials} />
        </div>
      </div>
      {/* Below the slider, so a panel that grows with the level never moves the slider under the finger. */}
      {materialsOpen ? (
        <SkillMaterialsPanel id={materialsId} skillName={skill.name} view={materialsView} cumulative={cumulative} onCumulativeChange={onCumulativeChange} />
      ) : null}
    </div>
  );
}

/**
 * The 고유무기 stage that enhances a skill, beside its slot label: a toggle to look at the enhanced skill below that
 * stage, a fixed "on" mark from it. The exclusive weapon icon stands for 고유무기, as in the growth summary.
 */
function WeaponEnhancementChip({ enhancement, onToggle }: { enhancement: SkillRowEnhancement; onToggle: () => void }) {
  const t = messages[useSiteLanguage()];
  const on = enhancement.state !== "available";
  const className = `inline-flex h-5 items-center gap-[3px] rounded-[5px] pr-[7px] pl-[5px] text-xs leading-[1.43] whitespace-nowrap tabular-nums ${on ? "bg-v2-fg font-semibold text-v2-surface" : "bg-v2-inset font-medium text-v2-fg-secondary"}`;
  const content = (
    <>
      <img src="/icons/exclusive_weapon.png" alt="" className="size-[13px] shrink-0" />
      {t.weaponEnhancement({ stage: enhancement.stage })}
    </>
  );
  // The negative margin keeps the chip from making the slot label's line taller.
  if (enhancement.state === "applied") {
    return (
      <span className={`-my-0.5 ${className}`}>
        <span className="sr-only">{t.weaponEnhancementLabel({ stage: enhancement.stage })}</span>
        <span aria-hidden="true" className="contents">{content}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t.weaponEnhancementLabel({ stage: enhancement.stage })}
      onClick={onToggle}
      className={`relative -my-0.5 cursor-pointer before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] v2-interaction-transition ${className} ${v2FocusRing}`}
    >
      {content}
    </button>
  );
}

type SkillMaterialsView = ReturnType<typeof selectSkillMaterials>;

/**
 * Opens a skill row's 재료, with the picture of its first item. It sits with the level that chooses the materials.
 */
function SkillMaterialsChip({ panelId, view, open, onToggle }: {
  panelId: string;
  view: SkillMaterialsView;
  open: boolean;
  onToggle: () => void;
}) {
  const t = messages[useSiteLanguage()];
  const firstItem = view.kind === "items" ? view.items[0] : undefined;
  const iconUrl = firstItem ? resourceThumbImageSrc(firstItem.uid, firstItem.type) : null;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={onToggle}
      className={`relative inline-flex h-5 cursor-pointer items-center gap-[3px] rounded-[5px] bg-v2-inset pr-[5px] pl-[5px] text-xs leading-[1.43] font-medium whitespace-nowrap text-v2-fg before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-[''] hover:bg-v2-hover v2-interaction-transition ${v2FocusRing}`}
    >
      {iconUrl ? <img src={iconUrl} alt="" className="size-4 shrink-0 object-contain" /> : null}
      {t.materials}
      <ChevronDownIcon className={`size-3 shrink-0 text-v2-fg-secondary ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
  );
}

/**
 * The opened 재료 of a skill row: the level-up into the selected level (at level 1, the first one), or with 누적 all
 * from level 1. The items are beside the range, below it on a phone. A long description can put the panel off the screen
 * from its chip, so opening it scrolls just far enough to show it.
 */
function SkillMaterialsPanel({ id, skillName, view, cumulative, onCumulativeChange }: {
  id: string;
  skillName: string;
  view: SkillMaterialsView;
  cumulative: boolean;
  onCumulativeChange: (cumulative: boolean) => void;
}) {
  const t = messages[useSiteLanguage()];
  const range = t.materialsRange({ from: view.fromLevel, to: view.toLevel });
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    panelRef.current?.scrollIntoView?.({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, []);
  return (
    <div ref={panelRef} id={id} className="scroll-mb-[calc(var(--mobile-nav-height)+4.75rem)] lg:scroll-mb-4 col-span-2 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 md:col-start-2 md:flex-nowrap md:items-start">
      <span className="text-xs whitespace-nowrap text-v2-fg-tertiary tabular-nums md:leading-8">{range}</span>
      {view.kind === "items" ? (
        <ul aria-label={t.materialsOf({ skill: skillName, range })} className="flex min-w-0 flex-1 flex-wrap gap-1 max-md:order-last max-md:basis-full">
          {view.items.map((item) => (
            <li key={`${item.type}:${item.uid}`} className="flex">
              <ResourceThumb
                itemUid={item.uid}
                resourceType={item.type}
                name={item.name}
                nameLanguage={item.nameLanguage}
                rarity={item.rarity}
                quantity={item.amount}
                size="drop"
                labelPlacement="inset"
                nameTooltip
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="min-w-0 flex-1 text-xs text-v2-danger max-md:order-last max-md:basis-full md:leading-8">{t.materialsFailed}</p>
      )}
      <div className="ml-auto flex shrink-0">
        <Switch id={`${id}-cumulative`} label={t.cumulative} size="sm" layout="inline" checked={cumulative} onCheckedChange={onCumulativeChange} />
      </div>
    </div>
  );
}

function LinkedSkill({ linked, slot, level, entries }: {
  linked: DisplayedLinkedStudentSkill;
  slot: StudentSkillTypeEnum;
  level: number;
  entries: PublicKnowledgeEntry[];
}) {
  const language = useSiteLanguage();
  const { skill, link } = linked;
  return (
    <div className="mt-3 pl-4">
      <span className="text-xs leading-[1.43] text-v2-fg-tertiary">
        {link.kind === "additional" ? messages[language].additionalSkill : getSkillSelectionConditionLabel(link.condition, language)}
      </span>
      <SkillName name={skill.name} lang={skill.nameLang} cost={exSkillCost(skill, slot, level)} className="text-sm leading-[1.43] text-v2-fg" />
      <SkillDescription skill={{ ...skill, selectedLevel: level }} entries={entries} />
      {linked.linkedSkills.map((child) => (
        <LinkedSkill key={child.skill.uid} linked={child} slot={slot} level={level} entries={entries} />
      ))}
    </div>
  );
}

function exSkillCost(
  skill: Pick<StudentCalculatorSource["skills"][number], "levels">,
  slot: StudentSkillTypeEnum,
  level: number,
): number | null {
  if (slot !== "ex") return null;
  return skill.levels.find((candidate) => candidate.level === level)?.cost ?? null;
}

function SkillName({ name, lang, cost, className }: { name: string; lang?: string; cost: number | null; className?: string }) {
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <strong lang={lang} className={className}>{name}</strong>
      {cost !== null && (
        <span className="shrink-0 rounded-sm bg-v2-inset px-1 py-px text-[10px] leading-3.5 font-semibold text-v2-fg-tertiary">
          COST <span className="text-xs font-bold tabular-nums text-v2-fg">{cost}</span>
        </span>
      )}
    </div>
  );
}

function SkillDescription({ skill, entries }: { skill: Parameters<typeof renderStudentSkillDescriptionParts>[0] & { descriptionLang?: string }; entries: PublicKnowledgeEntry[] }) {
  const parts = renderStudentSkillDescriptionParts(skill);
  if (!parts) return null;
  return <p lang={skill.descriptionLang} className="mt-1 whitespace-pre-line text-sm leading-[1.6] text-v2-fg-secondary"><KnowledgeAnnotatedDescription parts={parts} entries={entries} /></p>;
}

function skillFieldForSlot(slot: StudentSkillTypeEnum): "skillEx" | "skillNormal" | "skillEnhanced" | "skillSub" {
  if (slot === "ex") return "skillEx";
  if (slot === "public") return "skillNormal";
  if (slot === "passive") return "skillEnhanced";
  return "skillSub";
}
