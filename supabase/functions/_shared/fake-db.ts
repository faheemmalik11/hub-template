type Row = Record<string, unknown>;
type Failure = { message: string; code?: string } | undefined;

export interface FakeDbOptions {
  tables?: Record<string, Row[]>;
  rpc?: Record<string, (args: Record<string, unknown>) => unknown>;
  failOn?: (table: string, operation: string, payload: unknown) => Failure;
}

export interface FakeDb {
  from(table: string): FakeQuery;
  rpc(name: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: null }>;
  tables: Record<string, Row[]>;
  writes: { table: string; operation: string; payload: unknown }[];
}

type Filter = (row: Row) => boolean;

class FakeQuery implements PromiseLike<{ data: unknown; error: Failure | null }> {
  private filters: Filter[] = [];
  private operation: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: unknown;
  private mode: "none" | "maybe" | "one" = "none";
  private limitTo = Infinity;

  constructor(private db: FakeDb, private table: string, private failOn: FakeDbOptions["failOn"]) {}

  select(_columns?: string) {
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }
  is(column: string, value: unknown) {
    this.filters.push((row) => (row[column] ?? null) === value);
    return this;
  }
  not(column: string, _operator: string, value: unknown) {
    this.filters.push((row) => (row[column] ?? null) !== value);
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push((row) => String(row[column] ?? "") >= String(value));
    return this;
  }
  ilike(column: string, value: string) {
    this.filters.push((row) => String(row[column] ?? "").toLowerCase() === value.toLowerCase());
    return this;
  }
  or(_expression: string) {
    return this;
  }
  order(_column: string, _options?: unknown) {
    return this;
  }
  limit(count: number) {
    this.limitTo = count;
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }
  single() {
    this.mode = "one";
    return this;
  }
  insert(payload: unknown) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: unknown) {
    this.operation = "update";
    this.payload = payload;
    return this;
  }
  upsert(payload: unknown, _options?: unknown) {
    this.operation = "upsert";
    this.payload = payload;
    return this;
  }
  delete() {
    this.operation = "delete";
    return this;
  }

  // deno-lint-ignore no-explicit-any
  then<T1 = any, T2 = never>(
    onfulfilled?:
      | ((value: { data: unknown; error: Failure | null }) => T1 | PromiseLike<T1>)
      | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }

  private run(): { data: unknown; error: Failure | null } {
    const rows = this.db.tables[this.table] ?? (this.db.tables[this.table] = []);
    if (this.operation !== "select") {
      this.db.writes.push({ table: this.table, operation: this.operation, payload: this.payload });
      const failure = this.failOn?.(this.table, this.operation, this.payload);
      if (failure) return { data: null, error: failure };
    }
    const matching = () => rows.filter((row) => this.filters.every((filter) => filter(row)));
    let result: Row[];
    if (this.operation === "insert" || this.operation === "upsert") {
      const added = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((row) => ({
        id: crypto.randomUUID(),
        ...(row as Row),
      }));
      rows.push(...added);
      result = added;
    } else if (this.operation === "update") {
      result = matching();
      for (const row of result) Object.assign(row, this.payload as Row);
    } else if (this.operation === "delete") {
      result = matching();
      for (const row of result) rows.splice(rows.indexOf(row), 1);
    } else {
      result = matching().slice(0, this.limitTo);
    }
    if (this.mode === "none") return { data: result, error: null };
    return { data: result[0] ?? null, error: null };
  }
}

export function fakeDb(options: FakeDbOptions = {}): FakeDb {
  const db: FakeDb = {
    tables: options.tables ?? {},
    writes: [],
    from(table: string) {
      return new FakeQuery(db, table, options.failOn);
    },
    rpc(name, args = {}) {
      const handler = options.rpc?.[name];
      return Promise.resolve({ data: handler ? handler(args) : 0, error: null });
    },
  };
  return db;
}
