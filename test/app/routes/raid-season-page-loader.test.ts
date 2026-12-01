import { describe, expect, it, jest } from "@jest/globals";
import type { LoaderFunctionArgs } from "react-router";

const loadRaidSeasonPage = jest.fn();
jest.mock("~/views/raid", () => ({ loadRaidSeasonPage }));

import { loader } from "~/routes/raids.$raidType.$seasonIndex";

function loaderArgs(params: { raidType?: string; seasonIndex?: string }): LoaderFunctionArgs {
  return {
    params,
    request: new Request(`https://mollulog.net/raids/${params.raidType}/${params.seasonIndex}`),
    context: { cloudflare: { env: {} } },
  } as unknown as LoaderFunctionArgs;
}

describe("raid season page loader", () => {
  // BAQL gives every allied season empty defense type sets, which made the season page crash with a 500.
  it("answers an allied season with the raid-not-found 404 without reading the season", async () => {
    await expect(loader(loaderArgs({ raidType: "allied", seasonIndex: "21" }))).rejects.toMatchObject({
      data: { error: { code: "raid.not_found" } },
      init: { status: 404 },
    });
    expect(loadRaidSeasonPage).not.toHaveBeenCalled();
  });
});
