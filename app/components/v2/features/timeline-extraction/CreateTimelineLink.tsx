import { ClockIcon } from "@heroicons/react/16/solid";
import { Link } from "react-router";
import { v2ButtonClassName } from "../../primitives/Button";

// Starts the extraction of a video from a list that shows it. It stands beside the video's own link, never inside it.
export function CreateTimelineLink({ to, className }: { to: string; className?: string }) {
  return (
    <Link to={to} className={v2ButtonClassName({ variant: "secondary", size: "sm", className })}>
      <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
      타임라인 만들기
    </Link>
  );
}
