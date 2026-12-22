import { type LoaderFunctionArgs, redirect } from "react-router";
import { assertRaidSeasonPageType } from "./raids.$raidType.$seasonIndex._components/raid-season-route-guard";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  assertRaidSeasonPageType(params.raidType);
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/\/statistics\/?$/, "");

  return redirect(`${url.pathname}${url.search}`);
};

export default function RaidStatisticsRedirect() {
  return null;
}
