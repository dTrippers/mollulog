import { parseTimelineExtractionResult } from "@dtrippers/mollulog-sdk";
import type { ActionFunctionArgs } from "react-router";
import { completeExtraction } from "~/models/timeline-extraction.server";
import {
  handleWorkerRequest,
  leaseAnswer,
  requiredString,
} from "./timeline-extractor._components/worker-request.server";

export const action = (args: ActionFunctionArgs) =>
  handleWorkerRequest(
    args,
    "internal.timeline-extractions.result",
    (body, params) => ({
      uid: requiredString(params, "uid"),
      leaseToken: requiredString(body, "leaseToken"),
      result: parseTimelineExtractionResult(body.result),
    }),
    async (env, input, ctx) => leaseAnswer(await completeExtraction(env, input, { ctx })),
  );
