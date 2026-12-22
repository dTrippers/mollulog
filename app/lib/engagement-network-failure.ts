import { isRouteErrorResponse } from "react-router";
import type { CommunityEngagementFailedActionResult } from "~/models/community-engagement";

// A like or a comment whose request got no answer at all (the phone lost its connection) is answered here as the same
// failure data the server gives when it cannot save, so the screen restores its count or keeps the typed text and says
// so, instead of the whole page turning into an error page. A real answer that is an error (a thrown 400/404 Response)
// or a redirect is not a lost connection and goes on as it was.
export async function answerNetworkFailureAsData<T>(
  run: () => Promise<T>,
  targetUid: string,
): Promise<T | CommunityEngagementFailedActionResult> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Response || isRouteErrorResponse(error)) {
      throw error;
    }
    return { kind: "communityEngagementFailed", targetUid };
  }
}
