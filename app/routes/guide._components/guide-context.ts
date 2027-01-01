import { useOutletContext } from "react-router";

// What the guide layout route (`guide.tsx`) gives its screens.
export type GuideOutletContext = { username: string | null };

export function useGuideContext(): GuideOutletContext {
  return useOutletContext<GuideOutletContext>();
}
