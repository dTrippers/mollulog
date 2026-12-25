/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { RaidRecordForm, type RaidRecordFormMode } from "~/components/v2/features/raid-records/RaidRecordForm";
import { V2Page } from "~/components/v2/layout/V2Page";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import { Terrain } from "~/graphql/graphql";
import { installLayoutTestEnv } from "../../layout/layout-test-env";

function editMode(bossName: string): RaidRecordFormMode {
  return {
    kind: "edit",
    season: {
      server: "kr",
      raidType: "total_assault",
      seasonIndex: 90,
      counterpartSeasonIndex: null,
      boss: { uid: "hod", name: bossName },
      terrain: Terrain.Outdoor,
      startAt: "2026-11-24T02:00:00.000Z",
      endAt: "2026-12-01T02:00:00.000Z",
      ongoing: false,
      displayDefenseTypes: ["heavy"],
      scoreDefenseTypes: [{ defenseType: "heavy", maxDifficulty: "torment" }],
      rankConfirmAt: "2026-12-01T15:00:00.000Z",
      recordUid: "record-90",
    } as Extract<RaidRecordFormMode, { kind: "edit" }>["season"],
    record: {
      uid: "record-90",
      scoreMode: "defense_type",
      scores: [{ defenseType: "heavy", score: 40_000_000 }],
      totalScore: null,
      rank: 1_234,
      rankStatus: "confirmed",
      memo: "",
      parties: [],
    } as Extract<RaidRecordFormMode, { kind: "edit" }>["record"],
  };
}

beforeEach(() => {
  installLayoutTestEnv();
});

describe("RaidRecordForm", () => {
  it("shows the boss name of a later read in place of one that could not be read", async () => {
    let bossName = "Name unavailable";
    function Page() {
      const mode = useLoaderData() as RaidRecordFormMode;
      return (
        <SiteLanguageProvider value="en">
          <V2Page width="wide">
            <RaidRecordForm
              mode={mode}
              students={[]}
              recruited={{}}
              now="2026-12-20T00:00:00.000Z"
              timeZone="Asia/Seoul"
              cancelTo="/"
            />
          </V2Page>
        </SiteLanguageProvider>
      );
    }
    const router = createMemoryRouter([
      { path: "/", loader: () => editMode(bossName), HydrateFallback: () => null, Component: Page },
    ]);
    render(<RouterProvider router={router} />);
    await screen.findByRole("button", { name: "Save" });
    expect(document.body.textContent).toContain("Name unavailable");

    bossName = "Hod";
    await act(() => router.revalidate());

    expect(document.body.textContent).not.toContain("Name unavailable");
    expect(document.body.textContent).toContain("Hod");
  });
});
