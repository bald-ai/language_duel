import type { RegisteredAction, RegisteredMutation, RegisteredQuery } from "convex/server";

type TestRow = {
  _id: string;
  _creationTime?: number;
};

type IndexFilters = Record<string, unknown>;

type EqBuilder = {
  eq: (field: string, value: unknown) => EqBuilder;
  gte: (field: string, value: unknown) => EqBuilder;
  lt: (field: string, value: unknown) => EqBuilder;
};

type IndexFilter = {
  op: "eq" | "gte" | "lt";
  field: string;
  value: unknown;
};

type FilterPredicate<T> = (row: T) => boolean;

type FilterBuilder = {
  field: (name: string) => { __field: string };
  eq: (left: unknown, right: unknown) => FilterPredicate<Record<string, unknown>>;
  and: (...predicates: FilterPredicate<Record<string, unknown>>[]) => FilterPredicate<Record<string, unknown>>;
  or: (...predicates: FilterPredicate<Record<string, unknown>>[]) => FilterPredicate<Record<string, unknown>>;
};

function isFieldRef(value: unknown): value is { __field: string } {
  return typeof value === "object" && value !== null && "__field" in (value as object);
}

function buildFilterPredicate<T extends Record<string, unknown>>(
  builder: (q: FilterBuilder) => FilterPredicate<T>
): FilterPredicate<T> {
  const q: FilterBuilder = {
    and: (...predicates) => row => predicates.every(predicate => predicate(row)),
    or: (...predicates) => row => predicates.some(predicate => predicate(row)),
    field: (name: string) => ({ __field: name }),
    eq: (left: unknown, right: unknown) => (row: Record<string, unknown>) => {
      const leftValue = isFieldRef(left) ? row[left.__field] : left;
      const rightValue = isFieldRef(right) ? row[right.__field] : right;
      return leftValue === rightValue;
    },
  };
  return builder(q);
}

export function createIndexedQuery<T extends TestRow>(rows: T[]) {
  const createResult = (resultRows: T[]) => ({
    take: async (count: number) => resultRows.slice(0, count),
    collect: async () => resultRows,
    first: async () => resultRows[0] ?? null,
    unique: async () => {
      if (resultRows.length > 1) {
        throw new Error("unique() query returned more than one result");
      }
      return resultRows[0] ?? null;
    },
    filter: (builder: (q: FilterBuilder) => FilterPredicate<T>) => {
      const predicate = buildFilterPredicate<T & Record<string, unknown>>(
        builder as (q: FilterBuilder) => FilterPredicate<T & Record<string, unknown>>
      );
      const filtered = resultRows.filter((row) => predicate(row as T & Record<string, unknown>));
      return createResult(filtered);
    },
  });

  return {
    ...createResult([...rows]),
    withIndex: (_indexName: string, builder: (q: EqBuilder) => unknown) => {
      const filters: IndexFilters = {};
      const rangeFilters: IndexFilter[] = [];
      const q: EqBuilder = {
        eq: (field: string, value: unknown) => {
          filters[field] = value;
          return q;
        },
        gte: (field: string, value: unknown) => {
          rangeFilters.push({ op: "gte", field, value });
          return q;
        },
        lt: (field: string, value: unknown) => {
          rangeFilters.push({ op: "lt", field, value });
          return q;
        },
      };

      builder(q);

      const filtered = rows.filter((row) => {
        const rowRecord = row as Record<string, unknown>;
        const matchesEqualities = Object.entries(filters).every(
          ([field, value]) => (row as Record<string, unknown>)[field] === value
        );
        const matchesRanges = rangeFilters.every(({ op, field, value }) => {
          const rowValue = rowRecord[field];
          // Convex orders a missing value before every number.
          if (rowValue === undefined) return op === "lt";
          if (typeof rowValue !== "number" || typeof value !== "number") return false;
          return op === "gte" ? rowValue >= value : rowValue < value;
        });
        return matchesEqualities && matchesRanges;
      });

      return createResult(filtered);
    },
  };
}

/** Ids of inserted rows look like the ones the tests seed by hand. */
const INSERTED_ID_PREFIXES: Record<string, string> = {
  challenges: "challenge",
  creditTransactions: "creditTransaction",
  duels: "duel",
  emailNotificationLog: "email_log",
  friends: "friendship",
  notifications: "notification",
  soloPracticeSessions: "solo_practice",
  themes: "theme",
  users: "user",
  weeklyGoalThemeSnapshots: "snapshot",
};

const FIRST_INSERTED_ID = 10;

/**
 * Minimal stand-in for the Convex database. A test extends it and declares one
 * public array per table; tables it does not declare are simply empty.
 */
export class InMemoryDb {
  private insertedCount = 0;

  private allTables(): TestRow[][] {
    return Object.values(this).filter((value): value is TestRow[] => Array.isArray(value));
  }

  private rows(table: string): TestRow[] {
    const tables = this as unknown as Record<string, TestRow[] | undefined>;
    return (tables[table] ??= []);
  }

  query(table: string) {
    return createIndexedQuery(this.rows(table));
  }

  async get(id: string): Promise<TestRow | null> {
    return this.allTables().flat().find((row) => row._id === id) ?? null;
  }

  async patch(id: string, value: Record<string, unknown>): Promise<void> {
    for (const rows of this.allTables()) {
      const index = rows.findIndex((row) => row._id === id);
      if (index < 0) continue;
      rows[index] = { ...rows[index], ...value };
      return;
    }
    throw new Error(`Row not found: ${id}`);
  }

  async insert(table: string, value: Record<string, unknown>): Promise<string> {
    const id = `${INSERTED_ID_PREFIXES[table] ?? table}_${FIRST_INSERTED_ID + this.insertedCount}`;
    this.insertedCount += 1;
    this.rows(table).push({ _id: id, _creationTime: Date.now(), ...value });
    return id;
  }

  async delete(id: string): Promise<void> {
    for (const rows of this.allTables()) {
      const index = rows.findIndex((row) => row._id === id);
      if (index >= 0) rows.splice(index, 1);
    }
  }
}

type HandlerOf<Registered> = Registered extends
  | RegisteredQuery<infer _Visibility, infer Args, infer Result>
  | RegisteredMutation<infer _Visibility, infer Args, infer Result>
  | RegisteredAction<infer _Visibility, infer Args, infer Result>
  ? (ctx: unknown, args: Args) => Promise<Awaited<Result>>
  : never;

/** The plain function behind a registered Convex function, to call it with a test context. */
export function handlerOf<Registered>(registered: Registered): HandlerOf<Registered> {
  return (registered as { _handler: HandlerOf<Registered> })._handler;
}

export function createAuthCtx<TDb, TExtras extends object = Record<string, never>>(
  db: TDb,
  identitySubject: string | null,
  extras?: TExtras
) {
  return {
    db,
    auth: {
      getUserIdentity: async () =>
        identitySubject ? { subject: identitySubject } : null,
    },
    ...(extras ?? ({} as TExtras)),
  };
}

export function createIdentityCtx<TDb, TExtras extends object = Record<string, never>>(
  db: TDb,
  identity: { subject: string } | null,
  extras?: TExtras
) {
  return {
    db,
    auth: {
      getUserIdentity: async () => identity,
    },
    ...(extras ?? ({} as TExtras)),
  };
}
