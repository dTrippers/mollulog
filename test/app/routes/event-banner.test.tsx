/**
 * @jest-environment jsdom
 */
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { EventBanner } from "~/routes/events._index._components/EventBanner";

const name = "바다 속으로";
const kr = "https://assets.baql.net/images/events/logo/861_kr.webp";
const jp = "https://assets.baql.net/images/events/logo/861_jp.webp";

describe("EventBanner", () => {
  it("falls back to the second file, then to the placeholder", () => {
    const { container } = render(<EventBanner event={{ name, imageUrl: kr, fallbackImageUrl: jp }} />);
    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(kr);

    fireEvent.error(screen.getByRole("img", { name }));
    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(jp);

    fireEvent.error(screen.getByRole("img", { name }));
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("EVENT")).toBeTruthy();
  });

  it("shows the new first file when revalidated loader data brings other URLs", () => {
    const { rerender } = render(<EventBanner event={{ name, imageUrl: jp, fallbackImageUrl: null }} />);
    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(jp);

    rerender(<EventBanner event={{ name, imageUrl: kr, fallbackImageUrl: jp }} />);

    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(kr);
  });

  it("tries the new URLs after the previous ones were exhausted", () => {
    const { container, rerender } = render(<EventBanner event={{ name, imageUrl: jp, fallbackImageUrl: null }} />);
    fireEvent.error(screen.getByRole("img", { name }));
    expect(container.querySelector("img")).toBeNull();

    rerender(<EventBanner event={{ name, imageUrl: kr, fallbackImageUrl: jp }} />);

    expect(screen.getByRole("img", { name }).getAttribute("src")).toBe(kr);
  });
});
