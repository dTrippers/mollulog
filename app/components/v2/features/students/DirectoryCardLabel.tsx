import { StarIcon } from "@heroicons/react/16/solid";
import { AttributeStripes } from "./AttributeStripes";
import { StudentThumb } from "./StudentThumb";
import { splitVisibleStudentName } from "./split-student-name";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { useDisplayTimeZone } from "~/contexts/TimeZoneProvider";
import { cn } from "~/lib/utils";
import { gameTextLang, gameTextValue } from "~/lib/game-text";
import { terrainAdaptationIconUrl } from "~/models/assets";
import { getStudentDirectoryLabel, type StudentDirectoryFilterState, type StudentDirectoryPersonalState } from "~/domain/student-directory";
import { messages } from "~/messages/students/directory-card-label";
import type { StudentDirectoryStudent } from "~/models/student-directory";

export function DirectoryCard({
  student,
  state,
  personal,
}: {
  student: StudentDirectoryStudent;
  state: StudentDirectoryFilterState;
  personal: StudentDirectoryPersonalState;
}) {
  const language = useSiteLanguage();
  const timeZone = useDisplayTimeZone();
  const label = getStudentDirectoryLabel(student, state.displayBy, state.sort, personal, timeZone, language);
  const nameLanguage = gameTextLang(student.name);
  const { name, variant } =
    student.name === null
      ? { name: messages[language].nameUnavailable, variant: null }
      : splitVisibleStudentName(gameTextValue(student.name));
  const labelLanguage = label?.language ?? (nameLanguage ? language : undefined);
  const scrimContent = label ? <ScrimContent student={student} label={label} /> : null;
  return (
    <StudentThumb
      studentUid={student.uid}
      name={name}
      variant={variant}
      nameLanguage={nameLanguage}
      relaxed
      linkTo={`/students/${student.uid}`}
      scrimLabel={
        scrimContent && labelLanguage ? (
          <span
            lang={labelLanguage}
            className={cn(
              "min-w-0 truncate",
              // Long English values, such as "Hyakkiyako", fit the 56px phone card at a smaller size.
              language === "en" && label && (label.narrowValue ?? label.value).length >= 9 && "max-sm:text-[0.5625rem] max-sm:tracking-tighter",
            )}
          >
            {scrimContent}
          </span>
        ) : (
          scrimContent
        )
      }
      scrimAriaLabel={label?.ariaLabel}
    />
  );
}

function ScrimContent({
  student,
  label,
}: {
  student: StudentDirectoryStudent;
  label: NonNullable<ReturnType<typeof getStudentDirectoryLabel>>;
}) {
  if (label.narrowValue !== undefined) {
    return (
      <>
        <span className="md:hidden">{label.narrowValue}</span>
        <span className="hidden md:inline">{label.value}</span>
      </>
    );
  }
  if (label.kind === "initialTier") {
    return <span className="inline-flex items-center gap-0.5"><StarIcon className="size-3 shrink-0" aria-hidden="true" /><span className="tabular-nums">{label.value}</span></span>;
  }
  if (label.kind === "personalTier") {
    return label.exclusiveWeapon ? (
      <span className="inline-flex items-center gap-0.5"><img src="/icons/exclusive_weapon.png" alt="" className="size-3 shrink-0" /><span className="tabular-nums">{label.value}</span></span>
    ) : (
      <span className="inline-flex items-center gap-0.5"><StarIcon className="size-3 shrink-0" aria-hidden="true" /><span className="tabular-nums">{label.value}</span></span>
    );
  }
  if (label.kind === "terrain") {
    return (
      <span className="inline-flex items-center gap-0.5">
        <img src={terrainAdaptationIconUrl(label.value as "SS" | "S" | "A" | "B" | "C" | "D")} alt="" aria-hidden="true" className="size-3 shrink-0 object-contain" />
      </span>
    );
  }
  if (label.kind === "attackType" || label.kind === "defenseType" || label.kind === "class") {
    return (
      <span className="[&>p]:text-v2-on-media [&>p]:text-[0.625rem] [&>p]:leading-4">
        <AttributeStripes
          attackType={label.kind === "attackType" ? student.attackType : null}
          defenseType={label.kind === "defenseType" ? student.defenseType : null}
          role={label.kind === "class" ? student.role : null}
        />
      </span>
    );
  }
  return <span className="tabular-nums">{label.value}</span>;
}
