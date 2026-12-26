/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { SignInProvider, useSignIn } from "~/contexts/SignInProvider";
import Unauthorized from "~/routes/unauthorized";
import EventShopUtility from "~/routes/utils.event-shop";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

function renderRoute(path: string, Component: () => React.JSX.Element) {
  const router = createMemoryRouter([{ path, Component }], { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

describe("unauthorized screen", () => {
  beforeEach(() => {
    installLayoutTestEnv();
  });

  it("asks for a sign-in and opens the sign-in sheet from its button", async () => {
    function UnauthorizedWithSheetState() {
      const { isSignInVisible } = useSignIn();
      return (
        <>
          <Unauthorized />
          <output>{isSignInVisible ? "sheet open" : "sheet closed"}</output>
        </>
      );
    }
    renderRoute("/unauthorized", () => (
      <SignInProvider>
        <UnauthorizedWithSheetState />
      </SignInProvider>
    ));

    expect((await screen.findByRole("heading", { level: 1, hidden: true })).className).toContain("sr-only");
    expect(screen.getAllByText("로그인 후 이용해주세요.")).toHaveLength(2);
    expect(screen.getByText("sheet closed")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "로그인" }));

    expect(screen.getByText("sheet open")).toBeTruthy();
  });
});

describe("event shop utility screen", () => {
  beforeEach(() => {
    installLayoutTestEnv();
  });

  it("explains that no event shop is open or upcoming", async () => {
    renderRoute("/utils/event-shop", EventShopUtility);

    expect((await screen.findByRole("heading", { level: 1, name: "이벤트 상점 계산기", hidden: true })).className).toContain(
      "sr-only",
    );
    expect(screen.getByText("이용 가능한 이벤트 상점이 없어요")).toBeTruthy();
    expect(screen.getByText("진행 중이거나 예정된 이벤트 상점이 생기면 여기에서 바로 이동할 수 있어요.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
