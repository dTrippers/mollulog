import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import {
  countStudentDirectoryFilterGroup,
  getStudentDirectoryFilterOptions,
  STUDENT_DIRECTORY_ACQUISITION_TYPES,
  STUDENT_DIRECTORY_ATTACK_TYPES,
  STUDENT_DIRECTORY_CLASSES,
  STUDENT_DIRECTORY_DEFENSE_TYPES,
  STUDENT_DIRECTORY_INITIAL_TIERS,
  STUDENT_DIRECTORY_POSITIONS,
  STUDENT_DIRECTORY_ROLES,
  STUDENT_DIRECTORY_SKILL_EFFECTS,
  STUDENT_DIRECTORY_TERRAIN_RANKS,
  studentDirectoryMessages,
  type StudentDirectoryFilterState,
  type StudentDirectoryPersonalState,
} from "~/domain/student-directory";
import { gameTextValue } from "~/lib/game-text";
import { defineMessages } from "~/lib/messages";
import { cn } from "~/lib/utils";
import { gameTerms } from "~/locales";
import { attackTypeColor, defenseTypeColor, roleColor } from "~/locales/ko";
import { terrainAdaptationIconUrl } from "~/models/assets";
import type { StudentDirectoryStudent } from "~/models/student-directory";
import { GameTextSpan } from "../../primitives/GameTextSpan";
import { ToggleChip } from "../../primitives/ToggleChip";
import { FilterGroupDisclosure } from "./FilterGroupDisclosure";
import { StarTierLabel } from "./StarTierLabel";

const messages = defineMessages({
  ko: {
    recruitment: "모집 여부",
    unaffiliated: "소속 없음",
    costume: "이격명",
    terrain: "지형 적성",
    weaponType: "무기 종류",
    cover: "엄폐",
    skillEffect: "스킬 효과",
    acquisition: "획득 유형",
    equipment: "장비",
    signIn: "로그인 후 사용 가능",
    signInDescription: "로그인 후 사용 가능: 로그인하고 내 기록으로 정렬·필터하기",
  },
  en: {
    recruitment: "Recruited",
    unaffiliated: "No Club",
    costume: "Variant",
    terrain: "Terrain Adaptation",
    weaponType: "Weapon Type",
    cover: "Cover",
    skillEffect: "Skill Effects",
    acquisition: "Availability",
    equipment: "Equipment",
    signIn: "Sign in to use",
    signInDescription: "Sign in to use: sort and filter by your own records",
  },
});
const TERRAINS = ["street", "outdoor", "indoor"] as const;

