/**
 * @jest-environment jsdom
 */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import { RecruitmentStackGuide } from "~/routes/events.$uid._components/RecruitmentStackGuide";

afterEach(cleanup);

describe("recruitment charge guide in English", () => {
  it("writes no Korean on the screen or in its spoken names, at both ends of the example", () => {
    window.matchMedia = jest.fn(() => ({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })) as unknown as typeof window.matchMedia;
    render(
      <SiteLanguageProvider value="en">
        <RecruitmentStackGuide />
      </SiteLanguageProvider>,
    );

    const expectTranslated = () => {
      const spoken = Array.from(document.querySelectorAll("[aria-label], [alt], [title], [aria-valuetext]"), (element) =>
        ["aria-label", "alt", "title", "aria-valuetext"].map((name) => element.getAttribute(name) ?? "").join(" "),
      ).join(" ");
      expect(`${document.body.textContent} ${spoken}`).not.toMatch(/[가-힣]/);
    };
    expect(screen.getByRole("button", { name: "Free Pulls and Unique Recruitment Charges" })).toBeTruthy();
    expectTranslated();

    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("switch"));
    expectTranslated();
  });
});
