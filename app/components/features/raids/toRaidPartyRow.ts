import { isRecruitedStudent, type RaidPartyStudentMap } from "~/domain/raid-party";
import type { ParsedRaidRankDocument } from "~/lib/ranks/ranks";
import type { RaidPartyRow } from "./RaidPartyCard";

export {
  buildRaidPartyStudentMap,
  getMaxLevelAt,
  isRecruitedStudent,
  isRepresentativeStudent,
  type RaidPartyStudentInfo,
  type RaidPartyStudentMap,
} from "~/domain/raid-party";

export function toRaidPartyRow({
  party,
  allStudents,
  maxLevel,
  recruitedStudentTiers,
  showUnrecruitedStudents = false,
  showLevel = true,
}: {
  party: ParsedRaidRankDocument["parties"][number];
  allStudents: RaidPartyStudentMap;
  maxLevel: number;
  recruitedStudentTiers?: Record<string, number>;
  showUnrecruitedStudents?: boolean;
  showLevel?: boolean;
}): RaidPartyRow {
  return {
    key: `party-${party.partyIndex}`,
    label: `${party.partyIndex + 1}편성`,
    slots: party.slots.map(({ studentUid, tier, level, isAssist, startingSkillOrder }) => {
      if (!studentUid) {
        return { uid: null };
      }

      const student = allStudents[studentUid];
      if (!student) {
        return { uid: null };
      }

      const isUnrecruited =
        showUnrecruitedStudents &&
        recruitedStudentTiers !== undefined &&
        !isRecruitedStudent(studentUid, student, recruitedStudentTiers);

      return {
        uid: studentUid,
        name: student.name,
        attackType: student.attackType,
        defenseType: student.defenseType,
        role: student.role,
        tier,
        level: showLevel && level && level < maxLevel ? level : undefined,
        startingSkillOrder,
        formIndex: student.formIndex,
        isAssist,
        grayscale: isUnrecruited,
        unrecruited: isUnrecruited,
      };
    }),
  };
}
