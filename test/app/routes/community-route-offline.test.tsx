/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import CommunityPage, { clientLoader } from "~/routes/community";

describe("community page", () => {
  it("shows the failure in place, not the error page, when the first page's stream breaks", async () => {
    const Stub = createRoutesStub([
      {
        path: "/community",
        Component: CommunityPage as never,
        loader: () => {
          const feed = Promise.reject(new Error("stream broke"));
          feed.catch(() => undefined);
          return { postTypes: [], hideRecruitmentOpinions: false, now: "2026-12-20T00:00:00.000Z", feed };
        },
      },
    ]);
    render(<Stub initialEntries={["/community"]} />);
    expect(await screen.findByText("피드를 불러오지 못했어요.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "학생 평가" })).toBeTruthy();
  });
});
