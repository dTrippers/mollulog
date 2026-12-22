import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { STORY_SCREEN_PATHS } from "~/domain/story";

export const loader = async (_args: LoaderFunctionArgs) => {
  return redirect(STORY_SCREEN_PATHS.main);
};
