import {
  RAID_VIDEO_CLASSIFIED_RAID_TYPES,
  RAID_VIDEO_DEFENSE_TYPES,
  RAID_VIDEO_KINDS,
  type RaidVideoArmor,
  type RaidVideoClassification,
} from "~/domain/raid-video";
import { RAID_VIDEO_MODEL, RaidVideoAnthropicError, structuredOutputParams } from "./anthropic.server";

// The 2026-12 PoC prompt (decisions/mollulog-video-pipeline.md, "title-poc-2026-12-v1") with each video's description
// and the auto field added. A stored classification of any other version is classified again.
export const CLASSIFICATION_PROMPT_VERSION = "title-description-2026-12-v2";

export type RaidVideoBoss = { uid: string; name: string; nameJa: string };

const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };
const nullableInteger = { anyOf: [{ type: "integer" }, { type: "null" }] };

const CLASSIFICATION_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          i: { type: "integer" },
          kind: { type: "string", enum: [...RAID_VIDEO_KINDS] },
          raid_type: { type: "string", enum: [...RAID_VIDEO_CLASSIFIED_RAID_TYPES] },
          mock: { type: "boolean" },
          boss: { type: "string" },
          armors: { type: "array", items: { type: "string", enum: [...RAID_VIDEO_DEFENSE_TYPES] } },
          difficulty: nullableString,
          score: nullableInteger,
          terrain: nullableString,
          region: { type: "string" },
          auto: { anyOf: [{ type: "boolean" }, { type: "null" }] },
        },
        required: [
          "i",
          "kind",
          "raid_type",
          "mock",
          "boss",
          "armors",
          "difficulty",
          "score",
          "terrain",
          "region",
          "auto",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

export function buildClassificationPrompt(bosses: RaidVideoBoss[]): string {
  const bossList = [...bosses]
    .filter((boss) => !/_(854)$/.test(boss.uid))
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0))
    .map((boss) => `${boss.uid}: ${boss.name} / ${boss.nameJa}`)
    .join("\n");
  return `Classify YouTube videos about the game Blue Archive from each video's title and description. The title says what the video is; use the description for facts the title leaves out, and ignore channel boilerplate in it (links, hashtags, membership perks, lists of other videos). An empty description means only the title is known. For each item decide:
- kind: "run" (a raid clear/attempt video: footage of a battle, possibly with TL/explanation), "guide" (strategy explanation, recommended students, tier talk without a specific run), "stream" (live stream / 配信 / 작업방송), "non_battle" (news, prediction, result reaction, unrelated), "not_raid" (not about raids).
- raid_type: total_assault (総力戦/총력전), elimination (大決戦/대결전), unlimit (制約解除決戦/제약해제결전), joint_firing (合同火力演習), unknown.
- mock: true when it is a 模擬総力戦 / 模擬戦 / 모의전 / 모의총력전 practice battle, else false.
- boss: uid from the list below, or "unknown". Use aliases (カイテンジャー→kaiten, カニ→drumbarka, シロクロ→shirokuro, ナイトメアトレイン→nightmare_train).
- armors: list of armor types covered: light(軽装備/爆発/경장갑/폭발), heavy(重装甲/貫通/중장갑/관통), special(特殊装甲/神秘/특수장갑/신비), elastic(弾力装甲/振動/탄력장갑/진동). "3属性/全属性/3속성" with known boss armors → list them if you know; else empty.
- difficulty: Normal..Lunatic as written, or null. score: integer if written (e.g. 39,852,080 or 3985万 → 39850000), else null. terrain: outdoor(屋外/野外/야전), street(市街地/시가전), indoor(屋内/실내), or null. region: jp/gl/kr/unknown (日服/일섭/グロ版/글섭...).
- auto: true when the title or description states an auto clear (オート/AUTO/오토/フルオート), false when it explicitly states manual play (手動/수동/manual), else null.
Bosses:
${bossList}`;
}

/**
 * The description as the classifier reads it: whitespace runs folded to one space and cut to 1,500 characters. Raid
 * facts (raid type, boss, difficulty, score, auto) sit near the top of a description, and the cap keeps a request of
 * 25 videos near 19k input tokens; production descriptions averaged about 900 characters on 2026-12-10.
 */
export const CLASSIFICATION_DESCRIPTION_MAX_CHARS = 1500;

export function classificationDescriptionInput(description: string | null): string {
  const normalized = (description ?? "").replace(/\s+/g, " ").trim();
  const chars = Array.from(normalized);
  return chars.length > CLASSIFICATION_DESCRIPTION_MAX_CHARS
    ? chars.slice(0, CLASSIFICATION_DESCRIPTION_MAX_CHARS).join("")
    : normalized;
}

