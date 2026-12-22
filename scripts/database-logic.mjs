// Finds database logic (foreign keys, CHECK constraints, triggers, functions, procedures, and indexes or unique
// constraints with an expression, a WHERE clause or NULLS NOT DISTINCT) in SQL migrations and Drizzle schemas, and
// compares it with a list of the items that already exist. MolluLog's databases hold no business logic: validation and
// cascades belong in application code, and an index covers plain columns only. Only node built-ins are used, so the
// file runs without installing any dependency.
import { readFileSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";

const IDENTIFIER = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)(?:\s*\.\s*(?:"[^"]+"|[A-Za-z_][\w$]*))?`;
// PostgreSQL's NAMEDATALEN - 1.
const MAX_IDENTIFIER_LENGTH = 63;

function lineNumberAt(source, index) {
  return source.slice(0, index).split("\n").length;
}

function lineAt(source, index) {
  return source.split("\n")[lineNumberAt(source, index) - 1]?.trim() ?? "";
}

function blank(text) {
  return text.replace(/[^\n]/g, " ");
}

function normalizeIdentifier(identifier) {
  const parts = identifier.split(".").map((part) => {
    const trimmed = part.trim();
    return trimmed.startsWith('"') ? trimmed.slice(1, -1) : trimmed.toLowerCase();
  });
  return parts.length === 2 && parts[0] === "public" ? parts[1] : parts.join(".");
}

const DO_BLOCK_START = /\bDO(?:\s+LANGUAGE\s+[A-Za-z_]\w*)?\s*$/i;

// Replaces comments, string literals and dollar-quoted bodies with spaces, keeping every offset and line break, so
// that keywords inside them are not read as DDL. Double-quoted identifiers are kept. The body of a DO block runs as
// SQL, so only its own comments and string literals are replaced.
export function maskSql(source) {
  let masked = "";
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    let match = rest.match(/^--[^\n]*/) ?? rest.match(/^\/\*[\s\S]*?(?:\*\/|$)/);
    if (match) {
      masked += blank(match[0]);
      index += match[0].length;
      continue;
    }
    match = rest.match(/^'(?:[^']|'')*(?:'|$)/);
    if (match) {
      masked += blank(match[0]);
      index += match[0].length;
      continue;
    }
    match = rest.match(/^"(?:[^"]|"")*(?:"|$)/);
    if (match) {
      masked += match[0];
      index += match[0].length;
      continue;
    }
    match = rest.match(/^\$([A-Za-z_]\w*)?\$/);
    if (match) {
      const end = source.indexOf(match[0], index + match[0].length);
      const stop = end === -1 ? source.length : end + match[0].length;
      if (DO_BLOCK_START.test(masked)) {
        const bodyEnd = end === -1 ? source.length : end;
        const body = maskSql(source.slice(index + match[0].length, bodyEnd));
        masked += blank(match[0]) + body + blank(source.slice(bodyEnd, stop));
      } else {
        masked += blank(source.slice(index, stop));
      }
      index = stop;
      continue;
    }
    masked += source[index];
    index += 1;
  }
  return masked;
}

function splitTopLevel(text, offset, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    else if (character === separator && depth === 0) {
      parts.push({ text: text.slice(start, index), offset: offset + start });
      start = index + 1;
    }
  }
  parts.push({ text: text.slice(start), offset: offset + start });
  return parts.filter((part) => part.text.trim() !== "");
}

