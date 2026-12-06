import type { ScannerJobStatusUpdate } from "./ScannerJobsPanel";

// Kept apart from the panel so modules without UI (the screen-share session) can tell the recent jobs to read the jobs
// again without loading the panel and its router.
export const SCANNER_JOBS_UPDATED_EVENT = "scanner-jobs-updated";

export function notifyScannerJobsChanged(update?: ScannerJobStatusUpdate) {
  window.dispatchEvent(
    new CustomEvent<ScannerJobStatusUpdate | undefined>(SCANNER_JOBS_UPDATED_EVENT, { detail: update }),
  );
}