export type ClassificationInput = { title: string; description: string | null };

/** One JSON object per line, so a description's quotes, tabs or newlines never break the framing. */
export function buildClassificationItems(inputs: ClassificationInput[]): string {
  const lines = inputs.map((input, i) =>
    JSON.stringify({ i, title: input.title, description: classificationDescriptionInput(input.description) }),
  );
  return `Items (one JSON object per line: i, title, description):\n${lines.join("\n")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/** One classification per input, in input order; a missing or malformed item throws. */
export function parseClassifications(
  parsed: Record<string, unknown>,
  count: number,
  bossUids: Set<string>,
): RaidVideoClassification[] {
  if (!Array.isArray(parsed.items)) {
    throw new RaidVideoAnthropicError("Anthropic classification has no items");
  }
  const byIndex = new Map<number, RaidVideoClassification>();
  for (const item of parsed.items) {
    if (!isRecord(item) || typeof item.i !== "number" || !Number.isInteger(item.i)) {
      throw new RaidVideoAnthropicError("Anthropic returned a malformed classification item");
    }
    const kind = oneOf(item.kind, RAID_VIDEO_KINDS);
    const raidType = oneOf(item.raid_type, RAID_VIDEO_CLASSIFIED_RAID_TYPES);
    if (
      !kind ||
      !raidType ||
      typeof item.mock !== "boolean" ||
      typeof item.boss !== "string" ||
      !Array.isArray(item.armors)
    ) {
      throw new RaidVideoAnthropicError("Anthropic returned a malformed classification item");
    }
    const armors = [
      ...new Set(item.armors.flatMap((armor) => oneOf<RaidVideoArmor>(armor, RAID_VIDEO_DEFENSE_TYPES) ?? [])),
    ];
    const score =
      typeof item.score === "number" && Number.isSafeInteger(item.score) && item.score > 0 ? item.score : null;
    byIndex.set(item.i, {
      model: RAID_VIDEO_MODEL,
      promptVersion: CLASSIFICATION_PROMPT_VERSION,
      kind,
      raidType,
      mock: item.mock,
      boss: bossUids.has(item.boss) ? item.boss : "unknown",
      armors,
      difficulty: typeof item.difficulty === "string" && item.difficulty ? item.difficulty : null,
      score,
      terrain: oneOf(item.terrain, ["outdoor", "street", "indoor"] as const),
      region: typeof item.region === "string" && item.region ? item.region : null,
      auto: typeof item.auto === "boolean" ? item.auto : null,
    });
  }
  return Array.from({ length: count }, (_, index) => {
    const classification = byIndex.get(index);
    if (!classification) {
      throw new RaidVideoAnthropicError(`Anthropic classification is missing item ${index}`);
    }
    return classification;
  });
}

/** Videos per request: one message of a batch classifies this many. */
export const CLASSIFICATION_VIDEOS_PER_REQUEST = 25;

/** The batch request body that classifies `inputs` (at most {@link CLASSIFICATION_VIDEOS_PER_REQUEST}). */
export function classificationRequestParams(bosses: RaidVideoBoss[], inputs: ClassificationInput[]) {
  if (inputs.length === 0 || inputs.length > CLASSIFICATION_VIDEOS_PER_REQUEST) {
    throw new Error(`A classification request takes 1 to ${CLASSIFICATION_VIDEOS_PER_REQUEST} videos`);
  }
  return structuredOutputParams({
    system: buildClassificationPrompt(bosses),
    content: buildClassificationItems(inputs),
    schema: CLASSIFICATION_SCHEMA,
    maxTokens: 8192,
  });
}

/** Whether a classified video joins the collection: a total assault or elimination run or guide of a known boss. */
export function isCollectedClassification(classification: RaidVideoClassification): boolean {
  return (
    (classification.kind === "run" || classification.kind === "guide") &&
    (classification.raidType === "total_assault" || classification.raidType === "elimination") &&
    classification.boss !== "unknown"
  );
}

/**
 * The defense type ranks would store: total assault stays unknown, elimination takes the one armor the title names.
 * See ranks internal/video/collector.go enrichPendingClassification.
 */
export function defenseTypeFromClassification(classification: RaidVideoClassification): string {
  if (classification.raidType === "elimination" && classification.armors.length === 1) {
    return classification.armors[0]!;
  }
  return "unknown";
}
