import { ArrowPathIcon } from "@heroicons/react/16/solid";
import { useRevalidator } from "react-router";
import { Button } from "~/components/v2/primitives/Button";
import { StatusNotice } from "~/components/v2/primitives/StatusNotice";

/**
 * English site only: a failed read of the names, so the "Name unavailable" below it is not taken for a missing name. It
 * reads the page again, or what `onRetry` reads for names that do not come with the page.
 */
export function NamesUnavailableNotice({
  className,
  onRetry,
  retrying = false,
}: {
  className?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const revalidator = useRevalidator();
  return (
    <StatusNotice
      tone="warning"
      className={className}
      action={
        <Button variant="text" size="sm" disabled={retrying || revalidator.state !== "idle"} onClick={onRetry ?? (() => revalidator.revalidate())}>
          <ArrowPathIcon className="size-3.5" aria-hidden="true" />
          Try again
        </Button>
      }
    >
      Couldn't load some names.
    </StatusNotice>
  );
}
