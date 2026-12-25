import { type LoaderFunctionArgs, redirect } from "react-router";
import { parseSiteAddress } from "~/lib/site-language";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const url = new URL(request.url);
  // The router puts the language prefix back on a redirect.
  const seasonPath = parseSiteAddress(url.pathname).sitePath.replace(/\/statistics\/?$/, "");

  return redirect(`${seasonPath}${url.search}`);
};

export default function RaidStatisticsRedirect() {
  return null;
}
