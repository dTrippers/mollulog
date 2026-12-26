import { describe, expect, it } from "@jest/globals";
import { meta } from "~/routes/students";

function studentsMeta(pathname: string, language: "ko" | "en") {
  const matches = [{ id: "root", loaderData: { language } }];
  return (meta as (args: unknown) => unknown[])({ location: { pathname }, matches });
}

const alternates = [
  { tagName: "link", rel: "alternate", hrefLang: "ko", href: "https://mollulog.net/students" },
  { tagName: "link", rel: "alternate", hrefLang: "en", href: "https://mollulog.net/en/students" },
  { tagName: "link", rel: "alternate", hrefLang: "x-default", href: "https://mollulog.net/en/students" },
];

describe("student directory meta", () => {
  it("describes the Korean page", () => {
    const tags = studentsMeta("/students", "ko");

    expect(tags).toEqual(
      expect.arrayContaining([
        { property: "og:locale", content: "ko_KR" },
        { property: "og:url", content: "https://mollulog.net/students" },
        { tagName: "link", rel: "canonical", href: "https://mollulog.net/students" },
        ...alternates,
      ]),
    );
  });

  it("describes the English page without any Korean text", () => {
    const tags = studentsMeta("/students", "en");

    expect(tags).toEqual(
      expect.arrayContaining([
        { title: "Students | MolluLog" },
        { property: "og:locale", content: "en_US" },
        { property: "og:url", content: "https://mollulog.net/en/students" },
        { tagName: "link", rel: "canonical", href: "https://mollulog.net/en/students" },
        ...alternates,
      ]),
    );
    expect(JSON.stringify(tags)).not.toMatch(/[가-힣]/);
  });
});
