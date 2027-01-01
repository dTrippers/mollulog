import { parseTimelineExtractionProgress } from "@dtrippers/mollulog-sdk";
import type { ActionFunctionArgs } from "react-router";
import { saveExtractionProgress } from "~/models/timeline-extraction.server";
import { parseWorkerFrame, parseWorkerVideo } from "./timeline-extractor._components/worker-progress.server";
import {
  handleWorkerRequest,
  leaseAnswer,
  requiredString,
} from "./timeline-extractor._components/worker-request.server";

export const action = (args: ActionFunctionArgs) =>
  handleWorkerRequest(
    args,
    "internal.timeline-extractions.progress",
    (body, params) => ({
      uid: requiredString(params, "uid"),
      leaseToken: requiredString(body, "leaseToken"),
      progress: parseTimelineExtractionProgress(body.progress),
      frame: parseWorkerFrame(body.frame),
      video: parseWorkerVideo(body.video),
    }),
    async (env, input, ctx) => leaseAnswer(await saveExtractionProgress(env, input, { ctx })),
  );
