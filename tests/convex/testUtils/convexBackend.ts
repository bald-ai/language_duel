/**
 * An in-memory Convex backend for tests that play through several mutations.
 *
 * It runs the real handlers and checks what Convex itself would check:
 * arguments against the function's validators and every written document against
 * the schema. Scheduled functions are recorded; `runScheduled` runs one.
 */

import { convexToJson, jsonToConvex, type JSONValue, type Value } from "convex/values";
import { getFunctionName } from "convex/server";
import type { Doc, Id, TableNames } from "@/convex/_generated/dataModel";
import schema from "@/convex/schema";
import { createAuthCtx, createIndexedQuery } from "./inMemoryDb";

type StoredRow = { _id: string; _creationTime: number } & Record<string, unknown>;
type ValidatorJson = { type: string; value?: unknown; tableName?: string; keys?: unknown; values?: unknown };
type FieldJson = { fieldType: ValidatorJson; optional: boolean };

/** The insertable fields of a table; tests only fill in what the handlers read. */
export type TestDoc<TTable extends TableNames> = PartialFields<Doc<TTable>>;
type PartialFields<TDoc> = TDoc extends unknown ? Partial<Omit<TDoc, "_id" | "_creationTime">> : never;

const TABLE_VALIDATORS = Object.fromEntries(
  Object.entries(schema.tables).map(([name, table]) => [
    name,
    (table as unknown as { export: () => { documentType: ValidatorJson } }).export().documentType,
  ])
);

/** Why a value does not fit a validator, or null when it does. */
function findMismatch(value: unknown, validator: ValidatorJson, path: string): string | null {
  switch (validator.type) {
    case "any":
      return null;
    case "null":
      return value === null ? null : `${path} should be null`;
    case "literal":
      return value === validator.value ? null : `${path} should be ${JSON.stringify(validator.value)}`;
    case "id":
      return typeof value === "string" && value.startsWith(`${validator.tableName}_`)
        ? null
        : `${path} should be an id of ${validator.tableName}, got ${JSON.stringify(value)}`;
    case "array": {
      if (!Array.isArray(value)) return `${path} should be an array`;
      return firstMismatch(
        value.map((entry, index) =>
          findMismatch(entry, validator.value as ValidatorJson, `${path}[${index}]`)
        )
      );
    }
    case "union": {
      const mismatches = (validator.value as ValidatorJson[]).map((option) =>
        findMismatch(value, option, path)
      );
      return mismatches.includes(null) ? null : `${path}: ${mismatches.join(" | ")}`;
    }
    case "object":
      return findObjectMismatch(value, validator.value as Record<string, FieldJson>, path);
    case "record":
      if (typeof value !== "object" || value === null) return `${path} should be a record`;
      return firstMismatch(
        Object.entries(value).map(([key, entry]) =>
          findMismatch(entry, (validator.values as FieldJson).fieldType, `${path}.${key}`)
        )
      );
    default:
      return typeof value === validator.type ? null : `${path} should be a ${validator.type}`;
  }
}

function firstMismatch(mismatches: Array<string | null>): string | null {
  return mismatches.find((mismatch) => mismatch !== null) ?? null;
}

function findObjectMismatch(
  value: unknown,
  fields: Record<string, FieldJson>,
  path: string
): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return `${path} should be an object`;
  }
  const entries = value as Record<string, unknown>;
  const unknownField = Object.keys(entries).find((key) => !(key in fields));
  if (unknownField) return `${path} has the unknown field ${unknownField}`;
  return firstMismatch(
    Object.entries(fields).map(([key, { fieldType, optional }]) =>
      entries[key] === undefined
        ? optional
          ? null
          : `${path}.${key} is missing`
        : findMismatch(entries[key], fieldType, `${path}.${key}`)
    )
  );
}

/** What survives a trip through Convex: no undefined fields, no class instances. */
function roundTrip<TValue>(value: TValue): TValue {
  if (value === undefined) return value;
  return jsonToConvex(convexToJson(value as Value) as JSONValue) as TValue;
}

function dropUndefined(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}

type ConvexHandler<TArgs, TResult> = (ctx: unknown, args: TArgs) => Promise<TResult>;

export class ConvexBackend {
  private readonly tables = new Map<string, StoredRow[]>();
  private nextId = 1;
  readonly scheduled: Array<{ name: string; args: unknown }> = [];

