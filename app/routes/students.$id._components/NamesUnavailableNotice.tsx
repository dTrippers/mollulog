import { ArrowPathIcon } from "@heroicons/react/16/solid";
import { useRevalidator } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";

/** English site only: a failed read of the names, so the "Name unavailable" below it is not taken for a missing name. */
export function NamesUnavailableNotice({ className }: { className?: string }) {
  const revalidator = useRevalidator();
  return (
    <StatusNotice
      tone="warning"
      className={className}
      action={
        <Button variant="text" size="sm" disabled={revalidator.state !== "idle"} onClick={() => revalidator.revalidate()}>
          <ArrowPathIcon className="size-3.5" aria-hidden="true" />
          Try again
        </Button>
      }
    >
      Couldn't load some names.
    </StatusNotice>
  );
}
