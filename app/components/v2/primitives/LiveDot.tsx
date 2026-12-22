import { cn } from "~/lib/utils";

// The red dot that marks something in progress (진행 중). It pulses slowly wherever it appears, and stops when the device
// asks for reduced motion. The text beside it carries the state, so the dot is hidden from screen readers.
export function LiveDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-1.5 shrink-0 rounded-full bg-v2-live motion-safe:animate-pulse", className)}
    />
  );
}
