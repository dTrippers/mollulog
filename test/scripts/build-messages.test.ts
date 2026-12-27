import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@jest/globals";
import ts from "typescript";
import { withDirectionParticle, withObjectParticle, withTopicParticle } from "~/lib/korean";
import { formatNumber, pluralForm } from "~/lib/message-format";

const directories: string[] = [];

type Sections = Record<string, unknown>;

// The Japanese texts repeat the English ones, so a refused English text is reported once for each.
function project(ko: Sections, en: Sections, directory = mkdtempSync(join(tmpdir(), "mollulog-messages-"))) {
  if (!directories.includes(directory)) directories.push(directory);
  for (const [language, sections] of Object.entries({ ko, en, ja: en })) {
    mkdirSync(join(directory, "messages", language), { recursive: true });
    writeFileSync(join(directory, "messages", language, "screen.json"), JSON.stringify(sections));
  }
  return directory;
}

function build(directory: string, ...options: string[]) {
  return spawnSync(process.execPath, [join(process.cwd(), "scripts/build-messages.mjs"), ...options, directory], {
    encoding: "utf8",
  });
}

/** The messages that the written module exports. */
function read(directory: string, section = "page") {
  const source = readFileSync(join(directory, "app/messages/screen", `${section}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const helpers = { withDirectionParticle, withObjectParticle, withTopicParticle, formatNumber, pluralForm };
  const module = {
    exports: {} as { messages: Record<"ko" | "en" | "ja", Record<string, (values: object) => string>> },
  };
  new Function("exports", "require", outputText)(module.exports, () => ({
    ...helpers,
    defineMessages: (messages: unknown) => messages,
  }));
  return module.exports.messages;
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("build-messages", () => {
  it("writes one module for each section, with parameters, plurals, choices and numbers", () => {
    const directory = project(
      {
        myPage: {
          title: "It's `여기`",
          days: "{days, plural, other {#일 남음}}",
          total: "총 {total, number}명",
          state: "{isOpen, select, true {열림} other {닫힘}}",
        },
      },
      {
        myPage: {
          title: "It's\nhere",
          days: "{days, plural, one {# day} other {# days}} left",
          total: "{total, number} in total",
          state: "{isOpen, select, true {Open} other {Closed}}",
        },
      },
    );
    expect(build(directory).stderr).toBe("");
    const { ko, en, ja } = read(directory, "my-page");
    expect([ja.title, ja.total({ total: 1200 })]).toEqual([en.title, "1,200 in total"]);
    expect([ko.title, en.title]).toEqual(["It's `여기`", "It's\nhere"]);
    expect([ko.days({ days: 1 }), en.days({ days: 1 }), en.days({ days: 1200 })]).toEqual([
      "1일 남음",
      "1 day left",
      "1,200 days left",
    ]);
    expect([ko.total({ total: 1200 }), en.state({ isOpen: false })]).toEqual(["총 1,200명", "Closed"]);
  });

  it("chooses the Korean particle after a value", () => {
    const directory = project(
      { page: { save: "{name}을(를) 저장했어요", topic: "{name}은(는) 없어요", tier: "{tier}(으)로 바꿔요" } },
      { page: { save: "Saved {name}", topic: "No {name}", tier: "Change to {tier}" } },
    );
    build(directory);
    const { ko } = read(directory);
    expect([ko.save({ name: "미카" }), ko.save({ name: "하스밀" })]).toEqual([
      "미카를 저장했어요",
      "하스밀을 저장했어요",
    ]);
    expect([ko.topic({ name: "체력" }), ko.tier({ tier: "★3" })]).toEqual(["체력은 없어요", "★3으로 바꿔요"]);
  });

  it.each([
    ["a missing text", { title: "제목" }, {}, 'en: "title" is missing'],
    ["an extra text", {}, { title: "Title" }, 'en: "title" is not in ko'],
    ["other parameters", { count: "{count}개" }, { count: "{total} items" }, "takes {total}, and ko takes {count}"],
    ["a number style", { rate: "{rate, number, percent}" }, { rate: "{rate, number, percent}" }, "does not support"],
    ["a reserved name", { count: "{class}" }, { count: "{class}" }, '"class" cannot be the name of a parameter'],
    ["the name of a helper", { count: "{pluralForm}" }, { count: "{pluralForm}" }, '"pluralForm" cannot be the name'],
    ["a broken text", { count: "{count}개" }, { count: "{count items" }, "not valid ICU MessageFormat"],
  ])("refuses %s", (_, ko, en, message) => {
    const result = build(project({ page: ko }, { page: en }));
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
  });

  it("reads exact numbers before plural forms, and both sides of a choice", () => {
    const text = {
      count: "{count, plural, one {category} =1 {exact} other {other}}",
      state: "{isOpen, select, true {Open} false {Closed} other {Unknown}}",
      lines: "A\r\nB\n  `C` {count}",
    };
    const directory = project({ page: text }, { page: text });
    build(directory);
    const { en } = read(directory);
    expect([en.count({ count: 1 }), en.count({ count: 2 })]).toEqual(["exact", "other"]);
    expect([en.state({ isOpen: true }), en.state({ isOpen: false })]).toEqual(["Open", "Closed"]);
    expect(en.lines({ count: 1 })).toBe("A\r\nB\n  `C` 1");
  });

  it("ignores notes, reports modules that are out of date, and removes the ones without a section", () => {
    const directory = project(
      { page: { "@title": "The heading", title: "제목" }, old: {} },
      { page: { title: "Title" }, old: {} },
    );
    expect(build(directory, "--check").status).toBe(1);
    build(directory);
    expect(read(directory).ko).toEqual({ title: "제목" });
    expect(build(directory, "--check").status).toBe(0);

    project({ page: { title: "제목" } }, { page: { title: "Title" } }, directory);
    expect(build(directory, "--check").stderr).toContain("screen/old.ts");
    build(directory);
    expect(existsSync(join(directory, "app/messages/screen/old.ts"))).toBe(false);
  });
});
