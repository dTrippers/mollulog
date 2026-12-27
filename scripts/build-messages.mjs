// Turns each section of messages/<language>/<group>.json (ICU MessageFormat) into app/messages/<group>/<section>.ts.
// `node scripts/build-messages.mjs` writes the files; `--check` fails when one is out of date. A directory as the last
// argument replaces the root of the web project.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseMessage, TYPE } from "@formatjs/icu-messageformat-parser";

const LANGUAGES = ["ko", "en", "ja"];
const [SOURCE] = LANGUAGES;

/** Korean particles that follow a parameter: the form depends on the last letter of the value. */
const PARTICLES = { "을(를)": "withObjectParticle", "은(는)": "withTopicParticle", "(으)로": "withDirectionParticle" };
const HELPERS = {
  "~/lib/korean": Object.values(PARTICLES),
  "~/lib/message-format": ["formatNumber", "pluralForm"],
};

const parse = (text) => {
  try {
    return parseMessage(text, { ignoreTag: true });
  } catch (error) {
    throw new Error(`not valid ICU MessageFormat (${error.message}): ${text}`);
  }
};
/** "@key" holds a note for the people who write or translate "key". */
const isNote = (key) => key.startsWith("@");
const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const escapes = { "\n": "\\n", "\r": "\\r", "\u2028": "\\u2028", "\u2029": "\\u2029" };
const indent = (text) => text.replace(/^(?=.)/gm, "  ");
const identifier = /^[A-Za-z_$][\w$]*$/;
const property = (key) => (identifier.test(key) ? key : JSON.stringify(key));

/** A parameter becomes a variable of the written function, beside the helpers the function calls. */
function checkName(name) {
  try {
    if (!identifier.test(name) || Object.values(HELPERS).flat().includes(name)) throw new Error();
    new Function(`"use strict"; const ${name} = 0;`);
  } catch {
    throw new Error(`"${name}" cannot be the name of a parameter.`);
  }
}

/** The parameters of a message with their TypeScript types. */
function parameters(elements, found = new Map()) {
  const add = (name, type) => {
    checkName(name);
    const known = found.get(name);
    found.set(name, !known || known === "string | number" ? type : known);
  };
  for (const element of elements) {
    if (element.type === TYPE.argument) add(element.value, "string | number");
    else if (element.type === TYPE.number && !element.style) add(element.value, "number");
    else if (element.type === TYPE.plural || element.type === TYPE.select) {
      const keys = Object.keys(element.options);
      const isBoolean = keys.includes("true") || keys.includes("false");
      add(element.value, element.type === TYPE.plural ? "number" : isBoolean ? "boolean" : "string");
      for (const option of Object.values(element.options)) parameters(option.value, found);
      if (element.offset || (element.pluralType ?? "cardinal") !== "cardinal") {
        throw new Error(`"${element.value}" uses a format this script does not support.`);
      }
    } else if (element.type !== TYPE.literal && element.type !== TYPE.pound) {
      throw new Error(`"${element.value}" uses a format this script does not support.`);
    }
  }
  return found;
}

/** The parameters whose value the message writes or compares. A plural or select with only "other" does neither. */
function readParameters(elements, found = new Set()) {
  for (const { type, value, options } of elements) {
    if (type === TYPE.argument || type === TYPE.number || Object.keys(options ?? {}).length > 1) found.add(value);
    for (const option of Object.values(options ?? {})) {
      if (option.value.some((element) => element.type === TYPE.pound)) found.add(value);
      readParameters(option.value, found);
    }
  }
  return found;
}

