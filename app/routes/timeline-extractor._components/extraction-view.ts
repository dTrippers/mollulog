// What the extractor's pages and their refresh read, and the extractor's addresses.
import type {
  TimelineExtraction,
  TimelineExtractionBoss,
  TimelineExtractionSummary,
} from "~/domain/timeline-extraction";
import type { UtcIsoString } from "~/lib/date-time";
import type { WalkthroughRouteStudent } from "../timelines._components/timeline-route-data.server";

export const TIMELINE_EXTRACTOR_PATH = "/timeline-extractor";

// The entry buttons of the screens that list videos post here to start one.
export const createTimelinePath = (youtubeId: string) => `${TIMELINE_EXTRACTOR_PATH}?video=${youtubeId}`;

export function extractionPagePath(uid: string): string {
  return `${TIMELINE_EXTRACTOR_PATH}/${uid}`;
}

export function extractionRefreshPath(uid: string): string {
  return `/api/timeline-extractions/${uid}`;
}

export type ExtractionView = {
  extraction: TimelineExtraction;
  // Every student the casts and parties name.
  students: WalkthroughRouteStudent[];
  bosses: TimelineExtractionBoss[];
  // The recent videos, read only for a failed extraction, whose page is the start screen.
  recent: TimelineExtractionSummary[];
  now: UtcIsoString;
};
