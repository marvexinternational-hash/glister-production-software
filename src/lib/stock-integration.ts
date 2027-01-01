/**
 * GLISTER Production ↔ Stock Management Integration Engine
 *
 * Connects to the existing live Stock Management Supabase database:
 * - public.items
 * - public.lots  (updates available_qty & consumed_qty)
 * - public.stock_outwards (inserts traceable outward records)
 *
 * STRICT RULES:
 * 1. NEVER deducts "Crunchy" from stock (per user requirement).
 * 2. Draft saves NEVER deduct stock — only submitted records do.
 * 3. Every deduction uses a deterministic outward_number so re-saving
 *    or editing a record NEVER double-deducts.
 * 4. While Stock Supabase env vars are not set, deductions are recorded
 *    safely in a local Test Log without touching live stock.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { round } from "@/lib/calculations";

export interface StockDeductionItem {
  key: string; // unique per field within a record (e.g. "peanut", "sugar", "jar")
  label: string; // human label shown in log
  categoryHint: string; // keyword to match items/lots in stock DB
  searchTerms: string[]; // terms matched against item_name / variant / color
  quantity: number;
  uom: "KG" | "PCS" | "BAG";
}

export interface StockSyncLogEntry {
  id: string;
  timestamp: string;
  section: "Roasting" | "Butter" | "Filling" | "Labeling";
  lotNumber: string;
  recordId: string;
  outwardNumber: string;
  itemLabel: string;
  quantity: number;
  uom: string;
  mode: "live" | "test_preview";
  status: "deducted" | "skipped_no_match" | "error";
  note: string;
}

const TEST_LOG_KEY = "glister_test_stock_deduction_log_v1";
const ENABLED_KEY = "glister_stock_sync_enabled_v1";

export function isStockSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_STOCK_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_STOCK_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  if (url.includes("your-stock-project")) return false;
  return url.startsWith("http://") || url.startsWith("https://");
}

export function isStockAutoSyncEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const val = window.localStorage.getItem(ENABLED_KEY);
  return val === null ? true : val === "true";
}

export function setStockAutoSyncEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ENABLED_KEY, String(enabled));
}

export function getStockSyncLog(): StockSyncLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEST_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendStockSyncLog(entries: StockSyncLogEntry[]) {
  if (typeof window === "undefined" || entries.length === 0) return;
  const current = getStockSyncLog();
  // Replace existing entries with same outwardNumber to stay clean on edits
  const newKeys = new Set(entries.map((e) => e.outwardNumber));
  const filtered = current.filter((c) => !newKeys.has(c.outwardNumber));
  window.localStorage.setItem(TEST_LOG_KEY, JSON.stringify([...entries, ...filtered].slice(0, 200)));
}

export function clearStockSyncLog() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TEST_LOG_KEY);
}

/**
 * Helper builders — explicitly EXCLUDES "Crunchy" in Butter!
 */
export function buildRoastingDeductions(rawBags?: number | null): StockDeductionItem[] {
  const qty = Number(rawBags || 0);
  if (qty <= 0) return [];
  return [
    {
      key: "raw_peanut_bags",
      label: "Raw Peanut (Bags)",
      categoryHint: "peanut",
      searchTerms: ["peanut", "raw peanut"],
      quantity: round(qty, 2),
      uom: "BAG",
    },
  ];
}

export function buildButterDeductions(params: {
  batches?: number | null;
  perBatchPeanut?: number | null;
  // NOTE: Crunchy is intentionally NOT included — never deducted from stock!
  perBatchSugar?: number | null;
  perBatchSalt?: number | null;
  perBatchDmg?: number | null;
  perBatchSoya?: number | null;
  perBatchPs?: number | null;
}): StockDeductionItem[] {
  const batches = Number(params.batches || 0);
  if (batches <= 0) return [];

  const list: StockDeductionItem[] = [];
  const pushIfPositive = (
    key: string,
    label: string,
    categoryHint: string,
    searchTerms: string[],
    perBatch?: number | null
  ) => {
    const qty = round(Number(perBatch || 0) * batches, 3);
    if (qty > 0) {
      list.push({ key, label, categoryHint, searchTerms, quantity: qty, uom: "KG" });
    }
  };

  pushIfPositive("peanut", "Peanut", "peanut", ["peanut"], params.perBatchPeanut);
  // Crunchy deliberately omitted per user instruction!
  pushIfPositive("sugar", "Sugar", "sugar", ["sugar"], params.perBatchSugar);
  pushIfPositive("salt", "Salt", "salt", ["salt"], params.perBatchSalt);
  pushIfPositive("dmg", "DMG", "dmg", ["dmg", "emulsifier"], params.perBatchDmg);
  pushIfPositive("soya", "Soya", "soya", ["soya", "soy", "lecithin"], params.perBatchSoya);
  pushIfPositive("ps", "PS", "ps", ["ps", "hydrogenated", "stabilizer", "palm"], params.perBatchPs);

  return list;
}

