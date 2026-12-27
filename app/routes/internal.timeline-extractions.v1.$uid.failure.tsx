import { isTimelineExtractionErrorCode } from "@dtrippers/mollulog-sdk";
import type { ActionFunctionArgs } from "react-router";
import { failExtraction } from "~/models/timeline-extraction.server";
import {
  handleWorkerRequest,
  InvalidWorkerBodyError,
  leaseAnswer,
  requiredString,
} from "./timeline-extractor._components/worker-request.server";

export const action = (args: ActionFunctionArgs) =>
  handleWorkerRequest(
    args,
    "internal.timeline-extractions.failure",
    (body, params) => {
      const { errorCode, retry } = body;
      if (!isTimelineExtractionErrorCode(errorCode) || typeof retry !== "boolean") {
        throw new InvalidWorkerBodyError("Invalid failure.");
      }
      return {
        uid: requiredString(params, "uid"),
        leaseToken: requiredString(body, "leaseToken"),
        errorCode,
        retry,
      };
    },
    async (env, input, ctx) => leaseAnswer(await failExtraction(env, input, { ctx })),
  );
