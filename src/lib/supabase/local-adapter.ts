/**
 * Lightweight Supabase-compatible local test adapter.
 * Used ONLY when Supabase env vars are not yet connected, so the user can
 * test every form, lot link, chart, and export before connecting the live DB.
 * Once NEXT_PUBLIC_SUPABASE_URL & KEY are set, real Supabase PostgreSQL is used.
 */

type Row = Record<string, unknown>;

const STORAGE_PREFIX = "glister_test_db_v1_";

const DEFAULT_SETTINGS: Row = {
  id: 1,
  company_name: "GLISTER",
  product_names: ["Peanut Butter"],
  flavours: ["Classic Creamy", "Crunchy", "Unsweetened", "Chocolate"],
  jar_sizes: ["200g", "340g", "510g", "1kg"],
  rejection_reasons: [
    "Damaged Jar",
    "Cap Defect",
    "Wad Missing/Damaged",
    "Burnt/Over-roasted",
    "Underweight",
    "Overweight",
    "Sealing Failure",
    "Spillage",
    "Foreign Particle",
  ],
  updated_at: new Date().toISOString(),
};

function readTable(table: string): Row[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${table}`);
    if (!raw) {
      if (table === "app_settings") return [{ ...DEFAULT_SETTINGS }];
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return table === "app_settings" ? [{ ...DEFAULT_SETTINGS }] : [];
  }
}

function writeTable(table: string, rows: Row[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(`${STORAGE_PREFIX}${table}`, JSON.stringify(rows));
}

function genId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function attachRelations(table: string, rows: Row[], selectExpr: string): Row[] {
  if (!selectExpr) return rows;

  const wantsRM = selectExpr.includes("raw_material_lots");
  const wantsRoastBatches = selectExpr.includes("roasting_batches");
  const wantsButterBatches = selectExpr.includes("butter_batches");
  const wantsProdLot = selectExpr.includes("production_lots(");

  const rmRows = wantsRM ? readTable("raw_material_lots") : [];
  const roastBatchRows = wantsRoastBatches ? readTable("roasting_batches") : [];
  const butterBatchRows = wantsButterBatches ? readTable("butter_batches") : [];
  const prodLotRows = wantsProdLot ? readTable("production_lots") : [];

  return rows.map((row) => {
    const copy: Row = { ...row };
    if (table === "production_lots" && wantsRM) {
      copy.raw_material_lots = rmRows.filter((r) => r.production_lot_id === row.id);
    }
    if (table === "roasting_records" && wantsRoastBatches) {
      copy.roasting_batches = roastBatchRows.filter((b) => b.roasting_record_id === row.id);
    }
    if (table === "butter_records" && wantsButterBatches) {
      copy.butter_batches = butterBatchRows.filter((b) => b.butter_record_id === row.id);
    }
    if (wantsProdLot && row.production_lot_id) {
      const lot = prodLotRows.find((l) => l.id === row.production_lot_id);
      copy.production_lots = lot
        ? {
            id: lot.id,
            lot_number: lot.lot_number,
            product_name: lot.product_name,
            flavour: lot.flavour,
          }
        : null;
    }
    return copy;
  });
}

function cascadeDelete(table: string, deletedIds: string[]) {
  const idSet = new Set(deletedIds);
  if (table === "production_lots") {
    writeTable(
      "raw_material_lots",
      readTable("raw_material_lots").filter((r) => !idSet.has(String(r.production_lot_id)))
    );
    const roastToDelete = readTable("roasting_records")
      .filter((r) => idSet.has(String(r.production_lot_id)))
      .map((r) => String(r.id));
    if (roastToDelete.length) {
      writeTable(
        "roasting_records",
        readTable("roasting_records").filter((r) => !idSet.has(String(r.production_lot_id)))
      );
      cascadeDelete("roasting_records", roastToDelete);
    }
    const butterToDelete = readTable("butter_records")
      .filter((r) => idSet.has(String(r.production_lot_id)))
      .map((r) => String(r.id));
    if (butterToDelete.length) {
      writeTable(
        "butter_records",
        readTable("butter_records").filter((r) => !idSet.has(String(r.production_lot_id)))
      );
      cascadeDelete("butter_records", butterToDelete);
    }
    writeTable(
      "filling_records",
      readTable("filling_records").filter((r) => !idSet.has(String(r.production_lot_id)))
    );
    writeTable(
      "labeling_records",
      readTable("labeling_records").filter((r) => !idSet.has(String(r.production_lot_id)))
    );
    writeTable(
      "rejection_records",
      readTable("rejection_records").filter((r) => !idSet.has(String(r.production_lot_id)))
    );
  }
  if (table === "roasting_records") {
    writeTable(
      "roasting_batches",
      readTable("roasting_batches").filter((b) => !idSet.has(String(b.roasting_record_id)))
    );
  }
  if (table === "butter_records") {
    writeTable(
      "butter_batches",
      readTable("butter_batches").filter((b) => !idSet.has(String(b.butter_record_id)))
    );
  }
}

interface QueryResult<T = unknown> {
  data: T;
  error: { message: string; code?: string } | null;
}

class LocalQueryBuilder implements PromiseLike<QueryResult> {
  private table: string;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private selectExpr = "*";
  private filters: Array<{ col: string; val: unknown }> = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private payload: Row | Row[] | null = null;
  private expectSingle: "none" | "single" | "maybe" = "none";

  constructor(table: string) {
    this.table = table;
  }

  select(expr = "*") {
    if (this.op === "select") this.selectExpr = expr;
    return this;
  }

  insert(values: Row | Row[]) {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: Row) {
    this.op = "update";
    this.payload = values;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single() {
    this.expectSingle = "single";
    return this;
  }

  maybeSingle() {
    this.expectSingle = "maybe";
    return this;
  }

  private matchesFilters(row: Row): boolean {
    return this.filters.every((f) => row[f.col] === f.val);
  }

  private execute(): QueryResult {
    const now = new Date().toISOString();
    let rows = readTable(this.table);

    if (this.op === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const inserted: Row[] = [];
      for (const item of items) {
        if (this.table === "production_lots") {
          const exists = rows.some(
            (r) => String(r.lot_number).toUpperCase() === String(item.lot_number).toUpperCase()
          );
          if (exists) {
            return {
              data: null,
              error: {
                code: "23505",
                message: `Lot number "${String(item.lot_number)}" already exists.`,
              },
            };
          }
        }
        const record: Row = {
          id: item.id ?? genId(),
          created_at: now,
          updated_at: now,
          ...item,
        };
        rows.push(record);
        inserted.push(record);
      }
      writeTable(this.table, rows);
      if (this.expectSingle === "single" || this.expectSingle === "maybe") {
        return { data: inserted[0] ?? null, error: null };
      }
      return { data: inserted, error: null };
    }

    if (this.op === "update") {
      const patch = (this.payload as Row) ?? {};
      const updated: Row[] = [];
      rows = rows.map((row) => {
        if (!this.matchesFilters(row)) return row;
        const next = { ...row, ...patch, updated_at: now };
        updated.push(next);
        return next;
      });
      writeTable(this.table, rows);
      if (this.expectSingle === "single" || this.expectSingle === "maybe") {
        return { data: updated[0] ?? null, error: null };
      }
      return { data: updated, error: null };
    }

    if (this.op === "delete") {
      const deletedIds = rows.filter((r) => this.matchesFilters(r)).map((r) => String(r.id));
      const remaining = rows.filter((r) => !this.matchesFilters(r));
      writeTable(this.table, remaining);
      if (deletedIds.length > 0) cascadeDelete(this.table, deletedIds);
      return { data: null, error: null };
    }

    // SELECT
    let result = rows.filter((r) => this.matchesFilters(r));
    result = attachRelations(this.table, result, this.selectExpr);

    if (this.orders.length > 0) {
      result.sort((a, b) => {
        for (const o of this.orders) {
          const av = String(a[o.col] ?? "");
          const bv = String(b[o.col] ?? "");
          if (av < bv) return o.ascending ? -1 : 1;
          if (av > bv) return o.ascending ? 1 : -1;
        }
        return 0;
      });
    }

    if (this.limitCount !== null) {
      result = result.slice(0, this.limitCount);
    }

    if (this.expectSingle === "single") {
      if (result.length === 0) {
        return { data: null, error: { message: "Record not found" } };
      }
      return { data: result[0], error: null };
    }
    if (this.expectSingle === "maybe") {
      return { data: result[0] ?? null, error: null };
    }
    return { data: result, error: null };
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

export function createLocalTestClient() {
  return {
    from(table: string) {
      return new LocalQueryBuilder(table);
    },
    auth: {
      async getUser() {
        return {
          data: {
            user: {
              id: "local-test-user",
              email: "test-mode@glister.local",
            },
          },
          error: null,
        };
      },
      async signOut() {
        return { error: null };
      },
      async signInWithPassword() {
        return { data: null, error: { message: "Test mode is active — no login needed." } };
      },
      async signUp() {
        return { data: null, error: { message: "Test mode is active — no login needed." } };
      },
    },
  };
}
