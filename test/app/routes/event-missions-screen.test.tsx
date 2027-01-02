/** @jest-environment jsdom */
import "../components/v2/layout/layout-test-polyfills";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { V2Page } from "~/components/v2/layout";
import type { EventMissionContent } from "~/domain/event-missions";
import { messages } from "~/messages/event-detail/event-missions";
import { messages as screenMessages } from "~/messages/event-detail/event-screens";
import { getEventMetadata } from "~/models/event-content";
import { getEventMissionContent, transformEventMissions } from "~/models/event-missions";
import { loader } from "~/routes/events.$uid.missions";
import { buildEventScreens } from "~/routes/events.$uid._components/event-screens";
import { EventMissionsScreen } from "~/routes/events.$uid._components/EventMissionsScreen";
import { eventMissionsKorean } from "../domain/fixtures/event-missions-862";

jest.mock("~/models/event-content", () => ({ ...jest.requireActual<object>("~/models/event-content"), getEventMetadata: jest.fn() }));
jest.mock("~/models/event-missions", () => ({
  ...jest.requireActual<object>("~/models/event-missions"),
  getEventMissionContent: jest.fn(),
}));

const t = messages.ko;
const content = transformEventMissions(
  eventMissionsKorean as unknown as Parameters<typeof transformEventMissions>[0],
  "ko",
);

function renderScreen(value: EventMissionContent | null | "unavailable") {
  return render(
    <MemoryRouter>
      <V2Page width="wide">
        <EventMissionsScreen content={value} />
      </V2Page>
    </MemoryRouter>,
  );
}

describe("the missions screen of an event", () => {
  it("lists every mission with its number, and the event point rewards", () => {
    renderScreen(content);
    const missions = within(screen.getByRole("region", { name: t.event })).getAllByRole("listitem");
    expect(missions).toHaveLength(content.missions.length);
    expect(missions[0].textContent).toContain("쁘리벳 워크 랭크 2 달성");
    expect(missions[4].textContent).toMatch(/^9/);
    expect(screen.queryByRole("region", { name: t.daily })).toBeNull();
    const points = within(screen.getByRole("region", { name: t.pointRewards })).getAllByRole("listitem");
    expect(points[points.length - 1].textContent).toContain("15,000");
  });

  it("leaves the sentence of a mission blank when the data has none, and keeps its number and reward", () => {
    renderScreen({ missions: [{ ...content.missions[0], text: null }], pointRewards: [] });
    const [mission] = screen.getAllByRole("listitem");
    expect(mission.querySelector("p")).toBeNull();
    expect(mission.textContent).toContain("100K");
    expect(screen.queryByRole("region", { name: t.pointRewards })).toBeNull();
  });

  it("says that there is no data, or that it could not be read", () => {
    const { unmount } = renderScreen(null);
    expect(screen.getByText(screenMessages.ko.noMissionData)).toBeTruthy();
    unmount();
    renderScreen("unavailable");
    expect(screen.getByText(screenMessages.ko.unavailable)).toBeTruthy();
  });
});

describe("the missions tab", () => {
  const tab = (missionAvailability: Parameters<typeof buildEventScreens>[0]["missionAvailability"]) =>
    buildEventScreens({
      uid: "event-1",
      simulatorAvailability: "none",
      minigameType: null,
      shopAvailability: "ready",
      missionAvailability,
      activeTab: "missions",
      linkState: undefined,
    }).find(({ key }) => key === "missions");

  it("opens with data and gives the reason while it is closed", () => {
    expect(tab("available")).toMatchObject({ link: "/events/event-1/missions", disabled: false, active: true });
    expect(tab("no-data")).toMatchObject({ disabled: true, disabledReason: screenMessages.ko.noMissionData });
    expect(tab("unavailable")).toMatchObject({ disabled: true, disabledReason: screenMessages.ko.unavailable });
  });
});

describe("the missions loader", () => {
  const load = (path = "/events/event-1/missions") =>
    loader({
      params: { uid: "event-1" },
      context: { cloudflare: { env: {}, ctx: {} } },
      request: new Request(`https://mollulog.test${path}`),
    } as never);

  beforeEach(() => {
    jest.mocked(getEventMetadata).mockResolvedValue({ name: "이벤트", contentType: "event" } as never);
  });

  it("reads the missions in the language of the address", async () => {
    jest.mocked(getEventMissionContent).mockResolvedValue(content);
    await expect(load("/ja/events/event-1/missions")).resolves.toMatchObject({ status: "ready", content });
    expect(jest.mocked(getEventMissionContent).mock.calls.at(-1)?.[2]).toBe("ja");
  });

  it("marks a failed read as unavailable", async () => {
    jest.mocked(getEventMissionContent).mockRejectedValue(new Error("BAQL unavailable"));
    await expect(load()).resolves.toMatchObject({ status: "unavailable" });
  });
});
