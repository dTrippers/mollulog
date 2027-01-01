import type { ActionFunctionArgs } from "react-router";
import { releaseExtraction } from "~/models/timeline-extraction.server";
import {
  handleWorkerRequest,
  leaseAnswer,
  requiredString,
} from "./timeline-extractor._components/worker-request.server";

export const action = (args: ActionFunctionArgs) =>
  handleWorkerRequest(
    args,
    "internal.timeline-extractions.release",
    (body, params) => ({ uid: requiredString(params, "uid"), leaseToken: requiredString(body, "leaseToken") }),
    async (env, input, ctx) => leaseAnswer(await releaseExtraction(env, input, { ctx })),
  );
