/** @jest-environment jsdom */
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { DirectoryCard } from "~/components/v2/features/students/DirectoryCardLabel";
import { DirectoryFilterPanel } from "~/components/v2/features/students/DirectoryFilterPanel";
import { ResultSummary } from "~/components/v2/features/students/ResultSummary";
import { SiteLanguageProvider } from "~/contexts/SiteLanguageContext";
import { defaultStudentDirectoryFilterState, type StudentDirectoryFilterState } from "~/domain/student-directory";
import { Attack, Defense } from "~/graphql/graphql";
import type { SiteLanguage } from "~/lib/site-language";
import type { StudentDirectoryStudent } from "~/models/student-directory";

jest.mock("react-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    Link: ({ to, prefetch: _prefetch, children, ...props }: { to: string; prefetch?: string; children: ReactNode }) =>
      React.createElement("a", { ...props, href: to }, children),
  };
});
jest.mock("~/components/v2/layout/screen-transition", () => ({ getV2LinkTransitionProps: () => ({}) }));

const ja = (value: string) => ({ value, language: "ja" as const });

function student(overrides: Partial<StudentDirectoryStudent> = {}): StudentDirectoryStudent {
  return {
    uid: "10001",
    name: "Kisaki (Swimsuit)",
    familyName: null,
    altNames: [],
    school: "shanhaijing",
    initialTier: 3,
    order: 1,
    releaseAt: "2024-01-01T00:00:00.000Z",
    attackType: Attack.Explosive,
    defenseType: Defense.Light,
    weaponType: "ar",
    acquisitionType: "regular",
    canUseCover: true,
    skillEffectTags: [],
    club: { uid: "club-1", name: ja("玄龍門") },
    studentVariant: { primaryStudent: { uid: "10001" } },
    position: "front",
    tacticRole: "attacker",
    birthday: null,
    role: "striker",
    equipments: ["hat", "bag", "shoes"],
    released: true,
    catalog: null,
    ...overrides,
  };
}

function show(children: ReactNode, language: SiteLanguage = "en") {
  return render(
    
      <SiteLanguageProvider value={language}>{children}</SiteLanguageProvider>
    ,
  );
}

function card(value: StudentDirectoryStudent, state: Partial<StudentDirectoryFilterState> = {}, language?: SiteLanguage) {
  return show(
    <DirectoryCard
      student={value}
      state={{ ...defaultStudentDirectoryFilterState, ...state }}
      personal={{ status: "signed-out" }}
    />,
    language,
  );
}

describe("student directory names on the English page", () => {
  it("shows an English name without a language mark", () => {
    const { container } = card(student());
    expect(screen.getByRole("link", { name: "Kisaki (Swimsuit) details" })).toBeTruthy();
    expect(screen.getByText("Kisaki")).toBeTruthy();
    expect(screen.getByText("Swimsuit")).toBeTruthy();
    expect(container.querySelector("[lang]")).toBeNull();
  });

  it("marks a Japanese name, its variant and its accessible name as Japanese", () => {
    card(student({ name: ja("サツキ（水着）") }), { displayBy: "school" });
    expect(screen.getByRole("link").getAttribute("lang")).toBe("ja");
    expect(screen.getByText("サツキ").getAttribute("lang")).toBe("ja");
    expect(screen.getByText("水着").getAttribute("lang")).toBe("ja");
    // The English label on the same card stays English.
    expect(screen.getByText("Shanhaijing").closest("[lang]")?.getAttribute("lang")).toBe("en");
  });

  it("marks a Japanese club on the card of a student with an English name", () => {
    card(student(), { displayBy: "sortValue", sort: "club" });
    expect(screen.getByRole("link").hasAttribute("lang")).toBe(false);
    expect(screen.getByText("玄龍門").closest("[lang]")?.getAttribute("lang")).toBe("ja");
  });

  it("says that a name is missing", () => {
    const { container } = card(student({ name: null }));
    expect(screen.getByRole("link", { name: "Name unavailable details" })).toBeTruthy();
    expect(container.textContent).not.toContain("10001");
  });

  it("marks Japanese clubs and outfits in the filter panel and the applied filters", () => {
    const students = [student({ name: ja("サツキ（水着）") })];
    const state = { ...defaultStudentDirectoryFilterState, clubUids: ["club-1"], costumes: ["水着"] };
    const panel = show(
      <DirectoryFilterPanel
        students={students}
        state={state}
        personalStatus="signed-out"
        onChange={jest.fn()}
        onRequestSignIn={jest.fn()}
      />,
    );
    for (const [heading, chip] of [
      ["Club", "玄龍門"],
      ["Variant", "水着"],
    ]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${heading}`) }));
      const button = screen.getByRole("button", { name: chip });
      expect(within(button).getByText(chip).getAttribute("lang")).toBe("ja");
    }
    panel.unmount();

    show(<ResultSummary students={students} state={state} count={1} onChange={jest.fn()} />);
    expect(screen.getByRole("button", { name: "Remove 玄龍門" })).toBeTruthy();
    expect(screen.getByText("玄龍門").getAttribute("lang")).toBe("ja");
    expect(screen.getByText("水着").getAttribute("lang")).toBe("ja");
  });
});

describe("student directory names on the Korean page", () => {
  it("keeps the Korean form of the accessible name and adds no language mark", () => {
    const { container } = card(student({ name: "키사키(수영복)" }), { displayBy: "school" }, "ko");
    expect(screen.getByRole("link", { name: "키사키(수영복) 상세, 산해경" })).toBeTruthy();
    expect(container.querySelector("[lang]")).toBeNull();
  });
});
