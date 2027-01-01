/** @jest-environment jsdom */

import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import type { SiteLanguage } from "~/lib/site-language";
import { RaidChartRecordLine } from "~/routes/raids.$raidType.$seasonIndex._components/RaidChartMyRecord";
import type { RaidChartSaveStatus } from "~/routes/raids.$raidType.$seasonIndex._components/use-raid-chart-my-score";

jest.mock("react-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    Link: ({ to, children, ...props }: { to: string; children: ReactNode }) =>
      React.createElement("a", { ...props, href: to }, children),
  };
});

function show(language: SiteLanguage, status: RaidChartSaveStatus) {
  return render(
    <SiteLanguageProvider value={language}>
      <RaidChartRecordLine
        mode="record"
        server="kr"
        seasonIndex={88}
        showSeasonIndex={false}
        raidType="total_assault"
        defenseType="heavy"
        record={null}
        savedScore={null}
        inputEmpty={false}
        status={status}
        onRetry={() => {}}
        username="sensei"
      />
    </SiteLanguageProvider>,
  );
}

const rejected: RaidChartSaveStatus = { kind: "failed", message: "점수를 확인해주세요.", retryable: false };
const signedOut: RaidChartSaveStatus = { ...rejected, message: "로그인이 필요해요.", signedOut: true };

describe("a failed score save on the season chart", () => {
  it("asks an English page to sign in when the session ended, and to check the number when it was rejected", () => {
    const first = show("en", signedOut);
    expect(screen.getByRole("alert").textContent).toBe("Please sign in to continue.");
    first.unmount();

    const second = show("en", rejected);
    expect(screen.getByRole("alert").textContent).toBe("Couldn't save this score. Check the number.");
    second.unmount();

    show("en", { ...rejected, retryable: true });
    expect(screen.getByRole("alert").textContent).toBe("Couldn't save.Try again");
  });

  it("keeps the server's message on the Korean page", () => {
    const first = show("ko", signedOut);
    expect(screen.getByRole("alert").textContent).toBe("로그인이 필요해요.");
    first.unmount();

    show("ko", rejected);
    expect(screen.getByRole("alert").textContent).toBe("점수를 확인해주세요.");
  });
});
