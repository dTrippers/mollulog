import type {
  StudentCalculatorCatalog,
  StudentCalculatorSource,
  StudentCalculatorState,
} from "~/domain/student-calculator";

// A student with only what StudentBasicInfo needs to render: no skills, equipment catalog, or gear.
export const student = {
  uid: "student",
  name: "학생",
  initialTier: 3,
  attackType: "explosive",
  equipments: ["hat"],
  studentVariant: {
    uid: "variant",
    isMulticlass: false,
    primaryStudent: { uid: "student", name: "학생" },
    students: [],
  },
  character: {
    uid: "character",
    studentVariants: [
      {
        uid: "variant",
        isMulticlass: false,
        primaryStudent: { uid: "student", catalog: { favorRewards: [] } },
        students: [],
      },
    ],
  },
  catalog: {
    statProfile: {
      growthType: "STANDARD",
      levelStats: [{ stat: "MAX_HP", level1: 100, level100: 1_000 }],
      fixedStats: [],
    },
    starBonuses: [],
    potentialBonuses: [],
    favorRewards: [],
    weapon: { name: "고유무기", description: null, imageUrl: null, growthType: "STANDARD", levelStats: [], stages: [] },
    gear: null,
    profile: {},
    terrainAdaptations: { street: "B", outdoor: "B", indoor: "B" },
    skillConfigurations: [],
  },
  skills: [],
} as unknown as StudentCalculatorSource;

export const catalog = {
  version: "test",
  statLevelInterpolationEndLevel: 100,
  statLevelInterpolations: [],
  equipment: [],
} as unknown as StudentCalculatorCatalog;

export const savedState: StudentCalculatorState = {
  level: null,
  tier: null,
  bond: 5,
  skillEx: null,
  skillNormal: null,
  skillEnhanced: null,
  skillSub: null,
  equip1: null,
  equip2: null,
  equip3: null,
  equip1Level: null,
  equip2Level: null,
  equip3Level: null,
  equipSpecial: null,
  weaponLevel: null,
  abilityHp: null,
  abilityAtk: null,
  abilityHeal: null,
};