export function buildFillingDeductions(params: {
  jarQty?: number | null;
  jarType?: string;
  capQty?: number | null;
  capType?: string;
  color?: string;
  wadQty?: number | null;
}): StockDeductionItem[] {
  const list: StockDeductionItem[] = [];
  if (Number(params.jarQty || 0) > 0) {
    list.push({
      key: "jar",
      label: `Jar${params.jarType ? ` (${params.jarType})` : ""}`,
      categoryHint: "jar",
      searchTerms: ["jar", params.jarType ?? ""].filter(Boolean),
      quantity: round(Number(params.jarQty), 0),
      uom: "PCS",
    });
  }
  if (Number(params.capQty || 0) > 0) {
    list.push({
      key: "cap",
      label: `Cap${[params.capType, params.color].filter(Boolean).length ? ` (${[params.capType, params.color].filter(Boolean).join(" ")})` : ""}`,
      categoryHint: "cap",
      searchTerms: ["cap", params.capType ?? "", params.color ?? ""].filter(Boolean),
      quantity: round(Number(params.capQty), 0),
      uom: "PCS",
    });
  }
  if (Number(params.wadQty || 0) > 0) {
    list.push({
      key: "wad",
      label: "Wad",
      categoryHint: "wad",
      searchTerms: ["wad", "seal"],
      quantity: round(Number(params.wadQty), 0),
      uom: "PCS",
    });
  }
  return list;
}

export function buildLabelingDeductions(params: {
  totalLabeledJars?: number | null;
  itemName?: string;
  flavour?: string;
  jarSize?: string;
}): StockDeductionItem[] {
  const qty = Number(params.totalLabeledJars || 0);
  if (qty <= 0) return [];
  const desc = [params.itemName, params.flavour, params.jarSize].filter(Boolean).join(" ");
  return [
    {
      key: "label",
      label: `Label${desc ? ` (${desc})` : ""}`,
      categoryHint: "label",
      searchTerms: ["label", params.itemName ?? "", params.flavour ?? "", params.jarSize ?? ""].filter(
        Boolean
      ),
      quantity: round(qty, 0),
      uom: "PCS",
    },
  ];
}

/**
 * Main sync function. Safe & non-blocking:
 * - In Test Mode (no Stock Supabase env vars): records a preview entry in the local log.
 * - In Live Mode: checks if outward_number already exists, updates lots FIFO (available_qty -, consumed_qty +),
 *   and inserts a stock_outwards record in the live Stock Management Supabase DB.
 */
