/**
 * @jest-environment jsdom
 */
import "../../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ScreenNavigationFocusScope, V2Page } from "~/components/v2/layout";
import { RelationshipGiftScreen } from "~/routes/utils.relationship._components/RelationshipGiftScreen";
import { getRelationshipScreens } from "~/routes/utils.relationship._components/RelationshipShell";
import type { AllFavoriteItemsLoad } from "~/routes/utils.relationship._components/relationship-types";
import type { AllStudentsFavoriteItems } from "~/models/resource";
import { installLayoutTestEnv } from "../../components/v2/layout/layout-test-env";

const mockRevalidate = jest.fn<() => void>();
const readyItems = Promise.resolve({ status: "ready" as const, items: [] });

jest.mock("react-router", () => ({
  ...jest.requireActual<typeof import("react-router")>("react-router"),
  useRevalidator: () => ({ revalidate: mockRevalidate }),
}));

const gifts: AllStudentsFavoriteItems[] = [
  {
    itemUid: "gift-a",
    itemName: "선물 a",
    itemRarity: 3,
    favoriteLevels: { 3: { exp: 60, students: [{ uid: "student-a", name: "학생 a" }] } },
  },
];

function rejectedLoad(): Promise<AllFavoriteItemsLoad> {
  const promise = Promise.reject(new Error("Server Timeout"));
  promise.catch(() => undefined);
  return promise;
}

function GiftScreen({ items, stacked = false }: { items: Promise<AllFavoriteItemsLoad>; stacked?: boolean }) {
  return (
    <V2Page width="wide">
      <ScreenNavigationFocusScope>
      <RelationshipGiftScreen
        items={items}
        students={[]}
        screens={getRelationshipScreens(true)}
        isAuthenticated={false}
        ownedQuantities={null}
        writeMode="legacy"
        staleWriteBlocked={false}
        commonItemUids={[]}
        onSaveGiftPlans={() => undefined}
        stacked={stacked}
        onChooseAnotherGift={() => undefined}
        onClosePanel={() => undefined}
      />
      </ScreenNavigationFocusScope>
    </V2Page>
  );
}

function renderInRouter(Component: () => React.JSX.Element) {
  const router = createMemoryRouter([{ path: "/", Component, HydrateFallback: () => null }], {
    initialEntries: ["/"],
  });
  const view = render(<RouterProvider router={router} />);
  return { router, ...view };
}

describe("RelationshipGiftScreen", () => {
  beforeEach(() => {
    installLayoutTestEnv();
    mockRevalidate.mockReset();
  });

  it("shows an explicit failure for a rejected promise and recovers when retry revalidates", async () => {
    function FailingRoute() {
      const [items, setItems] = useState<Promise<AllFavoriteItemsLoad>>(rejectedLoad);
      mockRevalidate.mockImplementation(() =>
        setItems(Promise.resolve({ status: "ready", items: gifts })),
      );
      return <GiftScreen items={items} />;
    }
    const { router } = renderInRouter(FailingRoute);

    // The failure shows in the Aside list and in Main.
    expect(await screen.findAllByText("선물 정보를 불러오지 못했어요.")).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/Server Timeout|Unexpected Application Error/);

    fireEvent.click(screen.getAllByRole("button", { name: "다시 시도" })[0] as HTMLElement);
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("선물을 선택해 주세요")).toBeTruthy();
    expect(screen.queryByText("선물 정보를 불러오지 못했어요.")).toBeNull();
    router.dispose();
  });

  it("treats a failed load result like a rejected one", async () => {
    function ErrorResultRoute() {
      return <GiftScreen items={Promise.resolve({ status: "error" as const })} />;
    }
    const { router } = renderInRouter(ErrorResultRoute);

    expect(await screen.findAllByText("선물 정보를 불러오지 못했어요.")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "다시 시도" }).length).toBeGreaterThan(0);
    router.dispose();
  });

  it("asks to choose a gift in Main on a side-by-side layout and keeps the list in the Aside", async () => {
    function DesktopRoute() {
      return <GiftScreen items={readyItems} />;
    }
    const { router, container } = renderInRouter(DesktopRoute);
    await screen.findByText("선물을 선택해 주세요");

    expect(container.querySelector(".v2-main")?.textContent).toContain("선호 학생과 입력 수량을 여기에서 확인할 수 있어요.");
    router.dispose();
  });

  it("lists the gifts in Main on a stacked layout until one is chosen", async () => {
    function StackedRoute() {
      return <GiftScreen items={Promise.resolve({ status: "ready" as const, items: gifts })} stacked />;
    }
    const { router, container } = renderInRouter(StackedRoute);
    await screen.findByText("선물을 선호하는 학생을 확인하고 필요한 개수를 계산할 수 있어요");

    const main = container.querySelector(".v2-main");
    expect(main?.querySelector('button[aria-label^="선물 a,"]')).toBeTruthy();
    expect(screen.queryByText("선물을 선택해 주세요")).toBeNull();
    router.dispose();
  });

  it("shows the chosen gift with its preferring students and the button for another gift", async () => {
    function ChosenRoute() {
      return <GiftScreen items={Promise.resolve({ status: "ready" as const, items: gifts })} />;
    }
    const { router } = renderInRouter(ChosenRoute);
    await screen.findByText("선물을 선택해 주세요");

    fireEvent.click(screen.getByRole("button", { name: /^선물 a,/ }));
    expect(await screen.findByRole("heading", { name: "선물 a" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "다른 선물" })).toBeTruthy();
    expect(screen.getByText("+60 EXP")).toBeTruthy();
    router.dispose();
  });
});
