import { type Difficulty, isPossibleRaidClearScore } from "~/domain/raid-score";
import {
  RAID_VIDEO_CLASSIFIED_RAID_TYPES,
  RAID_VIDEO_DEFENSE_TYPES,
  RAID_VIDEO_KINDS,
  type RaidVideoArmor,
  type RaidVideoClassification,
} from "~/domain/raid-video";
import { RAID_VIDEO_MODEL, RaidVideoAnthropicError, structuredOutputParams } from "./anthropic.server";

// The 2026-12 PoC prompt (decisions/mollulog-video-pipeline.md, "title-poc-2026-12-v1") with each video's description
// and the auto field added (v2); v3 narrows auto to a clear played wholly on auto or wholly by hand. A stored
// classification of another version is classified again, except as CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO says.
export const CLASSIFICATION_PROMPT_VERSION = "title-description-2026-12-v3";

/**
 * Earlier prompt versions whose stored classification stays current while its auto is null: v3 changed only when auto
 * is true or false, and its stricter rule cannot turn a null into either.
 */
export const CLASSIFICATION_VERSIONS_CURRENT_WITHOUT_AUTO: readonly string[] = ["title-description-2026-12-v2"];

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
- auto: whether the whole clear is played on auto. true only when the title or description labels the video an auto clear as a whole: "フルオート", "【オート】", "(オート)", "풀오토", "오토 클리어", "Full Auto", "AUTO clear". false only when it says the whole clear is played by hand: "手動クリア", "全手動", "수동 클리어", "manual clear". Else null. A TL or note about one student or one skill is not about the whole clear, so these are null: one student or skill on auto ("AUTO カヨコ", "オート(スズミ チヒロ)", "2ココロ→ミカ(オート)", "아루 오토 택틱"), finishing on auto ("AUTO〆", "オート〆"), auto-firing ("オート撃ち", "キサキ2射オート"), auto mashing ("Auto連打"), "セミオート", "ほぼオート", one skill used by hand ("ミカ手動", "EX 수동").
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

const STATED_DIFFICULTIES: Array<[RegExp, Difficulty]> = [
  [/^(lunatic|luna|lun)$/, "lunatic"],
  [/^(torment|tor|tmt)$/, "torment"],
  [/^(insane|ins)$/, "insane"],
  [/^(extreme|ex)$/, "extreme"],
  [/^(hardcore|hcta|hc)$/, "hardcore"],
  [/^(veryhard|vh)$/, "very_hard"],
  [/^hard$/, "hard"],
  [/^normal$/, "normal"],
];

/**
 * The one difficulty the classifier's difficulty text names ("Torment", "TMT", "ins"), or null when it names none or
 * more than one ("Torment/Insane", "HARD～EXTREME").
 */
export function statedDifficulty(text: string | null): Difficulty | null {
  const words =
    (text ?? "")
      .toLowerCase()
      .replace(/very\s+hard/g, "veryhard")
      .match(/[a-z]+/g) ?? [];
  const named = new Set(
    words.flatMap((word) => STATED_DIFFICULTIES.find(([pattern]) => pattern.test(word))?.[1] ?? []),
  );
  return named.size === 1 ? [...named][0]! : null;
}

// A number written out: digit groups of three after commas ("39,852,080", "25, 944, 321") or after two or more dots
// ("52.449.480"), or a plain digit run. A number continuing another ("8482" of "53,707,8482") or a decimal's part
// ("2610" of "2610.1") is not one.
const WRITTEN_NUMBER = /(?<!\d)(?<!\d[.,])(\d{1,3}(?:,\s?\d{3})+|\d{1,3}(?:\.\d{3}){2,}|\d+)(?![.,]?\d)/g;
// An eight-digit date written without separators, such as 20261025 in "20261025 그레고리오 토먼트".
const UNSEPARATED_DATE = /^20\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/;

/** The numbers written out in `text`, full-width digits and commas read as ASCII, dates left out. */
export function writtenNumbers(text: string): Set<number> {
  const ascii = text
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/，/g, ",");
  const numbers = new Set<number>();
  for (const [, written] of ascii.matchAll(WRITTEN_NUMBER)) {
    if (UNSEPARATED_DATE.test(written!)) continue;
    numbers.add(Number(written!.replace(/[,.\s]/g, "")));
  }
  return numbers;
}

/**
 * The classifier's score when it can be the video's score, else null. The score must be written out in full in the
 * title or in the description the classifier read: an abbreviated score ("3985万", "4001"), a broken digit grouping
 * ("53,707,8482") or a date is not taken. It must also be one clear's score of the boss at the one difficulty the
 * classifier read (see isPossibleRaidClearScore), which leaves out damage dealt (削り), season totals and an elimination
 * video's three-armor total.
 */
export function acceptedClassificationScore(
  classification: RaidVideoClassification,
  input: ClassificationInput | null,
): number | null {
  const { score, raidType } = classification;
  if (score === null || !input || (raidType !== "total_assault" && raidType !== "elimination")) return null;
  const written = writtenNumbers(`${input.title}\n${classificationDescriptionInput(input.description)}`);
  if (!written.has(score)) return null;
  return isPossibleRaidClearScore(classification.boss, statedDifficulty(classification.difficulty), score)
    ? score
    : null;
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
