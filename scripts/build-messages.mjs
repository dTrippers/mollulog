// Turns messages/<language>/<name>.json (ICU MessageFormat) into app/messages/<name>.ts.
// `node scripts/build-messages.mjs` writes the files; `--check` fails when one is out of date.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, TYPE } from "@formatjs/icu-messageformat-parser";

const LANGUAGES = ["ko", "en"];
const [SOURCE] = LANGUAGES;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const identifier = /^[A-Za-z_$][\w$]*$/;
const property = (key) => (identifier.test(key) ? key : JSON.stringify(key));

/** The parameters of a message with their TypeScript types. */
function parameters(elements, found = new Map()) {
  const add = (name, type) => {
    const known = found.get(name);
    found.set(name, !known || known === "string | number" ? type : known);
  };
  for (const element of elements) {
    if (element.type === TYPE.argument) add(element.value, "string | number");
    else if (element.type === TYPE.number) add(element.value, "number");
    else if (element.type === TYPE.plural || element.type === TYPE.select) {
      const keys = Object.keys(element.options);
      add(element.value, element.type === TYPE.plural ? "number" : keys.includes("true") ? "boolean" : "string");
      for (const option of Object.values(element.options)) parameters(option.value, found);
    } else if (element.type !== TYPE.literal && element.type !== TYPE.pound) {
      throw new Error(`"${element.value}" uses a format this script does not support.`);
    }
  }
  return found;
}

/** The body of a template literal that writes the message. `pound` is the number that `#` stands for. */
function template(elements, language, pound) {
  const literal = (text) => text.replace(/[`\\]|\$\{/g, "\\$&");
  return elements
    .map((element) => {
      if (element.type === TYPE.literal) return literal(element.value);
      if (element.type === TYPE.pound) return `\${number(${pound})}`;
      if (element.type === TYPE.argument) return `\${${element.value}}`;
      if (element.type === TYPE.number) return `\${number(${element.value})}`;
      const { value: name, options } = element;
      const branch = (key) => `\`${template(options[key].value, language, name)}\``;
      const { other: _, ...cases } = options;
      const chosen = Object.keys(cases).reduceRight((rest, key) => {
        const test =
          element.type === TYPE.select
            ? key === "true"
              ? name
              : `${name} === ${JSON.stringify(key)}`
            : key.startsWith("=")
              ? `${name} === ${key.slice(1)}`
              : `pluralForm("${language}", ${name}) === "${key}"`;
        return `${test} ? ${branch(key)} : ${rest}`;
      }, branch("other"));
      return `\${${chosen}}`;
    })
    .join("");
}

/** One language's table. `all` holds the same part of every language's file, so each table takes the same parameters. */
function build(source, translation, all, language, path = []) {
  const at = (key) => [...path, key].join(".");
  for (const key of Object.keys(translation)) {
    if (!Object.hasOwn(source, key)) throw new Error(`${language}: "${at(key)}" is not in ${SOURCE}.`);
  }
  const lines = Object.entries(source).map(([key, text]) => {
    const translated = translation[key];
    if (translated === undefined || typeof translated !== typeof text) {
      throw new Error(`${language}: "${at(key)}" is missing.`);
    }
    if (typeof text === "object") {
      const parts = all.map((table) => table[key] ?? {});
      return `${property(key)}: ${build(text, translated, parts, language, [...path, key])},`;
    }
    const elements = parse(translated);
    const expected = [...parameters(parse(text)).keys()].sort();
    const used = [...parameters(elements).keys()].sort();
    if (expected.join() !== used.join()) {
      throw new Error(`${language}: "${at(key)}" takes {${used.join(", ")}}, and ${SOURCE} takes {${expected.join(", ")}}.`);
    }
    if (used.length === 0) return `${property(key)}: ${JSON.stringify(elements.map((e) => e.value).join(""))},`;
    const types = new Map();
    for (const table of all) if (typeof table[key] === "string") parameters(parse(table[key]), types);
    const signature = expected.map((name) => `${name}: ${types.get(name)}`).join("; ");
    return `${property(key)}: ({ ${expected.join(", ")} }: { ${signature} }) => \`${template(elements, language)}\`,`;
  });
  return `{\n${lines.join("\n")}\n}`;
}

const check = process.argv.includes("--check");
const read = (language, file) => JSON.parse(readFileSync(join(root, "messages", language, file), "utf8"));
const stale = [];
mkdirSync(join(root, "app/messages"), { recursive: true });
for (const file of readdirSync(join(root, "messages", SOURCE))) {
  let tables;
  try {
    const all = LANGUAGES.map((language) => read(language, file));
    tables = LANGUAGES.map((language, index) => `${language}: ${build(all[0], all[index], all, language)},`);
  } catch (error) {
    throw new Error(`messages/${file}: ${error.message}`);
  }
  const body = tables.join("\n");
  const helpers = ["number", "pluralForm"].filter((helper) => body.includes(`${helper}(`));
  const name = file.replace(/\.json$/, "");
  const output = [
    `// Written by scripts/build-messages.mjs from messages/*/${file}. Do not edit.`,
    'import { defineMessages } from "~/lib/messages";',
    ...(helpers.length > 0 ? [`import { ${helpers.join(", ")} } from "~/lib/message-format";`] : []),
    "",
    `export const ${name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())}Messages = defineMessages({`,
    body,
    "});",
    "",
  ].join("\n");
  const target = join(root, "app/messages", `${name}.ts`);
  let current = null;
  try {
    current = readFileSync(target, "utf8");
  } catch {}
  if (current === output) continue;
  if (check) stale.push(target);
  else writeFileSync(target, output);
}
if (stale.length > 0) {
  console.error(`Run \`pnpm run messages\`: ${stale.join(", ")} out of date.`);
  process.exit(1);
}