/** The body of a template literal that writes the message. `pound` is the number that `#` stands for. */
function template(elements, language, pound) {
  const literal = (text) =>
    text.replace(/[`\\]|\$\{/g, "\\$&").replace(/[\n\r\u2028\u2029]/g, (character) => escapes[character]);
  return elements
    .map((element, index) => {
      const particleOf = (value) => Object.keys(PARTICLES).find((particle) => value?.startsWith(particle));
      const [before, after] = [elements[index - 1], elements[index + 1]];
      if (element.type === TYPE.literal) {
        const particle = before?.type === TYPE.argument && particleOf(element.value);
        return literal(particle ? element.value.slice(particle.length) : element.value);
      }
      const particle = after?.type === TYPE.literal && particleOf(after.value);
      if (element.type === TYPE.argument && particle) return `\${${PARTICLES[particle]}(String(${element.value}))}`;
      if (element.type === TYPE.pound) return `\${formatNumber(${pound})}`;
      if (element.type === TYPE.argument) return `\${${element.value}}`;
      if (element.type === TYPE.number) return `\${formatNumber(${element.value})}`;
      const { value: name, options } = element;
      const branch = (key) => `\`${template(options[key].value, language, name)}\``;
      const { other: _, ...cases } = options;
      if (Object.keys(cases).length === 0) return template(options.other.value, language, name);
      // "=1" goes before "one", as ICU does.
      const keys = Object.keys(cases).sort((a, b) => Number(b.startsWith("=")) - Number(a.startsWith("=")));
      const booleans = { true: name, false: `!${name}` };
      const chosen = keys.reduceRight((rest, key) => {
        const test =
          element.type === TYPE.select
            ? (booleans[key] ?? `${name} === ${JSON.stringify(key)}`)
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
    if (!isNote(key) && !Object.hasOwn(source, key)) throw new Error(`${language}: "${at(key)}" is not in ${SOURCE}.`);
  }
  const texts = Object.entries(source).filter(([key]) => !isNote(key));
  const lines = texts.map(([key, text]) => {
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
    const read = expected.filter((name) => readParameters(elements).has(name));
    const names = read.length > 0 ? `{ ${read.join(", ")} }` : "_";
    return `${property(key)}: (${names}: { ${signature} }) => \`${template(elements, language)}\`,`;
  });
  return `{\n${indent(lines.join("\n"))}\n}`;
}

/** The module of one section. `tables` holds the section in the order of LANGUAGES. */
function buildSection(tables, origin) {
  const languages = LANGUAGES.map((language, index) => `${language}: ${build(tables[0], tables[index], tables, language)},`);
  const body = indent(languages.join("\n"));
  const imports = Object.entries(HELPERS).flatMap(([module, names]) => {
    const used = names.filter((name) => body.includes(`\${${name}(`) || (name === "pluralForm" && body.includes(`${name}("`)));
    return used.length > 0 ? [`import { ${used.join(", ")} } from "${module}";`] : [];
  });
  return [
    `// Written by scripts/build-messages.mjs from ${origin}. Do not edit.`,
    ...imports,
    'import { defineMessages } from "~/lib/messages";',
    "",
    "export const messages = defineMessages({",
    body,
    "});",
    "",
  ].join("\n");
}

function main(root, check) {
  const output = join(root, "app/messages");
  const read = (language, file) => {
    try {
      return JSON.parse(readFileSync(join(root, "messages", language, file), "utf8"));
    } catch (error) {
      throw new Error(`messages/${language}/${file}: ${error.message}`);
    }
  };
  const modules = new Map();
  const files = LANGUAGES.map((language) => readdirSync(join(root, "messages", language)).sort());
  if (new Set(files.map(String)).size > 1) throw new Error(`Each of ${LANGUAGES.join(", ")} needs the same files.`);
  for (const file of files[0]) {
    const group = file.replace(/\.json$/, "");
    const groups = LANGUAGES.map((language) => read(language, file));
    for (const section of new Set(groups.flatMap(Object.keys))) {
      if (isNote(section)) continue;
      const origin = `"${section}" in messages/*/${file}`;
      const target = join(group, `${kebab(section)}.ts`);
      if (modules.has(target)) throw new Error(`${origin}: another section also writes ${target}.`);
      try {
        const tables = groups.map((sections) => sections[section] ?? {});
        modules.set(target, buildSection(tables, origin));
      } catch (error) {
        throw new Error(`${origin}: ${error.message}`);
      }
    }
  }
  const existing = existsSync(output) ? readdirSync(output, { recursive: true }).filter((file) => file.endsWith(".ts")) : [];
  const outdated = existing.filter((file) => !modules.has(file));
  const changed = [...modules].filter(([file, text]) => !existing.includes(file) || readFileSync(join(output, file), "utf8") !== text);
  if (check && outdated.length + changed.length > 0) {
    const files = [...outdated, ...changed.map(([file]) => file)].join(", ");
    console.error(`Run \`pnpm run messages\`. Out of date in app/messages: ${files}`);
    process.exit(1);
  }
  for (const file of outdated) rmSync(join(output, file));
  for (const [file, text] of changed) {
    mkdirSync(dirname(join(output, file)), { recursive: true });
    writeFileSync(join(output, file), text);
  }
}

const options = process.argv.slice(2);
const directory = options.find((option) => !option.startsWith("--"));
main(directory ?? join(dirname(fileURLToPath(import.meta.url)), ".."), options.includes("--check"));
