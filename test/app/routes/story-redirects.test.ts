import { describe, expect, it } from "@jest/globals";
import type { LoaderFunctionArgs } from "react-router";
import { loader as mainStoryLoader } from "~/routes/mainstory";
import { loader as storyIndexLoader } from "~/routes/story._index";

const args = {} as LoaderFunctionArgs;

describe("story redirects", () => {
  it("moves /mainstory to the main story screen for good", async () => {
    const response = (await mainStoryLoader(args)) as Response;
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/story/main");
  });

  it("opens /story on the main story screen", async () => {
    const response = (await storyIndexLoader(args)) as Response;
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/story/main");
  });
});
