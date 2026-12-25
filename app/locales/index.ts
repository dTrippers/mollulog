import type { SiteLanguage } from "~/lib/site-language";
import * as en from "./en";
import * as ko from "./ko";

type SameKeys<Table> = { [Key in keyof Table]: string };

type GameTerms = {
  attackType: SameKeys<typeof ko.attackTypeLocale>;
  defenseType: SameKeys<typeof ko.defenseTypeLocale>;
  defenseTypeShort: SameKeys<typeof ko.defenseTypeShortLocale>;
  role: SameKeys<typeof ko.roleLocale>;
  terrain: SameKeys<typeof ko.terrainLocale>;
  contentType: SameKeys<typeof ko.contentTypeLocale>;
  difficulty: SameKeys<typeof ko.difficultyLocale>;
  raidType: SameKeys<typeof ko.raidTypeLocale>;
  timelineContentType: SameKeys<typeof ko.timelineContentTypeLocale>;
  schoolShort: SameKeys<typeof ko.schoolShortLocale>;
  tacticRole: SameKeys<typeof ko.tacticRoleLocale>;
  position: SameKeys<typeof ko.positionLocale>;
  equipmentType: SameKeys<typeof ko.equipmentTypeLocale>;
  campaignCategory: SameKeys<typeof ko.campaignCategoryLocale>;
  drillType: SameKeys<typeof ko.drillTypeLocale>;
  pickupGroupType: SameKeys<typeof ko.pickupGroupTypeLocale>;
  minigameType: Record<string, string | null>;
  recruitmentLabel: typeof ko.recruitmentLabelLocale;
};

/** Game terms in every site language, for screens that exist in more than one. */
export const gameTerms: Record<SiteLanguage, GameTerms> = {
  ko: {
    attackType: ko.attackTypeLocale,
    defenseType: ko.defenseTypeLocale,
    defenseTypeShort: ko.defenseTypeShortLocale,
    role: ko.roleLocale,
    terrain: ko.terrainLocale,
    contentType: ko.contentTypeLocale,
    difficulty: ko.difficultyLocale,
    raidType: ko.raidTypeLocale,
    timelineContentType: ko.timelineContentTypeLocale,
    schoolShort: ko.schoolShortLocale,
    tacticRole: ko.tacticRoleLocale,
    position: ko.positionLocale,
    equipmentType: ko.equipmentTypeLocale,
    campaignCategory: ko.campaignCategoryLocale,
    drillType: ko.drillTypeLocale,
    pickupGroupType: ko.pickupGroupTypeLocale,
    minigameType: ko.minigameTypeLabels,
    recruitmentLabel: ko.recruitmentLabelLocale,
  },
  en: {
    attackType: en.attackTypeLocale,
    defenseType: en.defenseTypeLocale,
    defenseTypeShort: en.defenseTypeShortLocale,
    role: en.roleLocale,
    terrain: en.terrainLocale,
    contentType: { ...en.eventTypeLocale, ...en.raidTypeLocale },
    difficulty: en.difficultyLocale,
    raidType: en.raidTypeLocale,
    timelineContentType: en.timelineContentTypeLocale,
    schoolShort: en.schoolShortLocale,
    tacticRole: en.tacticRoleLocale,
    position: en.positionLocale,
    equipmentType: en.equipmentTypeLocale,
    campaignCategory: en.campaignCategoryLocale,
    drillType: en.drillTypeLocale,
    pickupGroupType: en.pickupGroupTypeLocale,
    minigameType: en.minigameTypeLabels,
    recruitmentLabel: en.recruitmentLabelLocale,
  },
};
