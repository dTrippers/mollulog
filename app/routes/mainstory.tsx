import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { STORY_SCREEN_PATHS } from "~/domain/story";

// The main story screen moved to /story/main for good; bookmarks and search results follow it there.
export const loader = async (_args: LoaderFunctionArgs) => {
  return redirect(STORY_SCREEN_PATHS.main, 301);
};
