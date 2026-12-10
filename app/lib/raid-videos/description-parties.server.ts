import type { RaidVideoPartyStudentUids } from "~/domain/raid-video";
import { RaidVideoAnthropicError, requestStructuredOutput } from "./anthropic.server";

// The rules of the 2026-12 PoC (decisions/mollulog-video-pipeline.md), with the file inputs inlined.
export const DESCRIPTION_PARTIES_PROMPT_VERSION = "description-poc-2026-12-v1";
export const DESCRIPTION_PARTIES_BATCH_SIZE = 5;
// A description longer than this is cut; party lists sit near the top of a description.
const DESCRIPTION_MAX_CHARS = 6000;
const PARTY_SIZE = 6;

export type RaidVideoStudentName = { uid: string; name: string; nameJa: string };

export function buildDescriptionPartiesPrompt(students: RaidVideoStudentName[]): string {
  const studentList = students.map((student) => `${student.nameJa}\t${student.name}`).join("\n");
  return `Task: extract Blue Archive raid party formations from YouTube video DESCRIPTIONS ONLY (plus the title). You must not guess from general game knowledge.

Input: a list of {n, id, title, description}. Student names: the list below (Japanese name<TAB>Korean name, one student per line; costume variants are separate students, e.g. "ホシノ（水着）" / "호시노(수영복)").

For each video output:
{"n": <n>, "id": "<id>", "has_parties": true|false, "parties": [{"armor": "<armor or null>", "students": ["<Japanese name exactly as in the student list>", ...]}], "notes": "<short reason>"}

Rules:
- has_parties=true only if the description itself lists the students used in at least one party of THIS run (编成/編成/パーティ/편성/파티, a list of names per attempt, chapter lines naming the party, etc.).
- Ignore channel boilerplate (favourite students, membership perks, links, hashtags, other videos' lists).
- Map every name or nickname to the exact Japanese name from the student list, including the costume variant when the description indicates it (e.g. 水着ホシノ, 수영복 호시노, 水ホシノ, 臨戦ホシノ). If a name cannot be mapped with confidence, write "?" + the original text (e.g. "?水着ホシノ").
- One party = one attempt (up to 4 strikers + 2 specials). Keep separate attempts as separate parties, in order. Put the armor type (軽装備/重装甲/特殊装甲/弾力装甲/構造装甲) if the description states which armor the party is for, else null.
- If the description has no party list, output has_parties=false and parties=[].
Return {"items": [...]} with one object per input video, in input order.

Students:
${studentList}`;
}

const DESCRIPTION_PARTIES_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          n: { type: "integer" },
          id: { type: "string" },
          has_parties: { type: "boolean" },
          parties: {
            type: "array",
            items: {
              type: "object",
              properties: {
                armor: { anyOf: [{ type: "string" }, { type: "null" }] },
                students: { type: "array", items: { type: "string" } },
              },
              required: ["armor", "students"],
              additionalProperties: false,
            },
          },
          notes: { type: "string" },
        },
        required: ["n", "id", "has_parties", "parties", "notes"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Student uids per party, judged party by party: a party is kept only when it names six students that all map to a
 * known student (a partial formation can match the wrong rank entry). A dropped party stays as an empty array so the
 * parties after it keep their place ("3편성" stays the third). Null when no party is left.
 */
export function resolveDescriptionParties(
  parties: Array<{ students: string[] }>,
  uidByJaName: Map<string, string>,
): RaidVideoPartyStudentUids | null {
  const resolved: RaidVideoPartyStudentUids = parties.map((party) => {
    if (party.students.length !== PARTY_SIZE) return [];
    const uids = party.students.map((name) => uidByJaName.get(name.trim()));
    return uids.every((uid): uid is string => uid !== undefined) ? uids : [];
  });
  return resolved.some((party) => party.length > 0) ? resolved : null;
}

export type DescriptionPartiesInput = { youtubeId: string; title: string; description: string };

export function parseDescriptionParties(
  parsed: Record<string, unknown>,
  inputs: DescriptionPartiesInput[],
  uidByJaName: Map<string, string>,
): Map<string, RaidVideoPartyStudentUids | null> {
  if (!Array.isArray(parsed.items)) {
    throw new RaidVideoAnthropicError("Anthropic description parties has no items");
  }
  const result = new Map<string, RaidVideoPartyStudentUids | null>();
  for (const item of parsed.items) {
    if (
      !isRecord(item) ||
      typeof item.n !== "number" ||
      typeof item.has_parties !== "boolean" ||
      !Array.isArray(item.parties)
    ) {
      throw new RaidVideoAnthropicError("Anthropic returned a malformed description parties item");
    }
    const input = inputs[item.n];
    if (!input || (typeof item.id === "string" && item.id !== input.youtubeId)) {
      throw new RaidVideoAnthropicError("Anthropic returned a description parties item for an unknown video");
    }
    const parties = item.parties.flatMap((party) =>
      isRecord(party) && Array.isArray(party.students)
        ? [{ students: party.students.filter((name): name is string => typeof name === "string") }]
        : [],
    );
    result.set(input.youtubeId, item.has_parties ? resolveDescriptionParties(parties, uidByJaName) : null);
  }
  for (const input of inputs) {
    if (!result.has(input.youtubeId)) {
      throw new RaidVideoAnthropicError(`Anthropic description parties is missing ${input.youtubeId}`);
    }
  }
  return result;
}

export function buildUidByJaName(students: RaidVideoStudentName[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const student of students) {
    if (student.uid && student.nameJa) map.set(student.nameJa, student.uid);
  }
  return map;
}

export async function extractDescriptionParties(
  env: Pick<Env, "ANTHROPIC_API_KEY">,
  students: RaidVideoStudentName[],
  inputs: DescriptionPartiesInput[],
): Promise<Map<string, RaidVideoPartyStudentUids | null>> {
  if (inputs.length === 0) return new Map();
  if (inputs.length > DESCRIPTION_PARTIES_BATCH_SIZE) {
    throw new Error(`extractDescriptionParties takes at most ${DESCRIPTION_PARTIES_BATCH_SIZE} videos`);
  }
  const content = JSON.stringify(
    inputs.map((input, n) => ({
      n,
      id: input.youtubeId,
      title: input.title,
      description: input.description.slice(0, DESCRIPTION_MAX_CHARS),
    })),
  );
  const parsed = await requestStructuredOutput(env, {
    label: "description parties",
    system: buildDescriptionPartiesPrompt(students),
    content,
    schema: DESCRIPTION_PARTIES_SCHEMA,
    maxTokens: 8192,
    timeoutMs: 25_000,
  });
  return parseDescriptionParties(parsed, inputs, buildUidByJaName(students));
}
