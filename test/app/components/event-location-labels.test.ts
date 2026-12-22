import { describe, expect, it } from "@jest/globals";
import {
  buildEventLocationGuideFacts,
  eventLocationQuantityLabel,
} from "~/components/v2/features/event-location/event-location-labels";
import { deriveEventLocationModel } from "~/domain/event-shop/event-location";
import { transformEventLocation } from "~/models/event-location-content";
import {
  eventLocationBaqlSource,
  eventLocationMissionsSource,
  eventLocationStageTotalRewardsSource,
} from "../domain/fixtures/event-location-862";

describe("event location quantity chip", () => {
  it.each([
    [0.5, "0.5"],
    [3.77, "3.8"],
    [9.96, "10"],
    [12.4, "12"],
    [1234, "1,234"],
    [9999, "9,999"],
    [10000, "1만"],
    [2000000, "200만"],
    [16950000, "1,695만"],
    [23400000, "2,340만"],
    [1_250_000, "125만"],
    [12_345, "1.2만"],
    [99_999_999, "1억"],
    [100_000_000, "1억"],
    [6_499_998_750, "65억"],
    [123_456_789_012, "1,235억"],
    [1_500_000_000_000, "1.5조"],
  ])("writes %s as %s", (quantity, label) => {
    expect(eventLocationQuantityLabel(quantity)).toBe(label);
  });
});

describe("event location guide facts", () => {
  const data = transformEventLocation(
    eventLocationBaqlSource as never,
    eventLocationMissionsSource as never,
    eventLocationStageTotalRewardsSource as never,
  );
  if (data.status !== "available") throw new Error("the fixture must be available");
  const model = deriveEventLocationModel(data.config);
  if (!model) throw new Error("the fixture must have a model");
  const facts = buildEventLocationGuideFacts(model);

  it("reads the cost of a run, the experience, the visitor cycle and the eleph chance from the data", () => {
    expect(facts.runCost).toMatchObject({ resourceUid: "80880", quantity: 500 });
    expect(facts.relationshipExp).toBe(25);
    expect(facts.runsPerVisitorChange).toBe(5);
    expect(facts.elephChance).toEqual({ min: "0.2", max: "1" });
  });

  it("shows at most three rewards that every run pays", () => {
    expect(facts.sureRewards.length).toBeGreaterThan(0);
    expect(facts.sureRewards.length).toBeLessThanOrEqual(3);
    expect(facts.sureRewards.every((reward) => !("quantity" in reward))).toBe(true);
  });
});
