import { pageRecruitmentDisplay } from "@dtrippers/mollulog-sdk";
import { describe, expect, it } from "@jest/globals";
import { groupEventRecruitments } from "~/domain/event-recruitment-groups";

// The event page lays out its list in the browser with `groupEventRecruitments`; other projects compute the same page
// with the sdk's `pageRecruitmentDisplay`. The two must agree.

type Recruitment = { id: string; pickup: boolean; recruitmentType: string; since: string; until: string | null };

function recruitment(
  id: string,
  since: string,
  until: string | null,
  { pickup = true, recruitmentType = "limited" }: { pickup?: boolean; recruitmentType?: string } = {},
): Recruitment {
  return { id, pickup, recruitmentType, since, until };
}

function layout(display: ReturnType<typeof groupEventRecruitments<Recruitment>>) {
  return {
    dateGroups: display.dateGroups.map((group) => ({
      since: group.since,
      until: group.until,
      ids: group.recruitments.map((value) => value.id),
    })),
    pickupUnavailable: display.pickupUnavailable.map((value) => value.id),
  };
}

const MARCH_9 = "2027-03-09T02:00:00.000Z";
const MARCH_10 = "2027-03-10T02:00:00.000Z";
const MARCH_23 = "2027-03-23T02:00:00.000Z";

const cases: [string, Recruitment[]][] = [
  [
    // The page's list puts a group BAQL confirms from 3/10 before a forecast period from 3/9.
    "a group from 3/10 listed before a forecast period from 3/9",
    [
      recruitment("group-0310", MARCH_10, MARCH_23),
      recruitment("forecast-0309", MARCH_9, MARCH_23),
      recruitment("given", MARCH_10, MARCH_23, { recruitmentType: "given", pickup: true }),
    ],
  ],
  [
    "handed-out students before featured ones in the list, a listed student, and a period without an end",
    [
      recruitment("given", MARCH_9, MARCH_23, { recruitmentType: "given" }),
      recruitment("featured", MARCH_9, MARCH_23),
      recruitment("listed", MARCH_9, MARCH_23, { pickup: false, recruitmentType: "fes" }),
      recruitment("permanent", MARCH_10, null),
    ],
  ],
  [
    // 3/9 16:00 UTC is 3/10 in Seoul and 3/9 in Los Angeles; 3/10 10:00 UTC is 3/10 in both.
    "periods whose dates fall together in one time zone and apart in another",
    [
      recruitment("later", "2027-03-10T10:00:00.000Z", MARCH_23),
      recruitment("earlier", "2027-03-09T16:00:00.000Z", MARCH_23),
    ],
  ],
];

describe("groupEventRecruitments", () => {
  it("lays a forecast period from 3/9 out before a group from 3/10, the handed-out student after the featured ones", () => {
    expect(layout(groupEventRecruitments(cases[0][1], "Asia/Seoul"))).toEqual({
      dateGroups: [
        { since: MARCH_9, until: MARCH_23, ids: ["forecast-0309"] },
        { since: MARCH_10, until: MARCH_23, ids: ["group-0310", "given"] },
      ],
      pickupUnavailable: [],
    });
  });

  it.each(
    cases.flatMap(([name, recruitments]) =>
      ["Asia/Seoul", "America/Los_Angeles", "UTC"].map((timeZone) => [name, timeZone, recruitments] as const),
    ),
  )("agrees with the sdk's pageRecruitmentDisplay for %s in %s", (_name, timeZone, recruitments) => {
    expect(layout(groupEventRecruitments(recruitments, timeZone))).toEqual(
      layout(pageRecruitmentDisplay(recruitments, timeZone)),
    );
  });

  it("groups by the reader's time zone", () => {
    const [, , [, recruitments]] = cases;
    expect(layout(groupEventRecruitments(recruitments, "Asia/Seoul")).dateGroups).toEqual([
      { since: "2027-03-10T10:00:00.000Z", until: MARCH_23, ids: ["later", "earlier"] },
    ]);
    expect(layout(groupEventRecruitments(recruitments, "America/Los_Angeles")).dateGroups).toEqual([
      { since: "2027-03-09T16:00:00.000Z", until: MARCH_23, ids: ["earlier"] },
      { since: "2027-03-10T10:00:00.000Z", until: MARCH_23, ids: ["later"] },
    ]);
  });
});
