import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { claimExtraction } from "~/models/timeline-extraction.server";
import { handleWorkerRequest, requiredString } from "./timeline-extractor._components/worker-request.server";

export const action = (args: ActionFunctionArgs) =>
  handleWorkerRequest(
    args,
    "internal.timeline-extractions.claim",
    (body) => ({ workerId: requiredString(body, "workerId") }),
    async (env, _input, ctx) => data({ task: await claimExtraction(env, new Date(), { ctx }) }),
  );