function closingParenthesis(text, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    else if (text[index] === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function identifierList(text) {
  return text
    .split(",")
    .map((part) => normalizeIdentifier(part))
    .filter(Boolean);
}

// PostgreSQL's makeObjectName: shortens the longer of the two names until "<name1>_<name2>_<label>" fits.
export function postgresConstraintName(table, columns, label) {
  const name2 = columns.length > 0 ? columns.join("_") : "";
  let name1Length = table.length;
  let name2Length = name2.length;
  const available = MAX_IDENTIFIER_LENGTH - (name2 ? 1 : 0) - (label.length + 1);
  while (name1Length + name2Length > available) {
    if (name1Length > name2Length) name1Length -= 1;
    else name2Length -= 1;
  }
  return [table.slice(0, name1Length), name2.slice(0, name2Length), label].filter(Boolean).join("_");
}

export function itemKey(item) {
  switch (item.kind) {
    case "foreign key":
      return `foreign key ${item.table}(${item.columns.join(", ")}) references ${item.referencedTable}`;
    case "check":
      return `check ${item.table}.${item.constraintName}`;
    case "index":
      return `index ${item.table}.${item.constraintName}`;
    case "trigger":
      return `trigger ${item.name} on ${item.table}`;
    default:
      return `${item.kind} ${item.name}`;
  }
}

function unparsed(keyword, filename, source, index) {
  return {
    kind: "unparsed",
    name: `${keyword} at ${filename}:${lineNumberAt(source, index)}`,
    location: { filename, lineNumber: lineNumberAt(source, index), line: lineAt(source, index) },
  };
}

// Reads one element of CREATE TABLE or one ADD action of ALTER TABLE: a column definition or a table constraint.
function constraintsInElement(table, element, context) {
  const items = [];
  const text = element.text;
  const location = (relativeIndex) => {
    const index = element.offset + relativeIndex;
    return {
      filename: context.filename,
      lineNumber: lineNumberAt(context.source, index),
      line: lineAt(context.source, index),
    };
  };
  const leading = text.match(/^\s*/)[0].length;
  const head = text.slice(leading);
  const isTableConstraint = /^(?:CONSTRAINT\b|FOREIGN\s+KEY\b|CHECK\s*\(|PRIMARY\s+KEY\b|UNIQUE\b|EXCLUDE\b)/i.test(
    head,
  );
  const column = isTableConstraint
    ? undefined
    : normalizeIdentifier(head.match(new RegExp(`^${IDENTIFIER}`))?.[0] ?? "");

  // A unique constraint is backed by an index of the same name; NULLS NOT DISTINCT is logic like an index's.
  const uniqueNullsNotDistinct = text.match(
    new RegExp(
      String.raw`(?:\bCONSTRAINT\s+(${IDENTIFIER})\s+)?\bUNIQUE\s+NULLS\s+NOT\s+DISTINCT\b(?:\s*\(([^)]*)\))?`,
      "i",
    ),
  );
  if (uniqueNullsNotDistinct) {
    const [, name, uniqueColumns] = uniqueNullsNotDistinct;
    const columns = uniqueColumns === undefined ? (column ? [column] : []) : identifierList(uniqueColumns);
    items.push({
      kind: "index",
      table,
      columns,
      constraintName: name ? normalizeIdentifier(name) : postgresConstraintName(table, columns, "key"),
      reasons: ["NULLS NOT DISTINCT"],
      location: location(uniqueNullsNotDistinct.index),
    });
  }

  const constraintPattern = new RegExp(
    String.raw`(?:\bCONSTRAINT\s+(${IDENTIFIER})\s+)?(?:\bFOREIGN\s+KEY\s*\(([^)]*)\)\s*)?\bREFERENCES\s+(${IDENTIFIER})|(?:\bCONSTRAINT\s+(${IDENTIFIER})\s+)?\bCHECK\s*\(|\bFOREIGN\s+KEY\b`,
    "gi",
  );
  for (const match of text.matchAll(constraintPattern)) {
    const [whole, fkName, fkColumns, referencedTable, checkName] = match;
    if (referencedTable) {
      const columns = fkColumns === undefined ? (column ? [column] : []) : identifierList(fkColumns);
      if (columns.length === 0) {
        items.push(unparsed("REFERENCES", context.filename, context.source, element.offset + match.index));
        continue;
      }
      items.push({
        kind: "foreign key",
        table,
        columns,
        referencedTable: normalizeIdentifier(referencedTable),
        constraintName: fkName ? normalizeIdentifier(fkName) : postgresConstraintName(table, columns, "fkey"),
        location: location(match.index),
      });
    } else if (/CHECK\s*\($/i.test(whole)) {
      items.push({
        kind: "check",
        table,
        columns: column ? [column] : [],
        constraintName: checkName
          ? normalizeIdentifier(checkName)
          : postgresConstraintName(table, column ? [column] : [], "check"),
        location: location(match.index),
      });
    } else {
      // FOREIGN KEY without a REFERENCES clause this parser could read.
      items.push(unparsed("FOREIGN KEY", context.filename, context.source, element.offset + match.index));
    }
  }
  return items;
}

function sqlFiles(directory) {
  return readdirSync(directory)
    .filter((filename) => filename.endsWith(".sql"))
    .sort();
}

function sqlPattern(pattern) {
  return new RegExp(pattern.replaceAll("IDENT", IDENTIFIER), "i");
}

const CREATE_TABLE = sqlPattern(
  String.raw`^\s*CREATE\s+(?:(?:GLOBAL|LOCAL)\s+)?(?:(?:TEMP|TEMPORARY|UNLOGGED)\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(IDENT)`,
);
const ALTER_TABLE = sqlPattern(String.raw`^\s*ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(IDENT)`);
const ADD_ACTION = /^\s*ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?/i;
const DROP_CONSTRAINT_ACTION = sqlPattern(String.raw`^\s*DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?(IDENT)`);
const DROP_COLUMN_ACTION = sqlPattern(String.raw`^\s*DROP\s+(?:COLUMN\s+)?(?:IF\s+EXISTS\s+)?(IDENT)`);
const RENAME_TABLE_ACTION = sqlPattern(String.raw`^\s*RENAME\s+TO\s+(IDENT)`);
const RENAME_CONSTRAINT_ACTION = sqlPattern(String.raw`^\s*RENAME\s+CONSTRAINT\s+(IDENT)\s+TO\s+(IDENT)`);
const RENAME_COLUMN_ACTION = sqlPattern(String.raw`^\s*RENAME\s+(?:COLUMN\s+)?(IDENT)\s+TO\s+(IDENT)`);
const CREATE_TRIGGER = sqlPattern(
  String.raw`^\s*CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+(?:IF\s+NOT\s+EXISTS\s+)?(IDENT)[\s\S]*?\bON\s+(IDENT)`,
);
const CREATE_ROUTINE = sqlPattern(String.raw`^\s*CREATE\s+(?:OR\s+REPLACE\s+)?(FUNCTION|PROCEDURE)\s+(IDENT)`);
const DROP_TRIGGER = sqlPattern(String.raw`^\s*DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?(IDENT)(?:\s+ON\s+(IDENT))?`);
const DROP_ROUTINE = /^\s*DROP\s+(FUNCTION|PROCEDURE)\s+(?:IF\s+EXISTS\s+)?([\s\S]*)$/i;
const DROP_TABLE = /^\s*DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\s\S]*)$/i;
const CREATE_INDEX = sqlPattern(
  String.raw`^\s*CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:(?:IF\s+NOT\s+EXISTS\s+)?(IDENT)\s+)?ON\s+(?:ONLY\s+)?(IDENT)\s*(?:USING\s+IDENT\s*)?\(`,
);
const DROP_INDEX = /^\s*DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?([\s\S]*)$/i;
const ALTER_INDEX_RENAME = sqlPattern(
  String.raw`^\s*ALTER\s+INDEX\s+(?:IF\s+EXISTS\s+)?(IDENT)\s+RENAME\s+TO\s+(IDENT)`,
);
// One element of an index's column list that names a plain column, with an optional collation, operator class, order
// and nulls order. Anything else is an expression.
const PLAIN_INDEX_ELEMENT = sqlPattern(
  String.raw`^\s*(IDENT)(?:\s+COLLATE\s+IDENT)?(?:\s+(?!ASC\b|DESC\b|NULLS\b)IDENT)?(?:\s+(?:ASC|DESC))?(?:\s+NULLS\s+(?:FIRST|LAST))?\s*$`,
);
const CONSTRAINT_KEYWORD = /\bREFERENCES\b|\bFOREIGN\s+KEY\b|\bCHECK\s*\(/i;
// A CREATE INDEX that CREATE_INDEX cannot read, such as one inside a DO block, is reported as unparsed.
const LOGIC_KEYWORD =
  /\bREFERENCES\b|\bFOREIGN\s+KEY\b|\bCHECK\s*\(|\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?(?:TRIGGER|FUNCTION|PROCEDURE)\b|\bCREATE\s+(?:UNIQUE\s+)?INDEX\b/i;

function droppedNames(list) {
  return splitTopLevel(list.replace(/\b(?:CASCADE|RESTRICT)\s*$/i, ""), 0, ",").map((part) =>
    normalizeIdentifier(part.text.replace(/\([\s\S]*$/, "")),
  );
}

// Applies one ALTER TABLE action to the items found so far, and returns the table name after it.
function applyAlterTableAction(state, table, action) {
  const add = action.text.match(ADD_ACTION);
  if (add) {
    const element = { text: action.text.slice(add[0].length), offset: action.offset + add[0].length };
    state.items.push(...constraintsInElement(table, element, state.context));
    return table;
  }
  const dropConstraint = action.text.match(DROP_CONSTRAINT_ACTION);
  if (dropConstraint) {
    const name = normalizeIdentifier(dropConstraint[1]);
    state.items = state.items.filter((item) => !(item.table === table && item.constraintName === name));
    return table;
  }
  const dropColumn = action.text.match(DROP_COLUMN_ACTION);
  if (dropColumn) {
    const column = normalizeIdentifier(dropColumn[1]);
    state.items = state.items.filter((item) => !(item.table === table && item.columns?.includes(column)));
    return table;
  }
  const renameTable = action.text.match(RENAME_TABLE_ACTION);
  if (renameTable) {
    const renamed = normalizeIdentifier(renameTable[1]);
    for (const item of state.items) {
      if (item.table === table) item.table = renamed;
      if (item.referencedTable === table) item.referencedTable = renamed;
    }
    return renamed;
  }
  const renameConstraint = action.text.match(RENAME_CONSTRAINT_ACTION);
  if (renameConstraint) {
    const from = normalizeIdentifier(renameConstraint[1]);
    for (const item of state.items) {
      if (item.table === table && item.constraintName === from) {
        item.constraintName = normalizeIdentifier(renameConstraint[2]);
      }
    }
    return table;
  }
  const renameColumn = action.text.match(RENAME_COLUMN_ACTION);
  if (renameColumn) {
    const from = normalizeIdentifier(renameColumn[1]);
    const to = normalizeIdentifier(renameColumn[2]);
    for (const item of state.items) {
      if (item.table === table && item.columns) {
        item.columns = item.columns.map((column) => (column === from ? to : column));
      }
    }
    return table;
  }
  const keyword = action.text.match(CONSTRAINT_KEYWORD);
  if (keyword) {
    state.items.push(
      unparsed("constraint", state.context.filename, state.context.source, action.offset + keyword.index),
    );
  }
  return table;
}

// The identifiers an index's text mentions, as the columns it depends on: PostgreSQL drops an index with any column its
// key, expression or predicate uses. Keywords are included too; they never match a dropped column's name.
function mentionedIdentifiers(text) {
  return [...text.matchAll(/"(?:[^"]|"")+"|[A-Za-z_][\w$]*/g)].map((match) => normalizeIdentifier(match[0]));
}

// Reads CREATE INDEX and returns an item when the index has an expression, a WHERE clause or NULLS NOT DISTINCT, null
// for an index over plain columns, or an unparsed item when its column list cannot be read.
function indexItem(text, match, location, context, offset) {
  const open = match[0].length - 1;
  const close = closingParenthesis(text, open);
  if (close === -1) return unparsed("CREATE INDEX", context.filename, context.source, offset + text.search(/\S/));
  const elements = splitTopLevel(text.slice(open + 1, close), 0, ",");
  const rest = text.slice(close + 1);
  const reasons = [];
  if (elements.some((element) => !PLAIN_INDEX_ELEMENT.test(element.text))) reasons.push("expression");
  if (/\bNULLS\s+NOT\s+DISTINCT\b/i.test(rest)) reasons.push("NULLS NOT DISTINCT");
  if (/\bWHERE\b/i.test(rest)) reasons.push("WHERE");
  if (reasons.length === 0) return null;
  if (!match[1]) return unparsed("CREATE INDEX without a name", context.filename, context.source, offset);
  return {
    kind: "index",
    table: normalizeIdentifier(match[2]),
    columns: mentionedIdentifiers(text.slice(open)),
    constraintName: normalizeIdentifier(match[1]),
    reasons,
    location: location(),
  };
}

// Applies one statement to the items found so far. Returns false for a statement it does not handle.
function applyStatement(state, statement) {
  const { text, offset } = statement;
  const { filename, source } = state.context;
  const location = () => {
    const index = offset + text.search(/\S/);
    return { filename, lineNumber: lineNumberAt(source, index), line: lineAt(source, index) };
  };

  const createTable = text.match(CREATE_TABLE);
  if (createTable) {
    const table = normalizeIdentifier(createTable[1]);
    const open = text.indexOf("(", createTable[0].length);
    const close = open === -1 ? -1 : closingParenthesis(text, open);
    if (close === -1) return false;
    for (const element of splitTopLevel(text.slice(open + 1, close), offset + open + 1, ",")) {
      state.items.push(...constraintsInElement(table, element, state.context));
    }
    return true;
  }
  const alterTable = text.match(ALTER_TABLE);
  if (alterTable) {
    let table = normalizeIdentifier(alterTable[1]);
    for (const action of splitTopLevel(text.slice(alterTable[0].length), offset + alterTable[0].length, ",")) {
      table = applyAlterTableAction(state, table, action);
    }
    return true;
  }
  const createIndex = text.match(CREATE_INDEX);
  if (createIndex) {
    const item = indexItem(text, createIndex, location, state.context, offset);
    if (item) state.items.push(item);
    return true;
  }
  const dropIndex = text.match(DROP_INDEX);
  if (dropIndex) {
    const names = droppedNames(dropIndex[1]);
    state.items = state.items.filter((item) => !(item.kind === "index" && names.includes(item.constraintName)));
    return true;
  }
  const alterIndexRename = text.match(ALTER_INDEX_RENAME);
  if (alterIndexRename) {
    const from = normalizeIdentifier(alterIndexRename[1]);
    for (const item of state.items) {
      if (item.kind === "index" && item.constraintName === from) {
        item.constraintName = normalizeIdentifier(alterIndexRename[2]);
      }
    }
    return true;
  }
  const createTrigger = text.match(CREATE_TRIGGER);
  if (createTrigger) {
    state.items.push({
      kind: "trigger",
      name: normalizeIdentifier(createTrigger[1]),
      table: normalizeIdentifier(createTrigger[2]),
      location: location(),
    });
    return true;
  }
  const createRoutine = text.match(CREATE_ROUTINE);
  if (createRoutine) {
    state.items.push({
      kind: createRoutine[1].toLowerCase(),
      name: normalizeIdentifier(createRoutine[2]),
      location: location(),
    });
    return true;
  }
  const dropTrigger = text.match(DROP_TRIGGER);
  if (dropTrigger) {
    const name = normalizeIdentifier(dropTrigger[1]);
    const table = dropTrigger[2] && normalizeIdentifier(dropTrigger[2]);
    state.items = state.items.filter(
      (item) => !(item.kind === "trigger" && item.name === name && (!table || item.table === table)),
    );
    return true;
  }
  const dropRoutine = text.match(DROP_ROUTINE);
  if (dropRoutine) {
    const kind = dropRoutine[1].toLowerCase();
    const names = droppedNames(dropRoutine[2]);
    state.items = state.items.filter((item) => !(item.kind === kind && names.includes(item.name)));
    return true;
  }
  const dropTable = text.match(DROP_TABLE);
  if (dropTable) {
    // A table's own items go with it. Foreign keys of other tables that reference it go only with CASCADE (PostgreSQL);
    // without it PostgreSQL refuses the drop, and SQLite keeps them, as in a D1 table rebuild.
    const cascade = /\bCASCADE\s*$/i.test(dropTable[1]);
    const tables = droppedNames(dropTable[1]);
    state.items = state.items.filter(
      (item) => !tables.includes(item.table) && !(cascade && tables.includes(item.referencedTable)),
    );
    return true;
  }
  return false;
}

// Replays the migrations in filename order and returns the database logic that remains after the last one: an item
// that a later migration drops (DROP CONSTRAINT, DROP COLUMN, DROP TABLE, DROP TRIGGER, DROP FUNCTION, DROP INDEX) is
// gone, and a renamed table, column, constraint or index is followed. A constraint name that a migration does not state
// is PostgreSQL's generated one.
export function findSqlDatabaseLogic(directory) {
  const state = { items: [], context: undefined };
  for (const filename of sqlFiles(directory)) {
    const source = readFileSync(resolve(directory, filename), "utf8");
    state.context = { filename, source };
    for (const statement of splitTopLevel(maskSql(source), 0, ";")) {
      if (applyStatement(state, statement)) continue;
      // Any other statement that still mentions database logic, such as CREATE DOMAIN ... CHECK.
      const keyword = statement.text.match(LOGIC_KEYWORD);
      if (keyword) {
        const name = keyword[0].replace(/\s+/g, " ").toUpperCase();
        state.items.push(unparsed(name, filename, source, statement.offset + keyword.index));
      }
    }
  }
  return state.items;
}

// Replaces comments and template literal contents with spaces, keeping every offset and line break. Also returns the
// ranges of the template literals, where raw SQL such as sql`...` lives.
export function maskTypeScript(source) {
  let masked = "";
  const templates = [];
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    let match = rest.match(/^\/\/[^\n]*/) ?? rest.match(/^\/\*[\s\S]*?(?:\*\/|$)/);
    if (match) {
      masked += blank(match[0]);
      index += match[0].length;
      continue;
    }
    match = rest.match(/^"(?:[^"\\\n]|\\.)*"/) ?? rest.match(/^'(?:[^'\\\n]|\\.)*'/);
    if (match) {
      masked += match[0];
      index += match[0].length;
      continue;
    }
    match = rest.match(/^`(?:[^`\\]|\\[\s\S])*`/);
    if (match) {
      masked += `\`${blank(match[0].slice(1, -1))}\``;
      templates.push({ start: index, end: index + match[0].length });
      index += match[0].length;
      continue;
    }
    masked += source[index];
    index += 1;
  }
  return { masked, templates };
}

function drizzleTables(masked) {
  const tables = [];
  for (const match of masked.matchAll(/(?:\bconst\s+(\w+)\s*=\s*)?\bpgTable\(\s*"([^"]+)"\s*,\s*\{/g)) {
    const open = match.index + match[0].length - 1;
    const close = closingParenthesis(masked.replace(/\{/g, "(").replace(/\}/g, ")"), open);
    const body = masked.slice(open, close === -1 ? masked.length : close);
    const columns = new Map();
    for (const property of body.matchAll(/(?:^|[{,\n])\s*(\w+)\s*:\s*\w+\(\s*(?:"([^"]+)")?/g)) {
      columns.set(property[1], property[2] ?? property[1]);
    }
    tables.push({ variable: match[1], name: match[2], index: match.index, columns });
  }
  return tables;
}

// One argument of a Drizzle index's .on(), .onOnly() or .using() that names a plain column, such as `table.id` or
// `table.id.desc()`. Anything else, such as sql`...`, is an expression.
const PLAIN_DRIZZLE_INDEX_COLUMN =
  /^\s*\w+\s*\.\s*\w+(?:\s*\.\s*(?:(?:asc|desc|nullsFirst|nullsLast)\(\s*\)|op\(\s*"[^"]*"\s*\)))*\s*$/;

// The methods chained after a call that ends at `close`, such as .on(...).where(...), with their argument text.
function chainedCalls(masked, close) {
  const calls = [];
  let index = close + 1;
  for (;;) {
    const next = masked.slice(index).match(/^\s*\.\s*(\w+)\s*\(/);
    if (!next) return calls;
    const open = index + next[0].length - 1;
    const end = closingParenthesis(masked, open);
    if (end === -1) return calls;
    calls.push({ method: next[1], args: masked.slice(open + 1, end) });
    index = end + 1;
  }
}

// Reads the indexes (index(), uniqueIndex()) and unique constraints (unique(), a column's .unique()) of a Drizzle schema
// that carry an expression, a WHERE clause or NULLS NOT DISTINCT. A name given by a string constant of the same file is
// resolved; a column's unnamed .unique() has Drizzle's name `<table>_<column>_unique`.
function drizzleIndexItems({ masked, source, filename, tableAt, location }) {
  const constants = new Map(
    [...masked.matchAll(/\bconst\s+(\w+)\s*=\s*"([^"]+)"\s*;/g)].map((match) => [match[1], match[2]]),
  );
  const items = [];
  for (const match of masked.matchAll(/(?<![.\w$])(uniqueIndex|index|unique)\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const close = closingParenthesis(masked, open);
    if (close === -1) continue;
    const reasons = [];
    for (const { method, args } of chainedCalls(masked, close)) {
      if (method === "on" || method === "onOnly" || method === "using") {
        const columns = splitTopLevel(args, 0, ",").slice(method === "using" ? 1 : 0);
        if (
          columns.some((column) => !PLAIN_DRIZZLE_INDEX_COLUMN.test(column.text)) &&
          !reasons.includes("expression")
        ) {
          reasons.push("expression");
        }
      } else if (method === "nullsNotDistinct") reasons.push("NULLS NOT DISTINCT");
      else if (method === "where") reasons.push("WHERE");
    }
    if (reasons.length === 0) continue;
    const table = tableAt(match.index);
    const nameArgument = masked.slice(open + 1, close).trim();
    const name = nameArgument.match(/^"([^"]+)"$/)?.[1] ?? constants.get(nameArgument);
    items.push(
      table && name
        ? { kind: "index", table: table.name, constraintName: name, reasons, location: location(match.index) }
        : unparsed(`${match[1]}(`, filename, source, match.index),
    );
  }
  for (const match of masked.matchAll(/\.unique\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const close = closingParenthesis(masked, open);
    if (close === -1) continue;
    const [nameArgument, config] = splitTopLevel(masked.slice(open + 1, close), 0, ",").map((part) => part.text.trim());
    const options = nameArgument?.startsWith("{") ? nameArgument : config;
    if (!options || !/\bnulls\s*:\s*["']not distinct["']/.test(options)) continue;
    const table = tableAt(match.index);
    const before = table ? masked.slice(table.index, match.index) : "";
    const property = [...before.matchAll(/(?:^|[{,\n])\s*(\w+)\s*:\s*\w+\(\s*(?:"([^"]+)")?/g)].at(-1);
    const name =
      nameArgument === options || nameArgument === undefined || nameArgument === "undefined"
        ? property && `${table.name}_${property[2] ?? property[1]}_unique`
        : (nameArgument.match(/^"([^"]+)"$/)?.[1] ?? constants.get(nameArgument));
    items.push(
      table && name
        ? {
            kind: "index",
            table: table.name,
            constraintName: name,
            reasons: ["NULLS NOT DISTINCT"],
            location: location(match.index),
          }
        : unparsed(".unique(", filename, source, match.index),
    );
  }
  return items;
}

// Reads the foreign keys (.references(), foreignKey()), CHECK constraints (check()), and indexes and unique constraints
// with an expression, a WHERE clause or NULLS NOT DISTINCT of a Drizzle schema file.
export function findDrizzleDatabaseLogic(schemaFile) {
  const source = readFileSync(schemaFile, "utf8");
  const { masked, templates } = maskTypeScript(source);
  const filename = basename(schemaFile);
  const tables = drizzleTables(masked);
  const tablesByVariable = new Map(tables.filter((table) => table.variable).map((table) => [table.variable, table]));
  const tableAt = (index) => tables.filter((table) => table.index < index).at(-1);
  const location = (index) => ({
    filename: schemaFile,
    lineNumber: lineNumberAt(source, index),
    line: lineAt(source, index),
  });
  const items = [];

  for (const match of masked.matchAll(/\.references\s*\(|\bforeignKey\s*\(|\bcheck\s*\(/g)) {
    const index = match.index;
    const table = tableAt(index);
    const keyword = match[0].replace(/\s*\($/, "");
    if (!table) {
      items.push(unparsed(`${keyword}(`, filename, source, index));
      continue;
    }
    const after = masked.slice(index + match[0].length);

    if (keyword === ".references") {
      const before = masked.slice(table.index, index);
      const property = [...before.matchAll(/(?:^|[{,\n])\s*(\w+)\s*:\s*\w+\(\s*(?:"([^"]+)")?/g)].at(-1);
      const reference = after.match(/^\s*\(\s*\)\s*(?::\s*[\w<>]+\s*)?=>\s*(\w+)\.(\w+)/);
      if (!property || !reference) {
        items.push(unparsed(".references(", filename, source, index));
        continue;
      }
      items.push({
        kind: "foreign key",
        table: table.name,
        columns: [property[2] ?? property[1]],
        referencedTable: tablesByVariable.get(reference[1])?.name ?? reference[1],
        location: location(index),
      });
    } else if (keyword === "foreignKey") {
      const columns = after.match(/^\s*\{[\s\S]*?\bcolumns\s*:\s*\[([^\]]*)\]/);
      const foreignColumns = after.match(/^\s*\{[\s\S]*?\bforeignColumns\s*:\s*\[\s*(\w+)\./);
      if (!columns || !foreignColumns) {
        items.push(unparsed("foreignKey(", filename, source, index));
        continue;
      }
      items.push({
        kind: "foreign key",
        table: table.name,
        columns: columns[1]
          .split(",")
          .map((column) => column.trim().split(".").at(-1))
          .filter(Boolean)
          .map((key) => table.columns.get(key) ?? key),
        referencedTable: tablesByVariable.get(foreignColumns[1])?.name ?? foreignColumns[1],
        location: location(index),
      });
    } else {
      const name = after.match(/^\s*"([^"]+)"/);
      items.push(
        name
          ? { kind: "check", table: table.name, constraintName: name[1], location: location(index) }
          : unparsed("check(", filename, source, index),
      );
    }
  }

  items.push(...drizzleIndexItems({ masked, source, filename, tableAt, location }));

  // Raw SQL inside a template literal, such as sql`CREATE TRIGGER ...`.
  for (const template of templates) {
    const text = source.slice(template.start, template.end);
    const pattern =
      /\bREFERENCES\b|\bFOREIGN\s+KEY\b|\bCHECK\s*\(|\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?(?:TRIGGER|FUNCTION|PROCEDURE)\b/gi;
    for (const match of text.matchAll(pattern)) {
      items.push(
        unparsed(`SQL ${match[0].replace(/\s+/g, " ").toUpperCase()}`, filename, source, template.start + match.index),
      );
    }
  }
  return items;
}

export function readExistingItems(listFile) {
  return JSON.parse(readFileSync(listFile, "utf8"));
}

// Compares what was found with the list of existing items. A found item that is not listed is new; a listed item that
// is not found is stale and must be removed from the list.
export function compareWithExistingItems(items, existingKeys) {
  const listed = new Set(existingKeys);
  const found = new Set(items.map(itemKey));
  return {
    newItems: items.filter((item) => !listed.has(itemKey(item))),
    staleKeys: existingKeys.filter((key) => !found.has(key)),
  };
}

export function formatProblems({ source, listFile, newItems, staleKeys }) {
  const lines = [];
  if (newItems.length > 0) {
    lines.push(
      `${source[0].toUpperCase()}${source.slice(1)} must not add foreign keys, CHECK constraints, triggers, functions or procedures, or indexes with an expression, a WHERE clause or NULLS NOT DISTINCT. Validate and cascade in application code instead, and index plain columns:`,
    );
    for (const item of newItems) {
      const { filename, lineNumber, line } = item.location;
      const reasons = item.reasons ? ` [${item.reasons.join(", ")}]` : "";
      lines.push(
        `- ${itemKey(item)}${reasons} (${item.kind === "unparsed" ? line : `${filename}:${lineNumber} ${line}`})`,
      );
    }
  }
  if (staleKeys.length > 0) {
    lines.push(`${listFile} lists items that are no longer in ${source}. Remove them from the list:`);
    for (const key of staleKeys) lines.push(`- ${key}`);
  }
  return lines;
}

// Every table has these columns (docs/data/database.md).
export const STANDARD_COLUMNS = ["id", "created_at", "updated_at"];
const TABLE_CONSTRAINT_ELEMENT = /^\s*(?:CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK|EXCLUDE|LIKE)\b/i;
const LEADING_IDENTIFIER = sqlPattern(String.raw`^\s*(IDENT)`);

export function standardColumnsKey(item) {
  return `table ${item.table} lacks ${item.missing.join(", ")}`;
}

// Replays the migrations in filename order, following each table's columns through CREATE TABLE, ALTER TABLE (ADD and
// DROP COLUMN, RENAME COLUMN, RENAME TO) and DROP TABLE, and returns the tables that end without one of the standard
// columns. A retired table (`zzz_` prefix) is left out.
export function findTablesWithoutStandardColumns(directory) {
  const tables = new Map();
  for (const filename of sqlFiles(directory)) {
    const source = readFileSync(resolve(directory, filename), "utf8");
    for (const { text, offset } of splitTopLevel(maskSql(source), 0, ";")) {
      const createTable = text.match(CREATE_TABLE);
      if (createTable) {
        const open = text.indexOf("(", createTable[0].length);
        const close = open === -1 ? -1 : closingParenthesis(text, open);
        if (close === -1) continue;
        const columns = new Set();
        for (const element of splitTopLevel(text.slice(open + 1, close), 0, ",")) {
          if (TABLE_CONSTRAINT_ELEMENT.test(element.text)) continue;
          const column = element.text.match(LEADING_IDENTIFIER);
          if (column) columns.add(normalizeIdentifier(column[1]));
        }
        const index = offset + text.search(/\S/);
        tables.set(normalizeIdentifier(createTable[1]), {
          columns,
          location: { filename, lineNumber: lineNumberAt(source, index), line: lineAt(source, index) },
        });
        continue;
      }
      const alterTable = text.match(ALTER_TABLE);
      if (alterTable) {
        let name = normalizeIdentifier(alterTable[1]);
        for (const { text: action } of splitTopLevel(text.slice(alterTable[0].length), 0, ",")) {
          const table = tables.get(name);
          if (!table) break;
          const renameTable = action.match(RENAME_TABLE_ACTION);
          if (renameTable) {
            tables.delete(name);
            name = normalizeIdentifier(renameTable[1]);
            tables.set(name, table);
            continue;
          }
          if (DROP_CONSTRAINT_ACTION.test(action) || RENAME_CONSTRAINT_ACTION.test(action)) continue;
          const renameColumn = action.match(RENAME_COLUMN_ACTION);
          if (renameColumn) {
            table.columns.delete(normalizeIdentifier(renameColumn[1]));
            table.columns.add(normalizeIdentifier(renameColumn[2]));
            continue;
          }
          const dropColumn = action.match(DROP_COLUMN_ACTION);
          if (dropColumn) {
            table.columns.delete(normalizeIdentifier(dropColumn[1]));
            continue;
          }
          const add = action.match(ADD_ACTION);
          if (add) {
            const rest = action.slice(add[0].length);
            if (TABLE_CONSTRAINT_ELEMENT.test(rest)) continue;
            const column = rest.match(LEADING_IDENTIFIER);
            if (column) table.columns.add(normalizeIdentifier(column[1]));
          }
        }
        continue;
      }
      const dropTable = text.match(DROP_TABLE);
      if (dropTable) for (const name of droppedNames(dropTable[1])) tables.delete(name);
    }
  }
  return [...tables.entries()]
    .filter(([name]) => !name.startsWith("zzz_"))
    .map(([table, { columns, location }]) => ({
      table,
      missing: STANDARD_COLUMNS.filter((column) => !columns.has(column)),
      location,
    }))
    .filter((item) => item.missing.length > 0);
}
