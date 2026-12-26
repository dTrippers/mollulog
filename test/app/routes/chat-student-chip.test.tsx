/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AnswerMarkdown } from "~/routes/chat._components/AnswerMarkdown";

afterEach(cleanup);

// What `renderChatMarkdownToSafeHtml` writes for two mentions; that server code does not run in jsdom.
const html =
  '<p><strong><span data-student-uid="10100" data-student-name="세이아(수영복)">수영복 세이아</span></strong>를, A&amp;B</p>\n' +
  '<ul>\n<li><span data-student-uid="10059" data-student-name="미카">미카</span></li>\n</ul>\n';

const body = (
  <MemoryRouter>
    <AnswerMarkdown html={html} />
  </MemoryRouter>
);

describe("student chip of an AL-1S answer", () => {
  it("opens the student's full name and the link to their page", async () => {
    render(body);
    const chip = screen.getByRole("button", { name: "수영복 세이아" });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(chip);
    const dialog = await waitFor(() => screen.getByRole("dialog", { name: "세이아(수영복)" }));
    expect(chip.getAttribute("aria-expanded")).toBe("true");
    expect(dialog.textContent).toContain("세이아(수영복)");
    expect(screen.getByRole("link", { name: "학생 정보" }).getAttribute("href")).toBe("/students/10100");

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  });

  it("hydrates the server's markup without a mismatch", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const recovered: unknown[] = [];
    const container = document.createElement("div");
    container.innerHTML = renderToString(body);
    document.body.appendChild(container);
    const server = container.querySelector("button");

    const root = await act(async () => hydrateRoot(container, body, { onRecoverableError: (error) => recovered.push(error) }));

    expect(recovered).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    expect(container.querySelector("button")).toBe(server);
    await act(async () => root.unmount());
    container.remove();
    errors.mockRestore();
  });
});
