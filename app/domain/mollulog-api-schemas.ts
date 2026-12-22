import { API_GAME_VALUE_DOCS, API_GAME_VALUES, type ApiGameValueKind } from "~/domain/mollulog-api-game-values";
import {
  API_PUBLIC_ERROR_CODES,
  API_STUDENT_STATE_FIELD_SPECS,
  type ApiStudentStateField,
} from "~/domain/mollulog-api-spec";

/**
 * The request and response bodies of the API, as JSON Schema. The OpenAPI document publishes them as
 * `components.schemas`, and the developer docs page reads the same definitions for its field tables.
 */
export type ApiJsonSchema = {
  type?: string | readonly string[];
  $ref?: string;
  oneOf?: readonly ApiJsonSchema[];
  properties?: Readonly<Record<string, ApiJsonSchema>>;
  items?: ApiJsonSchema;
  required?: readonly string[];
  enum?: readonly string[];
  "x-enum-descriptions"?: readonly string[];
  description?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  minItems?: number;
  minProperties?: number;
  additionalProperties?: boolean;
  const?: unknown;
  format?: string;
};

/** The student state fields a goal has; equipment levels and bond experience are not kept. */
export const API_GOAL_STATE_FIELDS = [
  "tier",
  "weaponTier",
  "level",
  "skillEx",
  "skillNormal",
  "skillEnhanced",
  "skillSub",
  "equip1",
  "equip2",
  "equip3",
  "equipSpecial",
  "weaponLevel",
  "abilityHp",
  "abilityAtk",
  "abilityHeal",
] as const satisfies readonly ApiStudentStateField[];

const INT32_MAX = 2147483647;
const STUDENT_UID_DESCRIPTION = "대표 학생 UID";
const NEXT_CURSOR = {
  type: ["string", "null"],
  description: "다음 페이지 조회에 쓰는 cursor 값 · 마지막 페이지이면 null",
} as const satisfies ApiJsonSchema;

function gameValueLabel(kind: ApiGameValueKind): string {
  const doc = API_GAME_VALUE_DOCS.find((candidate) => candidate.kind === kind);
  if (!doc) throw new Error(`The game value kind ${kind} has no label.`);
  return doc.label;
}

function gameValueSchema(kind: ApiGameValueKind, description = gameValueLabel(kind)): ApiJsonSchema {
  const values = API_GAME_VALUES[kind];
  return {
    type: "string",
    enum: Object.keys(values),
    description,
    "x-enum-descriptions": Object.values(values),
  };
}

/** A 보유 재화 row of `/me/items` or `/me/equipment`. */
function ownedSchema(uidDescription: string): ApiJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      uid: { type: "string", description: uidDescription },
      quantity: { type: "integer", minimum: 0, description: "보유 수량" },
    },
    required: ["uid", "quantity"],
  };
}

/** The body of `PATCH /me/items` or `PATCH /me/equipment`. */
function ownedUpdateSchema(listName: "items" | "equipment", uidDescription: string): ApiJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      [listName]: {
        type: "array",
        minItems: 1,
        description: "전체 반영 또는 전체 미반영",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            uid: { type: "string", description: uidDescription },
            quantity: { type: "integer", minimum: 0, maximum: INT32_MAX, description: "0이면 삭제" },
          },
          required: ["uid", "quantity"],
        },
      },
    },
    required: [listName],
  };
}

function listSchema(listName: string, listDescription: string, itemSchema: string, paged: boolean): ApiJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      [listName]: {
        type: "array",
        items: { $ref: `#/components/schemas/${itemSchema}` },
        description: listDescription,
      },
      ...(paged ? { nextCursor: NEXT_CURSOR } : {}),
    },
    required: paged ? [listName, "nextCursor"] : [listName],
  };
}

function gameDataListSchema(listName: string, listDescription: string, itemSchema: string): ApiJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      [listName]: {
        type: "array",
        items: { $ref: `#/components/schemas/${itemSchema}` },
        description: listDescription,
      },
      unknownUids: { type: "array", items: { type: "string" }, description: "uids로 조회했지만 찾지 못한 UID" },
      nextCursor: NEXT_CURSOR,
    },
    required: [listName, "unknownUids", "nextCursor"],
  };
}

