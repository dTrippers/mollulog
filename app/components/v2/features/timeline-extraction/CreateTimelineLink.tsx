import { ClockIcon } from "@heroicons/react/16/solid";
import { Form } from "react-router";
import { v2ButtonClassName } from "../../primitives/Button";

// Starts the extraction of a video from a list that shows it. It stands beside the video's own link, never inside it.
// It posts, so that following or prefetching an address never starts an extraction.
export function CreateTimelineLink({ to, className }: { to: string; className?: string }) {
  return (
    <Form method="post" action={to} className="contents">
      <button type="submit" className={v2ButtonClassName({ variant: "secondary", size: "sm", className })}>
        <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
        타임라인 만들기
      </button>
    </Form>
  );
}