export async function syncStockDeductions(params: {
  section: "Roasting" | "Butter" | "Filling" | "Labeling";
  recordId: string;
  lotNumber: string;
  recordDate: string;
  items: StockDeductionItem[];
}): Promise<{ summary: string; count: number; mode: "live" | "test_preview" | "disabled" }> {
  if (!isStockAutoSyncEnabled() || params.items.length === 0) {
    return { summary: "", count: 0, mode: "disabled" };
  }

  const now = new Date().toISOString();
  const configured = isStockSupabaseConfigured();

  // Test preview mode (never modifies live stock!)
  if (!configured) {
    const entries: StockSyncLogEntry[] = params.items.map((item) => ({
      id: `${Date.now()}-${item.key}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      section: params.section,
      lotNumber: params.lotNumber,
      recordId: params.recordId,
      outwardNumber: `PROD-${params.section.toUpperCase()}-${params.recordId.slice(0, 8)}-${item.key.toUpperCase()}`,
      itemLabel: item.label,
      quantity: item.quantity,
      uom: item.uom,
      mode: "test_preview",
      status: "deducted",
      note: "Preview only — live Stock DB not connected yet.",
    }));
    appendStockSyncLog(entries);
    const shortList = params.items.map((i) => `${i.label}: -${i.quantity} ${i.uom}`).join(", ");
    return {
      summary: `Stock preview logged (${shortList})`,
      count: entries.length,
      mode: "test_preview",
    };
  }

  // Live Stock Management Supabase mode
  const stockClient = createSupabaseClient(
    process.env.NEXT_PUBLIC_STOCK_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_STOCK_SUPABASE_ANON_KEY!
  );

  const logs: StockSyncLogEntry[] = [];
  for (const item of params.items) {
    const outwardNumber = `PROD-${params.section.toUpperCase()}-${params.recordId.slice(0, 8)}-${item.key.toUpperCase()}`;
    try {
      // Idempotency check: skip if already deducted for this record+item
      const { data: existingOut } = await stockClient
        .from("stock_outwards")
        .select("id")
        .eq("outward_number", outwardNumber)
        .maybeSingle();

      if (existingOut) {
        logs.push({
          id: `${Date.now()}-${item.key}`,
          timestamp: now,
          section: params.section,
          lotNumber: params.lotNumber,
          recordId: params.recordId,
          outwardNumber,
          itemLabel: item.label,
          quantity: item.quantity,
          uom: item.uom,
          mode: "live",
          status: "deducted",
          note: "Already synced previously (no duplicate deduction).",
        });
        continue;
      }

      // Find FIFO active lot with available stock matching item name / category
      const { data: candidateLots, error: lotErr } = await stockClient
        .from("lots")
        .select("*")
        .gt("available_qty", 0)
        .order("receiving_date", { ascending: true });

      if (lotErr) throw lotErr;

      const matched = (candidateLots ?? []).find((l: Record<string, unknown>) => {
        const hay = `${String(l.item_name ?? "")} ${String(l.category_id ?? "")} ${String(l.item_sku ?? "")}`.toLowerCase();
        return item.searchTerms.every((t) => hay.includes(t.toLowerCase()));
      }) ??
        (candidateLots ?? []).find((l: Record<string, unknown>) => {
          const hay = `${String(l.item_name ?? "")} ${String(l.category_id ?? "")}`.toLowerCase();
          return hay.includes(item.categoryHint.toLowerCase());
        });

      if (!matched) {
        logs.push({
          id: `${Date.now()}-${item.key}`,
          timestamp: now,
          section: params.section,
          lotNumber: params.lotNumber,
          recordId: params.recordId,
          outwardNumber,
          itemLabel: item.label,
          quantity: item.quantity,
          uom: item.uom,
          mode: "live",
          status: "skipped_no_match",
          note: "No matching available lot found in Stock DB.",
        });
        continue;
      }

      const prevAvail = Number(matched.available_qty || 0);
      const prevConsumed = Number(matched.consumed_qty || 0);
      const deductQty = Math.min(prevAvail, item.quantity);

      const { error: updErr } = await stockClient
        .from("lots")
        .update({
          available_qty: round(prevAvail - deductQty, 3),
          consumed_qty: round(prevConsumed + deductQty, 3),
          updated_at: now,
        })
        .eq("id", matched.id);
      if (updErr) throw updErr;

      const { error: insErr } = await stockClient.from("stock_outwards").insert({
        outward_number: outwardNumber,
        lot_id: matched.id,
        internal_lot_no: matched.internal_lot_no,
        item_name: matched.item_name,
        item_sku: matched.item_sku,
        category_id: matched.category_id,
        quantity: deductQty,
        uom: matched.uom || item.uom,
        reason: `Production Use (${params.section})`,
        department: `${params.section} Section`,
        issued_by: "GLISTER Production System",
        remarks: `Auto-deducted from Lot ${params.lotNumber}`,
        outward_date: params.recordDate,
      });
      if (insErr) throw insErr;

      logs.push({
        id: `${Date.now()}-${item.key}`,
        timestamp: now,
        section: params.section,
        lotNumber: params.lotNumber,
        recordId: params.recordId,
        outwardNumber,
        itemLabel: String(matched.item_name),
        quantity: deductQty,
        uom: String(matched.uom || item.uom),
        mode: "live",
        status: "deducted",
        note: `Deducted from stock lot ${String(matched.internal_lot_no)}`,
      });
    } catch (err) {
      logs.push({
        id: `${Date.now()}-${item.key}`,
        timestamp: now,
        section: params.section,
        lotNumber: params.lotNumber,
        recordId: params.recordId,
        outwardNumber,
        itemLabel: item.label,
        quantity: item.quantity,
        uom: item.uom,
        mode: "live",
        status: "error",
        note: err instanceof Error ? err.message : "Sync failed",
      });
    }
  }

  appendStockSyncLog(logs);
  const deductedCount = logs.filter((l) => l.status === "deducted").length;
  return {
    summary: `Stock auto-deducted for ${deductedCount}/${params.items.length} item(s)`,
    count: deductedCount,
    mode: "live",
  };
}