const stateProperties: Record<string, ApiJsonSchema> = Object.fromEntries(
  Object.entries(API_STUDENT_STATE_FIELD_SPECS).map(([name, field]) => [
    name,
    {
      type: field.nullable ? ["integer", "null"] : "integer",
      minimum: field.min,
      maximum: field.max,
      description: field.meaning,
    },
  ]),
);
const stateRequired = Object.entries(API_STUDENT_STATE_FIELD_SPECS)
  .filter(([, field]) => !field.nullable)
  .map(([name]) => name);
const goalStateProperties: Record<string, ApiJsonSchema> = Object.fromEntries(
  API_GOAL_STATE_FIELDS.map((name) => {
    const field = API_STUDENT_STATE_FIELD_SPECS[name];
    return [name, { type: ["integer", "null"], minimum: field.min, maximum: field.max, description: field.meaning }];
  }),
);
const goalBond = {
  type: ["integer", "null"],
  minimum: API_STUDENT_STATE_FIELD_SPECS.bond.min,
  maximum: API_STUDENT_STATE_FIELD_SPECS.bond.max,
  description: "목표 인연 랭크",
} as const satisfies ApiJsonSchema;

export const API_SCHEMAS = {
  StudentRegistration: {
    type: "object",
    additionalProperties: false,
    properties: {
      studentUid: { type: "string", minLength: 1, description: "학생 찾기로 조회한 학생 UID" },
      ...stateProperties,
    },
    required: [
      "studentUid",
      ...Object.entries(API_STUDENT_STATE_FIELD_SPECS)
        .filter(([, field]) => field.requiredForRegistration)
        .map(([name]) => name),
    ],
  },
  StudentPatch: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    properties: stateProperties,
  },
  Student: {
    type: "object",
    additionalProperties: false,
    properties: {
      studentUid: { type: "string", description: STUDENT_UID_DESCRIPTION },
      name: { type: "string", description: "학생 이름" },
      released: { type: "boolean", description: "한국 서버 출시 여부" },
      school: gameValueSchema("school"),
      clubName: { type: ["string", "null"], description: "동아리 이름 · 동아리가 없으면 null" },
      initialTier: { type: "integer", minimum: 1, maximum: 3, description: "초기 성급" },
      attackType: gameValueSchema("attackType"),
      defenseType: gameValueSchema("defenseType"),
      role: gameValueSchema("role"),
      position: gameValueSchema("position"),
      tacticRole: gameValueSchema("tacticRole"),
      weaponType: gameValueSchema("weaponType"),
      terrain: {
        type: "object",
        additionalProperties: false,
        description: "지형 적성",
        properties: {
          urban: gameValueSchema("terrainRank", "시가지"),
          outdoor: gameValueSchema("terrainRank", "야외"),
          indoor: gameValueSchema("terrainRank", "실내"),
        },
        required: ["urban", "outdoor", "indoor"],
      },
      equipmentSlots: { type: "array", items: gameValueSchema("equipmentSlot"), description: "장비 1·2·3 슬롯" },
      hasGear: { type: "boolean", description: "애용품 유무" },
    },
    required: [
      "studentUid",
      "name",
      "released",
      "school",
      "clubName",
      "initialTier",
      "attackType",
      "defenseType",
      "role",
      "position",
      "tacticRole",
      "weaponType",
      "terrain",
      "equipmentSlots",
      "hasGear",
    ],
  },
  StudentListResponse: {
    type: "object",
    additionalProperties: false,
    properties: {
      students: { type: "array", items: { $ref: "#/components/schemas/Student" }, description: "학생 목록" },
      nextCursor: NEXT_CURSOR,
    },
    required: ["students", "nextCursor"],
  },
  Item: {
    type: "object",
    additionalProperties: false,
    properties: {
      uid: { type: "string", description: "몰루로그가 발급한 아이템 UID" },
      name: { type: "string", description: "아이템 이름" },
      rarity: gameValueSchema("rarity"),
      category: gameValueSchema("itemCategory"),
    },
    required: ["uid", "name", "rarity", "category"],
  },
  ItemListResponse: gameDataListSchema("items", "아이템 목록", "Item"),
  Equipment: {
    type: "object",
    additionalProperties: false,
    properties: {
      uid: { type: "string", description: "몰루로그가 발급한 장비 UID" },
      name: { type: "string", description: "장비 이름" },
      rarity: gameValueSchema("rarity"),
      category: gameValueSchema("equipmentCategory"),
    },
    required: ["uid", "name", "rarity", "category"],
  },
  EquipmentListResponse: gameDataListSchema("equipment", "장비 목록", "Equipment"),
  Furniture: {
    type: "object",
    additionalProperties: false,
    properties: {
      uid: { type: "string", description: "몰루로그가 발급한 가구 UID" },
      name: { type: "string", description: "가구 이름" },
      rarity: gameValueSchema("rarity"),
      category: gameValueSchema("furnitureCategory"),
      subCategory: gameValueSchema("furnitureSubCategory"),
      themeName: { type: ["string", "null"], description: "테마 이름 · 테마가 없으면 null" },
      interactionStudentUids: {
        type: "array",
        items: { type: "string" },
        description: "이 가구와 상호작용하는 학생 UID",
      },
    },
    required: ["uid", "name", "rarity", "category", "subCategory", "themeName", "interactionStudentUids"],
  },
  FurnitureListResponse: gameDataListSchema("furniture", "가구 목록", "Furniture"),
  MeResponse: {
    type: "object",
    additionalProperties: false,
    properties: {
      userId: {
        type: "string",
        description: "API 키에서는 계정별로, OAuth에서는 애플리케이션 연결별로 부여되는 사용자 ID",
      },
      username: { type: "string", description: "닉네임" },
      profileStudent: {
        description: "프로필 학생 · 설정하지 않았으면 null",
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            properties: {
              studentUid: { type: "string", description: STUDENT_UID_DESCRIPTION },
              name: { type: "string", description: "학생 이름" },
            },
            required: ["studentUid", "name"],
          },
          { type: "null" },
        ],
      },
    },
    required: ["userId", "username", "profileStudent"],
  },
  RecruitedStudentState: {
    type: "object",
    additionalProperties: false,
    properties: { studentUid: { type: "string", description: STUDENT_UID_DESCRIPTION }, ...stateProperties },
    required: ["studentUid", ...stateRequired],
  },
  RecruitedStudentListResponse: listSchema("students", "모집 학생 목록", "RecruitedStudentState", true),
  RecruitedStudentResponse: { $ref: "#/components/schemas/RecruitedStudentState" },
  StudentDeleteResponse: {
    type: "object",
    additionalProperties: false,
    properties: {
      studentUid: { type: "string", description: STUDENT_UID_DESCRIPTION },
      deleted: { type: "boolean", const: true, description: "삭제 완료 · 항상 true" },
    },
    required: ["studentUid", "deleted"],
  },
  StudentGoal: {
    type: "object",
    additionalProperties: false,
    description: "입력하지 않은 목표는 null",
    properties: {
      studentUid: { type: "string", description: "학생 UID" },
      ...goalStateProperties,
      bond: goalBond,
    },
    required: ["studentUid", ...Object.keys(goalStateProperties), "bond"],
  },
  StudentGoalListResponse: listSchema("goals", "학생 육성 목표 목록", "StudentGoal", true),
  GiftPlan: {
    type: "object",
    additionalProperties: false,
    properties: {
      studentUid: { type: "string", description: "학생 UID" },
      itemUid: { type: "string", description: "/items의 선물 아이템 UID" },
      quantity: { type: "integer", minimum: 1, description: "선물 수량" },
    },
    required: ["studentUid", "itemUid", "quantity"],
  },
  GiftPlanListResponse: listSchema("gifts", "선물 계획 목록", "GiftPlan", true),
  OwnedItemUpdate: ownedUpdateSchema("items", "/items의 UID"),
  OwnedEquipmentUpdate: ownedUpdateSchema("equipment", "/equipment의 UID"),
  OwnedFurnitureUpdate: {
    type: "object",
    additionalProperties: false,
    properties: {
      furniture: {
        type: "array",
        minItems: 1,
        description: "전체 반영 또는 전체 미반영",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            uid: { type: "string", description: "/furniture의 UID" },
            quantity: { type: "integer", minimum: 0, maximum: INT32_MAX, description: "보유 수량" },
          },
          required: ["uid", "quantity"],
        },
      },
    },
    required: ["furniture"],
  },
  StudentGoalPatch: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description: "보낸 필드만 변경 · null은 해당 목표 삭제 · tier와 weaponTier는 함께 전송",
    properties: { ...goalStateProperties, bond: goalBond },
  },
  GiftPlanReplacement: {
    type: "object",
    additionalProperties: false,
    properties: {
      gifts: {
        type: "array",
        description: "해당 학생의 선물 계획 전체 · 빈 배열이면 모두 삭제",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            itemUid: { type: "string", description: "/items의 선물 아이템 UID" },
            quantity: { type: "integer", minimum: 1, maximum: INT32_MAX, description: "선물 수량" },
          },
          required: ["itemUid", "quantity"],
        },
      },
    },
    required: ["gifts"],
  },
  StudentGiftPlanResponse: {
    type: "object",
    additionalProperties: false,
    properties: {
      studentUid: { type: "string", description: STUDENT_UID_DESCRIPTION },
      gifts: {
        type: "array",
        description: "해당 학생의 선물 계획 전체",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            itemUid: { type: "string", description: "/items의 선물 아이템 UID" },
            quantity: { type: "integer", minimum: 1, description: "선물 수량" },
          },
          required: ["itemUid", "quantity"],
        },
      },
    },
    required: ["studentUid", "gifts"],
  },
  OwnedItem: ownedSchema("/items의 UID · /items에 없으면 /items?uids= 조회 시 unknownUids에 포함"),
  OwnedItemListResponse: listSchema("items", "보유 아이템 목록", "OwnedItem", false),
  OwnedEquipment: ownedSchema("/equipment의 UID · /equipment에 없으면 /equipment?uids= 조회 시 unknownUids에 포함"),
  OwnedEquipmentListResponse: listSchema("equipment", "보유 장비 목록", "OwnedEquipment", false),
  OwnedFurniture: {
    type: "object",
    additionalProperties: false,
    properties: {
      uid: { type: "string", description: "/furniture의 UID" },
      quantity: { type: "integer", minimum: 0, description: "보유 수량" },
    },
    required: ["uid", "quantity"],
  },
  OwnedFurnitureListResponse: listSchema("furniture", "보유 가구 목록", "OwnedFurniture", false),
  ApiFieldError: {
    type: "object",
    additionalProperties: false,
    properties: { field: { type: "string" }, message: { type: "string" } },
    required: ["field", "message"],
  },
  ApiError: {
    type: "object",
    additionalProperties: false,
    properties: {
      code: { type: "string", enum: API_PUBLIC_ERROR_CODES },
      message: { type: "string" },
      fields: { type: "array", items: { $ref: "#/components/schemas/ApiFieldError" } },
      docs: { type: "string", format: "uri" },
    },
    required: ["code", "message", "docs"],
  },
  ApiErrorResponse: {
    type: "object",
    additionalProperties: false,
    properties: { error: { $ref: "#/components/schemas/ApiError" } },
    required: ["error"],
  },
} as const satisfies Record<string, ApiJsonSchema>;