export function DirectoryFilterPanel({
  students,
  state,
  personalStatus,
  onChange,
  onRequestSignIn,
}: {
  students: StudentDirectoryStudent[];
  state: StudentDirectoryFilterState;
  personalStatus: StudentDirectoryPersonalState["status"];
  onChange: React.Dispatch<React.SetStateAction<StudentDirectoryFilterState>>;
  onRequestSignIn: () => void;
}) {
  const language = useSiteLanguage();
  const t = messages[language];
  const names = studentDirectoryMessages[language];
  const terms = gameTerms[language];
  const options = getStudentDirectoryFilterOptions(students, language);
  const personalDisabled = personalStatus !== "loaded";
  const toggle = <T extends string | number | boolean>(current: T[], value: T, pressed: boolean): T[] =>
    pressed ? (current.includes(value) ? current : [...current, value]) : current.filter((item) => item !== value);
  const toggleList = <
    K extends
      | "attackTypes"
      | "defenseTypes"
      | "classes"
      | "roles"
      | "recruitment"
      | "schools"
      | "positions"
      | "weaponTypes"
      | "cover"
      | "skillEffects"
      | "acquisitionTypes"
      | "initialTiers",
  >(
    key: K,
    value: StudentDirectoryFilterState[K][number],
    pressed: boolean,
  ) => onChange((current) => ({ ...current, [key]: toggle(current[key] as never[], value as never, pressed) }));
  const groupCount = (name: Parameters<typeof countStudentDirectoryFilterGroup>[0]) =>
    countStudentDirectoryFilterGroup(name, state);

  return (
    <div className="space-y-1 sm:space-y-2">
      <div className="space-y-2 pb-1 sm:pb-0">
        <StaticGroup title={names.group.attackType}>
          <ChipRow>
            {STUDENT_DIRECTORY_ATTACK_TYPES.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.attackTypes.includes(value)}
                onPressedChange={(pressed) => toggleList("attackTypes", value, pressed)}
              >
                <AttributeMark color={attackTypeColor[value]} />
                {terms.attackType[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </StaticGroup>
        <StaticGroup title={names.group.defenseType}>
          <ChipRow>
            {STUDENT_DIRECTORY_DEFENSE_TYPES.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.defenseTypes.includes(value)}
                onPressedChange={(pressed) => toggleList("defenseTypes", value, pressed)}
              >
                <AttributeMark color={defenseTypeColor[value]} />
                {terms.defenseTypeShort[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </StaticGroup>
        <StaticGroup title={names.group.role}>
          <ChipRow>
            {STUDENT_DIRECTORY_CLASSES.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.classes.includes(value)}
                onPressedChange={(pressed) => toggleList("classes", value, pressed)}
              >
                <AttributeMark color={roleColor[value]} />
                {terms.role[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </StaticGroup>
        <StaticGroup title={names.display.tacticRole}>
          <ChipRow>
            {STUDENT_DIRECTORY_ROLES.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.roles.includes(value)}
                onPressedChange={(pressed) => toggleList("roles", value, pressed)}
              >
                {terms.tacticRole[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </StaticGroup>
        <StaticGroup
          title={t.recruitment}
          action={personalStatus === "signed-out" ? <SignInAction onClick={onRequestSignIn} /> : null}
        >
          <ChipRow>
            {(["recruited", "unrecruited"] as const).map((value) => (
              <DirectoryToggleChip
                key={value}
                disabled={personalDisabled}
                pressed={!personalDisabled && state.recruitment.includes(value)}
                onPressedChange={(pressed) => toggleList("recruitment", value, pressed)}
              >
                {names.recruitment[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </StaticGroup>
      </div>

      <div>
        <FilterGroupDisclosure title={names.group.school} selectedCount={groupCount("schools")}>
          <ChipRow>
            {options.schools.map(({ value, label }) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.schools.includes(value)}
                onPressedChange={(pressed) => toggleList("schools", value, pressed)}
              >
                {label}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={names.sort.club} selectedCount={groupCount("clubUids")}>
          <div className="space-y-2 sm:space-y-3">
            {options.clubGroups
              .filter(({ school }) => state.schools.length === 0 || state.schools.includes(school))
              .map((group) => (
                <div key={group.school} className="space-y-1">
                  <h4 className="text-xs text-v2-fg-tertiary">{terms.schoolShort[group.school] ?? names.unknown}</h4>
                  <ChipRow>
                    {group.clubs.map(({ uid, label }) => (
                      <DirectoryToggleChip
                        key={uid}
                        pressed={state.clubUids.includes(uid)}
                        onPressedChange={(pressed) =>
                          onChange((current) => ({ ...current, clubUids: toggle(current.clubUids, uid, pressed) }))
                        }
                      >
                        <GameTextSpan text={label} />
                      </DirectoryToggleChip>
                    ))}
                  </ChipRow>
                </div>
              ))}
            <div className="space-y-1.5">
              <h4 className="text-xs text-v2-fg-tertiary">{t.unaffiliated}</h4>
              <ChipRow>
                <DirectoryToggleChip
                  pressed={state.unaffiliatedClub}
                  onPressedChange={(pressed) => onChange((current) => ({ ...current, unaffiliatedClub: pressed }))}
                >
                  {names.none}
                </DirectoryToggleChip>
              </ChipRow>
            </div>
          </div>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.costume} selectedCount={groupCount("costumes")}>
          <ChipRow>
            <DirectoryToggleChip
              pressed={state.baseCostume}
              onPressedChange={(pressed) => onChange((current) => ({ ...current, baseCostume: pressed }))}
            >
              {names.baseCostume.label}
            </DirectoryToggleChip>
            {options.costumes.map((costume) => {
              const value = gameTextValue(costume);
              return (
                <DirectoryToggleChip
                  key={value}
                  pressed={state.costumes.includes(value)}
                  onPressedChange={(pressed) =>
                    onChange((current) => ({ ...current, costumes: toggle(current.costumes, value, pressed) }))
                  }
                >
                  <GameTextSpan text={costume} />
                </DirectoryToggleChip>
              );
            })}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={names.group.position} selectedCount={groupCount("positions")}>
          <ChipRow>
            {STUDENT_DIRECTORY_POSITIONS.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.positions.includes(value)}
                onPressedChange={(pressed) => toggleList("positions", value, pressed)}
              >
                {terms.position[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.terrain} selectedCount={groupCount("terrain")}>
          <div className="space-y-2">
            {TERRAINS.map((field) => (
              <div key={field} className="space-y-1">
                <h4 className="text-xs text-v2-fg-tertiary">{terms.terrain[field]}</h4>
                <ChipRow>
                  {STUDENT_DIRECTORY_TERRAIN_RANKS.map((rank) => (
                    <DirectoryToggleChip
                      key={rank}
                      ariaLabel={names.terrainRank(terms.terrain[field], rank)}
                      pressed={state.terrain[field].includes(rank)}
                      onPressedChange={(pressed) =>
                        onChange((current) => ({
                          ...current,
                          terrain: { ...current.terrain, [field]: toggle(current.terrain[field], rank, pressed) },
                        }))
                      }
                    >
                      <img
                        src={terrainAdaptationIconUrl(rank)}
                        alt=""
                        aria-hidden="true"
                        className="size-4 shrink-0 object-contain sm:size-3.5"
                      />
                    </DirectoryToggleChip>
                  ))}
                </ChipRow>
              </div>
            ))}
          </div>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.weaponType} selectedCount={groupCount("weaponTypes")}>
          <ChipRow>
            {options.weaponTypes.map(({ value, label }) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.weaponTypes.includes(value)}
                onPressedChange={(pressed) => toggleList("weaponTypes", value, pressed)}
              >
                {label}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.cover} selectedCount={groupCount("cover")}>
          <ChipRow>
            {([true, false] as const).map((value) => (
              <DirectoryToggleChip
                key={String(value)}
                pressed={state.cover.includes(value)}
                onPressedChange={(pressed) => toggleList("cover", value, pressed)}
              >
                {value ? names.cover.usable : names.cover.unusable}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.skillEffect} selectedCount={groupCount("skillEffects")}>
          <ChipRow>
            {STUDENT_DIRECTORY_SKILL_EFFECTS.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.skillEffects.includes(value)}
                onPressedChange={(pressed) => toggleList("skillEffects", value, pressed)}
              >
                {names.skillEffect[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.acquisition} selectedCount={groupCount("acquisitionTypes")}>
          <ChipRow>
            {STUDENT_DIRECTORY_ACQUISITION_TYPES.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.acquisitionTypes.includes(value)}
                onPressedChange={(pressed) => toggleList("acquisitionTypes", value, pressed)}
              >
                {names.acquisition[value]}
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={names.sort.initialTier} selectedCount={groupCount("initialTiers")}>
          <ChipRow>
            {STUDENT_DIRECTORY_INITIAL_TIERS.map((value) => (
              <DirectoryToggleChip
                key={value}
                pressed={state.initialTiers.includes(value)}
                onPressedChange={(pressed) => toggleList("initialTiers", value, pressed)}
              >
                <StarTierLabel tier={value} />
              </DirectoryToggleChip>
            ))}
          </ChipRow>
        </FilterGroupDisclosure>
        <FilterGroupDisclosure title={t.equipment} selectedCount={groupCount("equipmentSlots")}>
          <div className="space-y-2">
            {options.equipmentSlots.map((slot, index) => {
              const slotNumber = index + 1;
              return (
                <div key={`slot-${slotNumber}`} className="space-y-1">
                  <h4 className="text-xs text-v2-fg-tertiary">
                    {t.equipment} {slotNumber}
                  </h4>
                  <ChipRow>
                    {slot.map(({ value, label }) => (
                      <DirectoryToggleChip
                        key={value}
                        pressed={state.equipmentSlots[index].includes(value)}
                        onPressedChange={(pressed) =>
                          onChange((current) => ({
                            ...current,
                            equipmentSlots: current.equipmentSlots.map((items, itemIndex) =>
                              itemIndex === index ? toggle(items, value, pressed) : items,
                            ) as StudentDirectoryFilterState["equipmentSlots"],
                          }))
                        }
                      >
                        {label}
                      </DirectoryToggleChip>
                    ))}
                  </ChipRow>
                </div>
              );
            })}
          </div>
        </FilterGroupDisclosure>
      </div>
    </div>
  );
}

export function StaticGroup({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleId = `student-directory-${title.replaceAll(" ", "-")}`;
  return (
    <section aria-labelledby={titleId} className="space-y-1.5 sm:space-y-0.5">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 id={titleId} className="text-sm font-semibold text-v2-fg-tertiary sm:text-xs">
          {title}
        </h3>
        {action}
      </div>
      <fieldset aria-labelledby={titleId} className="m-0 min-w-0 border-0 p-0">
        {children}
      </fieldset>
    </section>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-x-1.5 gap-y-1.5 sm:gap-x-0.5">{children}</div>;
}

export function DirectoryToggleChip({
  pressed,
  onPressedChange,
  disabled = false,
  ariaLabel,
  children,
}: {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <ToggleChip
      pressed={pressed}
      onPressedChange={onPressedChange}
      disabled={disabled}
      ariaLabel={ariaLabel}
      className="group min-h-8 shrink-0 justify-center bg-transparent px-0 hover:bg-transparent active:bg-transparent disabled:bg-transparent disabled:hover:bg-transparent sm:min-h-6 sm:min-w-0 sm:px-0 v2-interaction-transition"
    >
      <span
        className={cn(
          "inline-flex min-h-8 items-center justify-center rounded-md px-2.5 text-sm font-normal whitespace-nowrap sm:min-h-6 sm:min-w-0 sm:px-1.5 sm:text-[13px] v2-interaction-transition",
          pressed ? "bg-v2-selected text-v2-on-selected" : "bg-v2-inset text-v2-fg-secondary",
          !disabled && !pressed && "group-hover:bg-v2-filled-hover",
          !disabled && "group-active:bg-v2-filled-hover",
          disabled && "text-v2-fg-disabled",
        )}
      >
        {children}
      </span>
    </ToggleChip>
  );
}

export function AttributeMark({ color }: { color: string }) {
  return <span aria-hidden="true" className={cn("mr-1 inline-block h-3 w-0.5 rounded-full", `bg-v2-attr-${color}`)} />;
}

function SignInAction({ onClick }: { onClick: () => void }) {
  const t = messages[useSiteLanguage()];
  return (
    <button
      type="button"
      aria-label={t.signInDescription}
      onClick={onClick}
      className="min-h-6 cursor-pointer rounded-md px-1 text-xs text-v2-fg-secondary hover:bg-v2-hover hover:text-v2-fg active:bg-v2-filled-hover active:text-v2-fg v2-interaction-transition"
    >
      {t.signIn}
    </button>
  );
}
