/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, describe, expect, it } from "@jest/globals";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import NotificationSettingsLink from "~/routes/edit._components/NotificationSettingsLink";

afterEach(cleanup);

describe("link from the profile screen to the notification settings", () => {
  it.each([
    [null, "Discord 연결되지 않음"],
    ["pending", "Discord 연결 확인 중"],
    ["active", "Discord 연결됨"],
    ["failed", "Discord 연결 실패"],
  ] as const)("shows the connection status %s as %s", (status, text) => {
    render(
      <MemoryRouter>
        <NotificationSettingsLink status={status} />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: `알림 설정 ${text}` });
    expect(link.getAttribute("href")).toBe("/notifications");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