export type ApiSchemaName = keyof typeof API_SCHEMAS;

/** One field of a request or response body, flattened for a field table. */
export type ApiSchemaField = {
  /** `students[].terrain.urban`: `[]` marks an array element. */
  path: string;
  /** The path of the object or array the field belongs to, or null at the top level. */
  parentPath: string | null;
  /** The field name without its parents. */
  name: string;
  /** `string`, `integer`, `boolean`, `object`, or `array<…>`. */
  type: string;
  nullable: boolean;
  required: boolean;
  description: string | null;
  values: readonly { value: string; meaning: string | null }[] | null;
  minimum: number | null;
  maximum: number | null;
};

/** A body whose schema has alternative shapes (`oneOf`) is listed once per shape. */
export type ApiSchemaFieldVariant = { fields: ApiSchemaField[] };

function resolveSchema(schema: ApiJsonSchema): ApiJsonSchema {
  if (!schema.$ref) return schema;
  const name = schema.$ref.replace("#/components/schemas/", "") as ApiSchemaName;
  const target: ApiJsonSchema | undefined = API_SCHEMAS[name];
  if (!target) throw new Error(`Unknown schema reference ${schema.$ref}.`);
  return resolveSchema(target);
}

function describeType(schemaIn: ApiJsonSchema): {
  type: string;
  nullable: boolean;
  objectSchema: ApiJsonSchema | null;
} {
  const schema = resolveSchema(schemaIn);
  if (schema.oneOf) {
    const nonNull = schema.oneOf.filter((option) => resolveSchema(option).type !== "null");
    const nullable = nonNull.length < schema.oneOf.length;
    if (nonNull.length === 1) {
      const inner = describeType(nonNull[0]);
      return { ...inner, nullable: nullable || inner.nullable };
    }
    return { type: "object", nullable, objectSchema: null };
  }
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const nullable = types.includes("null");
  const base = types.find((type) => type !== "null") ?? "object";
  if (base === "array") {
    const items = schema.items ? describeType(schema.items) : null;
    return { type: `array<${items?.type ?? "unknown"}>`, nullable, objectSchema: null };
  }
  return { type: base, nullable, objectSchema: base === "object" ? schema : null };
}

