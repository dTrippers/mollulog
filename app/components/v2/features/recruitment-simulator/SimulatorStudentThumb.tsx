import { StudentThumb, type StudentThumbProps } from "~/components/v2/features/students/StudentThumb";
import { splitVisibleStudentName } from "~/components/v2/features/students/split-student-name";
import type { SimulationStudent } from "~/domain/recruitment-simulator";

type SimulatorStudentThumbProps = Omit<StudentThumbProps, "studentUid" | "name" | "variant"> & {
  student: Pick<SimulationStudent, "uid" | "name" | "nameLanguage">;
};

/** `StudentThumb` of a simulated student: the name over the portrait at the left, the variant above it. */
export function SimulatorStudentThumb({ student, ...props }: SimulatorStudentThumbProps) {
  const { name, variant } = splitVisibleStudentName(student.name);
  return (
    <StudentThumb
      studentUid={student.uid}
      name={name}
      variant={variant}
      nameLanguage={student.nameLanguage}
      showRecruitmentLabel={false}
      captionPlacement="overlay"
      fluid
      {...props}
    />
  );
}
