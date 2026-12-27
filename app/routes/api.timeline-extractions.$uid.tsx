import type { LoaderFunctionArgs } from "react-router";
import {
  extractionNotFound,
  loadExtractionView,
  requireExtractorSensei,
} from "./timeline-extractor._components/route-data.server";

// What the page of a waiting or running extraction reads again.
export const loader = async ({ context, request, params }: LoaderFunctionArgs) => {
  const { env, ctx } = context.cloudflare;
  const sensei = await requireExtractorSensei(env, request, ctx);
  const view = params.uid ? await loadExtractionView(env, sensei.id, params.uid, ctx) : null;
  if (!view) throw extractionNotFound();
  return Response.json(view, { headers: { "Cache-Control": "private, no-store" } });
};
