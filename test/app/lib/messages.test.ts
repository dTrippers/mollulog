import { describe, expect, it } from "@jest/globals";
import { defineMessages } from "~/lib/messages";

describe("messages", () => {
  it("returns the text of each language", () => {
    const messages = defineMessages({
      ko: { title: "학생부", count: (count: number) => `${count}명`, labels: { empty: "없음" } },
      en: {
        title: "Students",
        count: (count: number) => (count === 1 ? "1 student" : `${count} students`),
        labels: { empty: "None" },
      },
    });

    expect(messages.ko.title).toBe("학생부");
    expect(messages.ko.count(1)).toBe("1명");
    expect(messages.en.count(1)).toBe("1 student");
    expect(messages.en.count(2)).toBe("2 students");
    expect(messages.en.labels.empty).toBe("None");
  });

  // `pnpm typecheck` fails when one of these starts to compile.
  it("does not compile when the languages differ", () => {
    // @ts-expect-error a key is missing
    defineMessages({ ko: { title: "학생부", empty: "없음" }, en: { title: "Students" } });
    // @ts-expect-error a nested key is missing
    defineMessages({ ko: { labels: { title: "학생부", empty: "없음" } }, en: { labels: { title: "Students" } } });
    // @ts-expect-error a key is extra
    defineMessages({ ko: { title: "학생부" }, en: { title: "Students", extra: "Extra" } });
    // @ts-expect-error the parameter type differs
    defineMessages({ ko: { count: (count: number) => `${count}명` }, en: { count: (count: string) => count } });
    // @ts-expect-error a parameter is left out
    defineMessages({ ko: { count: (count: number) => `${count}명` }, en: { count: () => "students" } });
    // @ts-expect-error a text with a value became a fixed text
    defineMessages({ ko: { count: (count: number) => `${count}명` }, en: { count: "students" } });
    // @ts-expect-error a language is missing
    defineMessages({ ko: { title: "학생부" } });
  });
});
