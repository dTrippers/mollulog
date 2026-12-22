// Screen-share scans of this document whose stop the server has not answered yet. A scan is held from the moment it
// takes frames until any HTTP answer to its stop, so leaving the page still stops it whatever happened to the page's
// components meanwhile (another job opened, another scanner tab, a stop that kept failing). The server's stop is
// idempotent, so a beacon for a scan whose stop is still on its way does no harm.

const unanswered = new Set<string>();

export function liveScanStopUrl(jobUid: string): string {
  return `/api/ocr/jobs/${encodeURIComponent(jobUid)}/stop`;
}

/** Holds a scan until its stop is answered. */
export function holdLiveScanStop(jobUid: string): void {
  unanswered.add(jobUid);
}

/** Lets a scan go once the server answered its stop (or showed that it is no longer taking frames). */
export function releaseLiveScanStop(jobUid: string): void {
  unanswered.delete(jobUid);
}

/** The scans whose stop is not answered yet. */
export function unansweredLiveScanStops(): string[] {
  return [...unanswered];
}

/** Forgets every held scan; for tests that run several scans in one document. */
export function forgetLiveScanStops(): void {
  unanswered.clear();
}

/** Sends the stop of every held scan as a beacon, which the browser delivers after the page is gone. */
export function beaconLiveScanStops(): void {
  for (const jobUid of unanswered) navigator.sendBeacon(liveScanStopUrl(jobUid));
}

// One listener for the document, independent of the page's components.
if (typeof window !== "undefined") window.addEventListener("pagehide", beaconLiveScanStops);
