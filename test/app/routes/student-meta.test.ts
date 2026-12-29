import { describe, expect, it, jest } from "@jest/globals";

jest.mock("~/auth/authenticator.server", () => ({ getActiveSensei: jest.fn() }));

import { meta as studentMeta } from "~/routes/students.$id";
import { meta as gradingsMeta } from "~/routes/students.$id.gradings";

const student = { uid: "10131", name: "미카(수영복)", familyName: "미소노" };

describe("student page titles", () => {
  it("starts with the student and names the site last", () => {
    const tags = studentMeta({
      data: { student, translation: null },
      location: { pathname: "/students/10131" },
      matches: [],
    } as unknown as Parameters<typeof studentMeta>[0]);
    expect(tags).toContainEqual({ title: "미소노 미카(수영복) - 블루 아카이브 학생 스킬·평가·통계 | 몰루로그" });
    expect(tags).toContainEqual({ property: "og:site_name", content: "몰루로그" });
  });

  it("gives the gradings page a title and description of its own", () => {
    const tags = gradingsMeta({
      location: { pathname: "/students/10131/gradings" },
      matches: [{ id: "routes/students.$id", data: { student } }],
    } as unknown as Parameters<typeof gradingsMeta>[0]);
    expect(tags).toContainEqual({ title: "미소노 미카(수영복) 평가 - 블루 아카이브 학생 평가 | 몰루로그" });
    expect(tags).toContainEqual(
      expect.objectContaining({ name: "description", content: expect.stringContaining("선생님들의 평가") }),
    );
    expect(tags).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://mollulog.net/students/10131/gradings",
    });
  });
});
