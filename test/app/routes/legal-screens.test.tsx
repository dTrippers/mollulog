/**
 * @jest-environment jsdom
 */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { installLayoutTestEnv } from "../components/v2/layout/layout-test-env";

// The routes import the source text with Vite's `?raw`, which Jest does not resolve; the mocks serve the real files.
jest.mock(
  "~/content/legal/terms.md?raw",
  () => ({
    __esModule: true,
    default: (jest.requireActual("node:fs") as typeof import("node:fs")).readFileSync(
      `${process.cwd()}/app/content/legal/terms.md`,
      "utf8",
    ),
  }),
  { virtual: true },
);
jest.mock(
  "~/content/legal/privacy.md?raw",
  () => ({
    __esModule: true,
    default: (jest.requireActual("node:fs") as typeof import("node:fs")).readFileSync(
      `${process.cwd()}/app/content/legal/privacy.md`,
      "utf8",
    ),
  }),
  { virtual: true },
);

import { default as Privacy, loader as privacyLoader, meta as privacyMeta } from "~/routes/privacy";
import { default as Terms, loader as termsLoader, meta as termsMeta } from "~/routes/terms";

function renderRoute(path: string, Component: () => React.JSX.Element, loader: () => unknown) {
  const router = createMemoryRouter([{ path, Component, loader }], { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

describe("legal screens", () => {
  beforeEach(() => {
    installLayoutTestEnv();
  });

  it("shows the terms with one title and the numbered sections as headings under it", async () => {
    renderRoute("/terms", Terms, termsLoader);

    const titles = await screen.findAllByRole("heading", { level: 1 });
    expect(titles.map((title) => title.textContent)).toEqual(["서비스 이용 약관"]);
    expect(screen.queryAllByText("서비스 이용 약관")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2, name: "1. 개요" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "5. 서비스 변경과 문의" })).toBeTruthy();
    expect(screen.getByText("작성일: 2026년 8월 30일")).toBeTruthy();
    expect(screen.getByRole("article")).toBeTruthy();
  });

  it("shows the privacy policy with one title, its dates, and its tables", async () => {
    renderRoute("/privacy", Privacy, privacyLoader);

    const titles = await screen.findAllByRole("heading", { level: 1 });
    expect(titles.map((title) => title.textContent)).toEqual(["개인정보처리방침"]);
    expect(screen.queryAllByText("개인정보처리방침")).toHaveLength(1);
    expect(screen.getByText("시행일: 2026년 12월 23일")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "1. 수집하는 정보" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "6. 변경 안내" })).toBeTruthy();

    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(4);
    expect(within(tables[0] as HTMLElement).getByRole("cell", { name: "로그인 계정 (필수)" })).toBeTruthy();
    expect(within(tables[3] as HTMLElement).getByRole("cell", { name: "Cloudflare" })).toBeTruthy();
  });

  it("keeps the page titles and descriptions of the meta tags", () => {
    const location = { pathname: "/terms" } as never;
    const metaArgs = { location } as never;
    expect(termsMeta(metaArgs)).toEqual(
      expect.arrayContaining([
        { title: "서비스 이용 약관 | 몰루로그" },
        { name: "description", content: "몰루로그 서비스 이용 약관입니다." },
      ]),
    );
    expect(privacyMeta(metaArgs)).toEqual(
      expect.arrayContaining([
        { title: "개인정보처리방침 | 몰루로그" },
        { name: "description", content: "몰루로그 개인정보처리방침입니다." },
      ]),
    );
  });
});
