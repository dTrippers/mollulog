/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";
import HistoryList from "~/routes/data-history._components/HistoryList";

describe("data history timestamps", () => {
  it("formats connection events and their original connection date in the display time zone", () => {
    const event = {
      kind: "connection",
      id: 7,
      action: "disconnected",
      source: "oauth_connection",
      createdAt: "2026-10-21T01:00:00.000Z",
      oauthApplicationUid: "app-uid",
      oauthApplicationName: "Roster Tool",
      scopes: ["profile"],
      grantCreatedAt: "2026-10-20T01:00:00.000Z",
      disconnectReason: "user",
    } as never;

    render(
      <TimeZoneProvider timeZone="America/Los_Angeles">
        <HistoryList
          events={[event]}
          studentsByUid={{}}
          itemNamesByUid={{}}
          inventoryNamesByKey={{}}
          apiKeysByUid={{}}
        />
      </TimeZoneProvider>,
    );

    expect(screen.getByRole("heading", { name: "2026/10/20" })).toBeTruthy();
    expect(screen.getByText("18:00")).toBeTruthy();
    expect(screen.getByText("프로필 보기 · 2026/10/19 연결")).toBeTruthy();
  });

  it("lists an API change of the owned resources with each item's name and quantities", () => {
    const event = {
      kind: "inventory",
      id: 9,
      source: "api",
      createdAt: "2026-12-17T03:00:00.000Z",
      inventory: "resource",
      inventoryChanges: [
        { type: "item", uid: "10", before: 320, after: 400 },
        { type: "equipment", uid: "10", before: 45, after: null },
        { type: "item", uid: "99", before: null, after: 1 },
      ],
      apiKeyUid: "key-1",
      apiKeyName: "Sync Tool",
      oauthApplicationUid: null,
      oauthApplicationName: null,
    } as never;

    render(
      <TimeZoneProvider timeZone="Asia/Seoul">
        <HistoryList
          events={[event]}
          studentsByUid={{}}
          itemNamesByUid={{}}
          inventoryNamesByKey={{ "item:10": "초급 활동 보고서", "equipment:10": "녹슨 스프링" }}
          apiKeysByUid={{}}
        />
      </TimeZoneProvider>,
    );

    expect(screen.getByRole("heading", { name: "보유 재화" })).toBeTruthy();
    expect(screen.getByText("3개 항목 변경")).toBeTruthy();
    expect(screen.getByText("Sync Tool")).toBeTruthy();
    expect(screen.getByText(/초급 활동 보고서/)).toBeTruthy();
    expect(screen.getByText(/녹슨 스프링/)).toBeTruthy();
    expect(screen.getByText("400개")).toBeTruthy();
    expect(screen.getByText("0개")).toBeTruthy();
  });
});