function fieldValues(schemaIn: ApiJsonSchema): ApiSchemaField["values"] {
  const schema = resolveSchema(schemaIn);
  const source = schema.enum ? schema : schema.items ? resolveSchema(schema.items) : null;
  if (!source?.enum) return null;
  const meanings = source["x-enum-descriptions"];
  return source.enum.map((value, index) => ({ value, meaning: meanings?.[index] ?? null }));
}

function collectFields(schemaIn: ApiJsonSchema, prefix: string, out: ApiSchemaField[]) {
  const schema = resolveSchema(schemaIn);
  const objectSchema = schema.oneOf
    ? resolveSchema(schema.oneOf.find((option) => resolveSchema(option).type !== "null") ?? {})
    : schema;
  const properties = objectSchema.properties ?? {};
  const required = new Set(objectSchema.required ?? []);
  for (const [name, propertyIn] of Object.entries(properties)) {
    const path = prefix ? `${prefix}.${name}` : name;
    const property = resolveSchema(propertyIn);
    const { type, nullable } = describeType(propertyIn);
    out.push({
      path,
      parentPath: prefix ? prefix.replace(/\[\]$/, "") : null,
      name,
      type,
      nullable,
      required: required.has(name),
      description: propertyIn.description ?? property.description ?? null,
      values: fieldValues(propertyIn),
      minimum: property.minimum ?? null,
      maximum: property.maximum ?? null,
    });
    const inner = property.oneOf
      ? resolveSchema(property.oneOf.find((option) => resolveSchema(option).type !== "null") ?? {})
      : property;
    if (inner.properties) collectFields(inner, path, out);
    if (inner.items) {
      const items = resolveSchema(inner.items);
      if (items.properties) collectFields(items, `${path}[]`, out);
    }
  }
}

/** The fields of a body, one list per alternative shape. */
export function getApiSchemaFieldVariants(name: ApiSchemaName): ApiSchemaFieldVariant[] {
  const schema = resolveSchema(API_SCHEMAS[name]);
  const variants =
    schema.oneOf && schema.oneOf.filter((option) => resolveSchema(option).type !== "null").length > 1
      ? schema.oneOf
      : [schema];
  return variants.map((variant) => {
    const fields: ApiSchemaField[] = [];
    collectFields(variant, "", fields);
    return { fields };
  });
}

/** The fields of a body that has one shape, as every documented request and response body has. */
export function getApiSchemaFields(name: ApiSchemaName): ApiSchemaField[] {
  const variants = getApiSchemaFieldVariants(name);
  if (variants.length !== 1) throw new Error(`The schema ${name} has ${variants.length} shapes; document one.`);
  return variants[0].fields;
}

/** The description of a body as a whole, such as how null is read in it. */
export function getApiSchemaDescription(name: ApiSchemaName): string | null {
  return resolveSchema(API_SCHEMAS[name]).description ?? null;
}
