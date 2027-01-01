import type protobuf from "protobufjs";

// protobufjs compiles a decoder per message type with `Function`, which the Workers runtime refuses while it handles a
// request. This walks the same parsed schema with the plain reader instead, so the server can decode what the browser
// decodes. The result equals `toObject` with the options `parseProtobufResponse` passes: 64-bit integers as strings,
// and defaults, empty lists, empty maps, and the chosen oneof member's name filled in.

type PlainMessage = Record<string, unknown>;

const WIRE_TYPE_LENGTH_DELIMITED = 2;

function readScalar(reader: protobuf.Reader, type: string): string | number | boolean {
  switch (type) {
    case "string":
      return reader.string();
    case "bool":
      return reader.bool();
    case "int32":
      return reader.int32();
    case "uint32":
      return reader.uint32();
    case "int64":
      return reader.int64().toString();
    case "uint64":
      return reader.uint64().toString();
    case "double":
      return reader.double();
    case "float":
      return reader.float();
    default:
      throw new Error(`Unsupported protobuf field type: ${type}`);
  }
}

function scalarDefault(type: string): string | number | boolean {
  if (type === "string") return "";
  if (type === "bool") return false;
  return type === "int64" || type === "uint64" ? "0" : 0;
}

function messageTypeOf(field: protobuf.FieldBase): protobuf.Type | null {
  const resolved = field.resolve().resolvedType;
  if (!resolved) return null;
  if (!("fieldsArray" in resolved)) {
    throw new Error(`Unsupported protobuf enum field: ${field.name}`);
  }
  return resolved;
}

function readValue(reader: protobuf.Reader, field: protobuf.FieldBase): unknown {
  const messageType = messageTypeOf(field);
  return messageType ? readMessage(reader, messageType, reader.uint32() + reader.pos) : readScalar(reader, field.type);
}

function readMapEntry(reader: protobuf.Reader, field: protobuf.MapField): [string, unknown] {
  const end = reader.uint32() + reader.pos;
  let key = String(scalarDefault(field.keyType));
  let value: unknown = messageTypeOf(field) ? null : scalarDefault(field.type);
  while (reader.pos < end) {
    const tag = reader.uint32();
    if (tag >>> 3 === 1) {
      key = String(readScalar(reader, field.keyType));
    } else if (tag >>> 3 === 2) {
      value = readValue(reader, field);
    } else {
      reader.skipType(tag & 7);
    }
  }
  return [key, value];
}

function emptyMessage(type: protobuf.Type): PlainMessage {
  const message: PlainMessage = {};
  for (const field of type.fieldsArray) {
    if (field.repeated) {
      message[field.name] = [];
    } else if (field.map) {
      message[field.name] = {};
    } else if (!field.partOf) {
      message[field.name] = messageTypeOf(field) ? null : scalarDefault(field.type);
    }
  }
  return message;
}

function readMessage(reader: protobuf.Reader, type: protobuf.Type, end: number): PlainMessage {
  const message = emptyMessage(type);
  while (reader.pos < end) {
    const tag = reader.uint32();
    const wireType = tag & 7;
    const field = type.fieldsById[tag >>> 3];
    if (!field) {
      reader.skipType(wireType);
    } else if (field.map) {
      const [key, value] = readMapEntry(reader, field as protobuf.FieldBase as protobuf.MapField);
      (message[field.name] as PlainMessage)[key] = value;
    } else if (field.repeated) {
      const values = message[field.name] as unknown[];
      if (wireType === WIRE_TYPE_LENGTH_DELIMITED && field.type !== "string" && !messageTypeOf(field)) {
        const packedEnd = reader.uint32() + reader.pos;
        while (reader.pos < packedEnd) values.push(readScalar(reader, field.type));
      } else {
        values.push(readValue(reader, field));
      }
    } else {
      message[field.name] = readValue(reader, field);
      // An `optional` field sits in a oneof of its own that protobufjs makes up, and `toObject` does not name that one.
      if (field.partOf && !field.options?.proto3_optional) message[field.partOf.name] = field.name;
    }
  }
  return message;
}

export function decodeByReflection(type: protobuf.Type, reader: protobuf.Reader): unknown {
  return readMessage(reader, type, reader.len);
}