  insert<TTable extends TableNames>(table: TTable, value: TestDoc<TTable>): Id<TTable> {
    const row = roundTrip(dropUndefined(value));
    this.assertFitsSchema(table, row);
    const id = `${table}_${this.nextId}`;
    this.rows(table).push({ _id: id, _creationTime: this.nextId, ...row });
    this.nextId += 1;
    return id as Id<TTable>;
  }

  /** Bring in stored documents as they are, like a Convex import does. */
  importRows(table: TableNames, rows: Record<string, unknown>[]): void {
    for (const row of rows) {
      const { _id, _creationTime, ...fields } = row as StoredRow;
      this.assertFitsSchema(table, fields);
      this.rows(table).push({ _id, _creationTime, ...fields });
    }
  }

  get<TTable extends TableNames>(id: Id<TTable>): Doc<TTable> {
    const row = this.find(id);
    if (!row) throw new Error(`No document ${id}`);
    return row as unknown as Doc<TTable>;
  }

  all<TTable extends TableNames>(table: TTable): Doc<TTable>[] {
    return this.rows(table) as unknown as Doc<TTable>[];
  }

  patch<TTable extends TableNames>(id: Id<TTable>, value: TestDoc<TTable>): void {
    const table = id.slice(0, id.lastIndexOf("_"));
    const index = this.rows(table).findIndex((row) => row._id === id);
    if (index === -1) throw new Error(`Cannot patch the missing document ${id}`);
    const { _id, _creationTime, ...fields } = this.rows(table)[index];
    const next = roundTrip(dropUndefined({ ...fields, ...value }));
    this.assertFitsSchema(table, next);
    this.rows(table)[index] = { _id, _creationTime, ...next };
  }

  /** Call a query or mutation as a signed-in user. */
  async run<TArgs extends object, TResult>(
    convexFunction: unknown,
    userId: Id<"users"> | null,
    args: TArgs
  ): Promise<TResult> {
    const { _handler, exportArgs } = convexFunction as {
      _handler: ConvexHandler<TArgs, TResult>;
      exportArgs: () => string;
    };
    const mismatch = findMismatch(
      dropUndefined(args as Record<string, unknown>),
      JSON.parse(exportArgs()) as ValidatorJson,
      "args"
    );
    if (mismatch) throw new Error(`ArgumentValidationError: ${mismatch}`);
    return roundTrip(await _handler(this.createCtx(userId), args));
  }

  /** Run what was scheduled under a name like "gameplay:finishDuel", once each. */
  async runScheduled(name: string, convexFunction: unknown): Promise<void> {
    const due = this.scheduled.filter((entry) => entry.name === name);
    if (due.length === 0) throw new Error(`Nothing scheduled as ${name}`);
    for (const entry of due) {
      this.scheduled.splice(this.scheduled.indexOf(entry), 1);
      await this.run(convexFunction, null, entry.args as object);
    }
  }

  private createCtx(userId: Id<"users"> | null) {
    const clerkId = userId === null ? null : this.get(userId).clerkId;
    const db = {
      get: async (id: string) => this.find(id),
      query: (table: string) => createIndexedQuery(this.rows(table)),
      insert: async (table: TableNames, value: Record<string, unknown>) =>
        this.insert(table, value as TestDoc<TableNames>),
      patch: async (id: Id<TableNames>, value: Record<string, unknown>) =>
        this.patch(id, value as TestDoc<TableNames>),
      delete: async (id: string) => {
        const rows = this.rows(id.slice(0, id.lastIndexOf("_")));
        rows.splice(rows.findIndex((row) => row._id === id), 1);
      },
    };
    const scheduler = {
      runAfter: async (_delay: number, reference: unknown, args: unknown) => {
        this.scheduled.push({
          name: getFunctionName(reference as Parameters<typeof getFunctionName>[0]),
          args,
        });
        return `_scheduled_functions_${this.scheduled.length}`;
      },
      cancel: async () => {},
    };
    const storage = { getUrl: async (id: string) => `https://storage.test/${id}`, delete: async () => {} };
    return createAuthCtx(db, clerkId, { scheduler, storage });
  }

  private rows(table: string): StoredRow[] {
    const rows = this.tables.get(table) ?? [];
    this.tables.set(table, rows);
    return rows;
  }

  private find(id: string): StoredRow | null {
    return this.rows(id.slice(0, id.lastIndexOf("_"))).find((row) => row._id === id) ?? null;
  }

  private assertFitsSchema(table: string, row: Record<string, unknown>): void {
    const mismatch = findMismatch(row, TABLE_VALIDATORS[table], table);
    if (mismatch) throw new Error(`Schema validation failed: ${mismatch}`);
  }
}
