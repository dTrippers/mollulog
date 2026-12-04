import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "@jest/globals";

// A page whose loader sends a signed-out visitor away (to `/unauthorized`, or anywhere else) shows the signed-in
// person's own data, so its link opens nothing the same for anyone else. The mobile top bar's share button must be hidden there through
// `handle.pageShare: hideAlways`, on the route itself or on a layout above it.

const routesDirectory = join(process.cwd(), "app", "routes");
const UNAUTHORIZED = /["'`]\/unauthorized\b/;

// Routes whose loader sends a signed-out visitor away but whose signed-in render is not a personal page.
const ALLOWED_WITHOUT_RULE: Record<string, string> = {
  "$username.parties.edit.$id": "the loader always redirects (to the timeline editor or the parties list)",
};

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

// Shared helpers in route folders that redirect a signed-out visitor, such as `requireRaidRecordOwner`.
function signInHelperNames(): string[] {
  return listFiles(routesDirectory)
    .filter((path) => path.includes("_components") && /\.tsx?$/.test(path))
    .flatMap((path) => {
      const source = readFileSync(path, "utf8");
      if (!UNAUTHORIZED.test(source)) return [];
      return [...source.matchAll(/^export (?:async )?function (\w+)/gm)].map((match) => match[1]);
    });
}

function splitTopLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of list) {
    if ("([{".includes(char)) depth += 1;
    if (")]}".includes(char)) depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current);
  return parts.map((part) => part.trim());
}

// Names bound to the signed-in person: `const user = await getActiveSensei(...)`, or the matching element of a
// destructured `await Promise.all([...])` that calls it.
function signedInBindings(source: string): string[] {
  const names = [...source.matchAll(/(?:const|let)\s+(\w+)\s*=\s*await\s+getActiveSensei\(/g)].map((match) => match[1]);
  for (const match of source.matchAll(/const\s+\[([^\]]+)\]\s*=\s*await\s+Promise\.all\(\[([\s\S]*?)\]\);/g)) {
    const bindings = splitTopLevel(match[1]);
    splitTopLevel(match[2]).forEach((call, index) => {
      if (call.includes("getActiveSensei(") && bindings[index]) names.push(bindings[index]);
    });
  }
  return names;
}

// `if (!user) return redirect(...)` (or `throw redirect`), with or without braces, to any target.
function redirectsWhenSignedOut(source: string): boolean {
  return signedInBindings(source).some((name) =>
    new RegExp(`if\\s*\\(\\s*!\\s*${name}\\s*\\)\\s*\\{?\\s*(?:return|throw)\\s+redirect\\(`).test(source),
  );
}

// The module without its `action`: an action that asks for sign-in does not make the page itself personal.
function withoutAction(source: string): string {
  return source.replace(/^export (?:const|async function|function) action\b[\s\S]*?(?=^export |$(?![\s\S]))/m, "");
}

const routeModules = readdirSync(routesDirectory, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.includes(".server."))
  .map((entry) => ({
    id: entry.name.replace(/\.tsx?$/, ""),
    source: readFileSync(join(routesDirectory, entry.name), "utf8"),
  }));
const sourceById = new Map(routeModules.map((route) => [route.id, route.source]));

function declaresHideAlways(id: string): boolean {
  return /pageShare:\s*hideAlways\b/.test(sourceById.get(id) ?? "");
}

// Flat route files nest by their dotted prefix: `edit.passkey` sits under `edit`, while `$username_.raids.new` has no
// `$username_` file and so no layout from `$username`.
function routeAndLayoutIds(id: string): string[] {
  const segments = id.split(".");
  return segments
    .map((_, index) => segments.slice(0, index + 1).join("."))
    .filter((candidate) => sourceById.has(candidate));
}

describe("share button on sign-in pages", () => {
  const helpers = signInHelperNames();

  it("finds the shared sign-in helpers", () => {
    expect(helpers).toEqual(expect.arrayContaining(["requireOAuthAppManager", "requireRaidRecordOwner"]));
  });

  it("hides the share button on every page whose loader requires sign-in", () => {
    const signInPages = routeModules.filter(({ id, source }) => {
      if (id.startsWith("api.") || id.startsWith("internal.")) return false;
      if (!/^export default\b/m.test(source)) return false;
      const rest = withoutAction(source);
      return (
        UNAUTHORIZED.test(rest) || redirectsWhenSignedOut(rest) || helpers.some((name) => rest.includes(`${name}(`))
      );
    });
    const missing = signInPages
      .filter(({ id }) => !(id in ALLOWED_WITHOUT_RULE))
      .filter(({ id }) => !routeAndLayoutIds(id).some(declaresHideAlways))
      .map(({ id }) => id);

    expect(signInPages.length).toBeGreaterThan(10);
    expect(missing).toEqual([]);
  });

  it("keeps the allowlist to routes that still send a signed-out visitor away", () => {
    for (const id of Object.keys(ALLOWED_WITHOUT_RULE)) {
      const rest = withoutAction(sourceById.get(id) ?? "");
      expect(UNAUTHORIZED.test(rest) || redirectsWhenSignedOut(rest)).toBe(true);
    }
  });

  it("recognises a redirect elsewhere when the signed-in person is missing", () => {
    const source = [
      "const [timeline, currentUser] = await Promise.all([load(a, b), getActiveSensei(env, request, ctx)]);",
      "if (!currentUser) {",
      "  return redirect(studentPath(uid));",
      "}",
    ].join("\n");
    expect(redirectsWhenSignedOut(source)).toBe(true);
    expect(
      redirectsWhenSignedOut("const sensei = await getActiveSensei(env, request);\nif (!sensei) return data(null);"),
    ).toBe(false);
  });
});
