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
      ja: { title: "生徒一覧", count: (count: number) => `${count}人`, labels: { empty: "なし" } },
    });

    expect(messages.ko.title).toBe("학생부");
    expect(messages.ko.count(1)).toBe("1명");
    expect(messages.en.count(1)).toBe("1 student");
    expect(messages.en.count(2)).toBe("2 students");
    expect(messages.en.labels.empty).toBe("None");
    expect(messages.ja.count(2)).toBe("2人");
  });

  // `pnpm typecheck` fails when one of these starts to compile.
  it("does not compile when the languages differ", () => {
    // It fits every shape, so each case below fails for its English alone.
    // biome-ignore lint/suspicious/noExplicitAny: see above
    const ja: any = {};
    const labels = { title: "학생부", empty: "없음" } as const;
    const count = (value: number) => `${value}명`;
    // @ts-expect-error a key is missing
    defineMessages({ ko: labels, en: { title: "Students" }, ja });
    // @ts-expect-error a nested key is missing
    defineMessages({ ko: { labels }, en: { labels: { title: "Students" } }, ja });
    // @ts-expect-error a key is extra
    defineMessages({ ko: { title: "학생부" }, en: { title: "Students", extra: "Extra" }, ja });
    // @ts-expect-error the parameter type differs
    defineMessages({ ko: { count }, en: { count: (value: string) => value }, ja });
    // @ts-expect-error a parameter is left out
    defineMessages({ ko: { count }, en: { count: () => "students" }, ja });
    // @ts-expect-error a text with a value became a fixed text
    defineMessages({ ko: { count }, en: { count: "students" }, ja });
    // @ts-expect-error a language is missing
    defineMessages({ ko: { title: "학생부" }, en: { title: "Students" } });
  });
});
