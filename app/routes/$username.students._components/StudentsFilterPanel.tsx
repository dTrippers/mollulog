import {
  AttributeMark,
  ChipRow,
  DirectoryToggleChip,
  StaticGroup,
} from "~/components/v2/features/students/DirectoryFilterPanel";
import { SearchInput } from "~/components/v2/primitives/SearchInput";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { trackGoogleAnalyticsEventIfAllowed } from "~/lib/google-analytics-events.client";
import { gameTerms } from "~/locales";
import { messages as studentsMessages } from "~/messages/recruited-students/students";
import {
  ATTACK_OPTIONS,
  DEFENSE_OPTIONS,
  POSITION_OPTIONS,
  ROLE_OPTIONS,
  STUDENTS_FILTER_SORTS,
  type StudentsFilterState,
  TACTIC_ROLE_OPTIONS,
} from "./students-filter";

type ListKey = "attackTypes" | "defenseTypes" | "roles" | "tacticRoles" | "positions";

function trackFilter(filter: string) {
  trackGoogleAnalyticsEventIfAllowed("filter_apply", { scope: "students", filter });
}

// The filter, search and sort controls of the recruited students screen. The Aside panel, the mobile sheet and the
// edit mode popover all show this one body.
export function StudentsFilterBody({
  state,
  onChange,
}: {
  state: StudentsFilterState;
  onChange: (updater: (current: StudentsFilterState) => StudentsFilterState) => void;
}) {
  const language = useSiteLanguage();
  const t = studentsMessages[language];
  const terms = gameTerms[language];
  const toggle = <K extends ListKey>(key: K, value: StudentsFilterState[K][number], pressed: boolean) => {
    if (state[key].includes(value as never) !== pressed) trackFilter(key);
    onChange((current) => ({
      ...current,
      [key]: pressed
        ? current[key].includes(value as never)
          ? current[key]
          : [...current[key], value]
        : current[key].filter((item) => item !== value),
    }));
  };

  return (
    <div className="space-y-2">
      <StaticGroup title={t.findByName}>
        <SearchInput
          value={state.search}
          onChange={(search) => onChange((current) => ({ ...current, search }))}
          aria-label={t.findByName}
          placeholder={t.studentName}
        />
      </StaticGroup>
      <StaticGroup title={t.attackType}>
        <ChipRow>
          {ATTACK_OPTIONS.map(({ value, color }) => (
            <DirectoryToggleChip
              key={value}
              pressed={state.attackTypes.includes(value)}
              onPressedChange={(pressed) => toggle("attackTypes", value, pressed)}
            >
              <AttributeMark color={color} />
              {terms.attackType[value]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
      <StaticGroup title={t.defenseType}>
        <ChipRow>
          {DEFENSE_OPTIONS.map(({ value, color }) => (
            <DirectoryToggleChip
              key={value}
              pressed={state.defenseTypes.includes(value)}
              onPressedChange={(pressed) => toggle("defenseTypes", value, pressed)}
            >
              <AttributeMark color={color} />
              {terms.defenseTypeShort[value]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
      <StaticGroup title={t.role}>
        <ChipRow>
          {ROLE_OPTIONS.map(({ value }) => (
            <DirectoryToggleChip
              key={value}
              pressed={state.roles.includes(value)}
              onPressedChange={(pressed) => toggle("roles", value, pressed)}
            >
              {terms.role[value]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
      <StaticGroup title={t.position}>
        <ChipRow>
          {POSITION_OPTIONS.map(({ value }) => (
            <DirectoryToggleChip
              key={value}
              pressed={state.positions.includes(value)}
              onPressedChange={(pressed) => toggle("positions", value, pressed)}
            >
              {terms.position[value]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
      <StaticGroup title={t.tacticRole}>
        <ChipRow>
          {TACTIC_ROLE_OPTIONS.map(({ value }) => (
            <DirectoryToggleChip
              key={value}
              pressed={state.tacticRoles.includes(value)}
              onPressedChange={(pressed) => toggle("tacticRoles", value, pressed)}
            >
              {terms.tacticRole[value]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
      <StaticGroup title={t.sort}>
        <ChipRow>
          {STUDENTS_FILTER_SORTS.map((sort) => (
            <DirectoryToggleChip
              key={sort}
              pressed={state.sort === sort}
              onPressedChange={(pressed) => {
                if (!pressed || state.sort === sort) return;
                trackFilter("sort");
                onChange((current) => ({ ...current, sort }));
              }}
            >
              {t.sorts[sort]}
            </DirectoryToggleChip>
          ))}
        </ChipRow>
      </StaticGroup>
    </div>
  );
}
