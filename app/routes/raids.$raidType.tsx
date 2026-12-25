import type { LoaderFunctionArgs } from "react-router";
import { Outlet, redirect } from "react-router";
import { createPageErrorBoundary } from "~/components/features/layout";
import { useSiteLanguage } from "~/contexts/SiteLanguageContext";
import { raidTypeToParam, SEASON_PAGE_RAID_TYPES } from "~/domain/raid";
import { routeError } from "~/lib/http-errors";
import { defineMessages } from "~/lib/messages";

// Valid URL path params (dash-format): the raid types that have season pages. Any other type, such as `allied`, is 404.
const VALID_URL_PARAMS = SEASON_PAGE_RAID_TYPES.map(raidTypeToParam);

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const { raidType, seasonIndex } = params;

  if (!raidType) {
    throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
  }

  const dashParam = raidTypeToParam(raidType);
  const isKnownRaidType = VALID_URL_PARAMS.includes(raidType) || dashParam !== raidType;

  // A raid type has no page of its own, so the bare type path opens the raid list instead of an empty layout.
  if (isKnownRaidType && !seasonIndex) {
    return redirect("/raids");
  }

  // Valid dash-format param → child route handles it
  if (VALID_URL_PARAMS.includes(raidType)) {
    return null;
  }

  // Old underscore/internal format (e.g. "total_assault", "elimination") → redirect to dash format
  if (dashParam !== raidType) {
    return redirect(`/raids/${dashParam}/${seasonIndex}`, 301);
  }

  throw routeError(404, "raid.not_found", "총력전/대결전 정보를 찾을 수 없어요");
};

export default function RaidTypeLayout() {
  return <Outlet />;
}

const errorPage = defineMessages({
  ko: {
    title: "총력전 정보",
    description: "일본 서버에서 개최된 총력전/대결전의 최상위권 편성, 통계, 공략 영상 정보를 확인할 수 있어요",
  },
  en: {
    title: "Total Assault",
    description: "Top teams and stats from the Japanese server, plus raid videos, for Total Assault and Grand Assault.",
  },
});

const errorBoundaries = {
  ko: createPageErrorBoundary(errorPage.ko),
  en: createPageErrorBoundary(errorPage.en),
};

export function ErrorBoundary() {
  const LocalizedErrorBoundary = errorBoundaries[useSiteLanguage()];
  return <LocalizedErrorBoundary />;
}
