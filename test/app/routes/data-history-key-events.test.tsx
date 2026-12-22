/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, describe, expect, it } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import { TimeZoneProvider } from "~/contexts/TimeZoneProvider";
import { getDeveloperScopeSummary } from "~/domain/mollulog-api-spec";
import type { ApiAuditEvent } from "~/models/mollulog-api";
import HistoryList from "~/routes/data-history._components/HistoryList";

afterEach(cleanup);

function keyEvent(overrides: Partial<ApiAuditEvent>): ApiAuditEvent {
  return {
    id: 1,
    kind: "key",
    createdAt: "2026-12-19T03:00:00.000Z",
    studentUid: null,
    source: "api_key",
    sourceRef: null,
    apiKeyUid: "key-1",
    apiKeyName: "동기화 도구",
    oauthApplicationUid: null,
    oauthApplicationName: null,
    scopes: null,
    disconnectReason: null,
    grantCreatedAt: null,
    beforeState: null,
    afterState: null,
    action: "issued",
    inventory: null,
    inventoryChanges: null,
    ...overrides,
  };
}

const currentKey = {
  scopes: ["account:read" as const, "account:write" as const],
  createdAt: "2026-01-10T03:00:00.000Z",
  expiresAt: "2027-01-10T03:00:00.000Z",
  revokedAt: null,
};

function renderEvents(events: ApiAuditEvent[]) {
  render(
    <TimeZoneProvider timeZone="Asia/Seoul">
      <HistoryList
        events={events}
        studentsByUid={{}}
        itemNamesByUid={{}}
        inventoryNamesByKey={{}}
        apiKeysByUid={{ "key-1": currentKey }}
      />
    </TimeZoneProvider>,
  );
}

describe("API key events in the data history", () => {
  it("shows an update with the scopes stored on the event, not the key's current scopes", () => {
    renderEvents([keyEvent({ action: "updated", scopes: ["profile"] })]);
    expect(screen.getByText("API 키 수정")).toBeTruthy();
    expect(screen.getByText(`${getDeveloperScopeSummary(["profile"])} · 2027/01/10 만료`)).toBeTruthy();
  });

  it("shows the issued date for a deletion with its stored scopes", () => {
    renderEvents([keyEvent({ action: "revoked", scopes: ["account:read"] })]);
    expect(screen.getByText("API 키 삭제")).toBeTruthy();
    expect(screen.getByText(`${getDeveloperScopeSummary(["account:read"])} · 2026/01/10 발급`)).toBeTruthy();
  });

  it("falls back to the key's current scopes for events written before events stored scopes", () => {
    renderEvents([keyEvent({ action: "issued", scopes: null })]);
    expect(screen.getByText("API 키 발급")).toBeTruthy();
    expect(screen.getByText(`${getDeveloperScopeSummary(currentKey.scopes)} · 2027/01/10 만료`)).toBeTruthy();
  });
});
