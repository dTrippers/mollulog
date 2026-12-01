/**
 * @jest-environment jsdom
 */
import "../../layout/layout-test-polyfills";
import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { ContentMedia } from "~/components/v2/features/futures/ContentMedia";
import { eventImage } from "~/domain/event-image";
import { eventIconImageUrl } from "~/models/assets";

const contentUid = "event-1";
const typeLabel = "이벤트";

function renderLogo(koreanRunStarted = true) {
  return render(
    <ContentMedia
      source={{ kind: "logo", image: eventImage(contentUid, koreanRunStarted) }}
      contentType="event"
      typeLabel={typeLabel}
      size="row"
    />,
  );
}

describe("ContentMedia logo fallback", () => {
  it("tries the Japanese logo after the Korean logo fails", () => {
    const { container } = renderLogo();
    const image = container.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe(eventIconImageUrl(contentUid, "kr"));

    fireEvent.error(image);

    expect(container.querySelector("img")?.getAttribute("src")).toBe(eventIconImageUrl(contentUid, "jp"));
    expect(screen.queryByRole("img", { name: typeLabel })).toBeNull();
  });

  it("shows the type icon once the Japanese logo fails too", () => {
    const { container } = renderLogo();
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: typeLabel })).toBeTruthy();
  });

  it("requests only the Japanese logo before a Korean run starts, then shows the type icon", () => {
    const { container } = renderLogo(false);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(eventIconImageUrl(contentUid, "jp"));

    fireEvent.error(container.querySelector("img") as HTMLImageElement);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: typeLabel })).toBeTruthy();
  });

  it("starts a newly picked event from its own first logo after the previous one fell back", () => {
    const logo = (eventUid: string, koreanRunStarted: boolean) => (
      <ContentMedia
        source={{ kind: "logo", image: eventImage(eventUid, koreanRunStarted) }}
        contentType="event"
        typeLabel={typeLabel}
        size="row"
      />
    );
    const { container, rerender } = render(logo("860", true));
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(eventIconImageUrl("860", "jp"));

    rerender(logo("861", false));

    expect(container.querySelector("img")?.getAttribute("src")).toBe(eventIconImageUrl("861", "jp"));
    expect(screen.queryByRole("img", { name: typeLabel })).toBeNull();
  });

  it("tries a new logo after the previous one fell back to the type icon", () => {
    const logo = (eventUid: string) => (
      <ContentMedia
        source={{ kind: "logo", image: eventImage(eventUid, true) }}
        contentType="event"
        typeLabel={typeLabel}
        size="row"
      />
    );
    const { container, rerender } = render(logo("811"));
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();

    rerender(logo("860"));

    expect(container.querySelector("img")?.getAttribute("src")).toBe(eventIconImageUrl("860", "kr"));
  });

  it("hides the logo over the neutral fill until it loads, then drops the fill", () => {
    const { container } = renderLogo();
    const image = container.querySelector("img") as HTMLImageElement;
    expect(image.parentElement?.classList.contains("bg-v2-inset")).toBe(true);
    expect(image.classList.contains("opacity-0")).toBe(true);

    fireEvent.load(image);

    expect(image.parentElement?.classList.contains("bg-v2-inset")).toBe(false);
    expect(image.classList.contains("opacity-0")).toBe(false);
  });

  it("keeps the neutral fill behind the type icon", () => {
    const { container } = renderLogo();
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);

    expect(screen.getByRole("img", { name: typeLabel }).classList.contains("bg-v2-inset")).toBe(true);
  });
});
