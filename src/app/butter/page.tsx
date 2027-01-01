"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Edit3, Trash2, X, Search, Copy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import type { ProductionLot, ButterRecord } from "@/types/database";
import { formatNumber, nullableNumber, round } from "@/lib/calculations";
import { writeAuditLog } from "@/lib/audit";
import { buildButterDeductions, syncStockDeductions } from "@/lib/stock-integration";

interface ButterItemEntry {
  sortex_2_waste_kg: string;
  manual_sorting_belt_2_waste_kg: string;
  batches_butter_count: string;
  per_batch_peanut_kg: string;
  per_batch_crunchy_kg: string;
  per_batch_sugar_kg: string;
  per_batch_salt_kg: string;
  per_batch_dmg_kg: string;
  per_batch_soya_kg: string;
  per_batch_ps_kg: string;
  remarks: string;
}

function createEmptyEntry(): ButterItemEntry {
  return {
    sortex_2_waste_kg: "",
    manual_sorting_belt_2_waste_kg: "",
    batches_butter_count: "",
    per_batch_peanut_kg: "",
    per_batch_crunchy_kg: "",
    per_batch_sugar_kg: "",
    per_batch_salt_kg: "",
    per_batch_dmg_kg: "",
    per_batch_soya_kg: "",
    per_batch_ps_kg: "",
    remarks: "",
  };
}

function calcEntryStats(e: ButterItemEntry) {
  const batches = nullableNumber(e.batches_butter_count) ?? 0;
  const peanut = nullableNumber(e.per_batch_peanut_kg) ?? 0;
  const crunchy = nullableNumber(e.per_batch_crunchy_kg) ?? 0;
  const sugar = nullableNumber(e.per_batch_sugar_kg) ?? 0;
  const salt = nullableNumber(e.per_batch_salt_kg) ?? 0;
  const dmg = nullableNumber(e.per_batch_dmg_kg) ?? 0;
  const soya = nullableNumber(e.per_batch_soya_kg) ?? 0;
  const ps = nullableNumber(e.per_batch_ps_kg) ?? 0;

  const totalPerBatch = round(peanut + crunchy + sugar + salt + dmg + soya + ps, 3);
  const totalProduction = round(batches * totalPerBatch, 3);
  const sortex2TotalWaste = round(
    (nullableNumber(e.sortex_2_waste_kg) ?? 0) +
      (nullableNumber(e.manual_sorting_belt_2_waste_kg) ?? 0),
    3
  );

  return {
    batches,
    peanut,
    crunchy,
    sugar,
    salt,
    dmg,
    soya,
    ps,
    totalPerBatch,
    totalProduction,
    sortex2TotalWaste,
  };
}

function ButterContent() {
  const searchParams = useSearchParams();

  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [records, setRecords] = useState<ButterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ButterRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Common Header (entered once even for multiple butter entries!)
  const [productionLotId, setProductionLotId] = useState("");
  const [recordDate, setRecordDate] = useState("");
  const [operatorName, setOperatorName] = useState("");

  // Multiple Butter Entries (e.g. Creamy morning + Crunchy evening)
  const [entries, setEntries] = useState<ButterItemEntry[]>([createEmptyEntry()]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [lotsRes, recRes] = await Promise.all([
        supabase
          .from("production_lots")
          .select("*")
          .order("production_date", { ascending: false }),
        supabase
          .from("butter_records")
          .select("*, production_lots(id, lot_number, product_name, flavour)")
          .order("record_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      if (lotsRes.error) throw lotsRes.error;
      if (recRes.error) throw recRes.error;
      setLots((lotsRes.data ?? []) as ProductionLot[]);
      setRecords((recRes.data ?? []) as ButterRecord[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load butter records.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setRecordDate((prev) => prev || new Date().toISOString().slice(0, 10));
    const lotIdParam = searchParams.get("lotId");
    const isNew = searchParams.get("new");
    if (lotIdParam) setProductionLotId(lotIdParam);
    if (isNew === "1") setShowForm(true);
  }, [searchParams]);

  function resetForm() {
    setEditingId(null);
    setRecordDate(new Date().toISOString().slice(0, 10));
    setOperatorName("");
    setEntries([createEmptyEntry()]);
  }

  function openEdit(rec: ButterRecord) {
    setEditingId(rec.id);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        sortex_2_waste_kg: rec.sortex_2_waste_kg?.toString() ?? "",
        manual_sorting_belt_2_waste_kg: rec.manual_sorting_belt_2_waste_kg?.toString() ?? "",
        batches_butter_count: rec.batches_butter_count?.toString() ?? "",
        per_batch_peanut_kg: rec.per_batch_peanut_kg?.toString() ?? "",
        per_batch_crunchy_kg: rec.per_batch_crunchy_kg?.toString() ?? "",
        per_batch_sugar_kg: rec.per_batch_sugar_kg?.toString() ?? "",
        per_batch_salt_kg: rec.per_batch_salt_kg?.toString() ?? "",
        per_batch_dmg_kg: rec.per_batch_dmg_kg?.toString() ?? "",
        per_batch_soya_kg: rec.per_batch_soya_kg?.toString() ?? "",
        per_batch_ps_kg: rec.per_batch_ps_kg?.toString() ?? "",
        remarks: rec.remark_wastage || "",
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDuplicateFromRecord(rec: ButterRecord) {
    setEditingId(null);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        ...createEmptyEntry(),
        per_batch_peanut_kg: rec.per_batch_peanut_kg?.toString() ?? "",
        per_batch_crunchy_kg: rec.per_batch_crunchy_kg?.toString() ?? "",
        per_batch_sugar_kg: rec.per_batch_sugar_kg?.toString() ?? "",
        per_batch_salt_kg: rec.per_batch_salt_kg?.toString() ?? "",
        per_batch_dmg_kg: rec.per_batch_dmg_kg?.toString() ?? "",
        per_batch_soya_kg: rec.per_batch_soya_kg?.toString() ?? "",
        per_batch_ps_kg: rec.per_batch_ps_kg?.toString() ?? "",
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateEntry(index: number, field: keyof ButterItemEntry, value: string) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, [field]: value } : e)));
  }

  function addEntry(copyRecipe = false) {
    setEntries((prev) => {
      if (copyRecipe && prev.length > 0) {
        const last = prev[prev.length - 1];
        return [
          ...prev,
          {
            ...createEmptyEntry(),
            per_batch_peanut_kg: last.per_batch_peanut_kg,
            per_batch_crunchy_kg: last.per_batch_crunchy_kg,
            per_batch_sugar_kg: last.per_batch_sugar_kg,
            per_batch_salt_kg: last.per_batch_salt_kg,
            per_batch_dmg_kg: last.per_batch_dmg_kg,
            per_batch_soya_kg: last.per_batch_soya_kg,
            per_batch_ps_kg: last.per_batch_ps_kg,
          },
        ];
      }
      return [...prev, createEmptyEntry()];
    });
  }

  function removeEntry(index: number) {
    setEntries((prev) => prev.filter((_, i) => i !== index));
  }

  // Combined live totals across all entries
  const grandTotalButter = round(
    entries.reduce((s, e) => s + calcEntryStats(e).totalProduction, 0),
    3
  );
  const grandTotalBatches = entries.reduce((s, e) => s + calcEntryStats(e).batches, 0);
  const grandTotalWaste = round(
    entries.reduce((s, e) => s + calcEntryStats(e).sortex2TotalWaste, 0),
    3
  );

  async function saveRecord(isDraft: boolean) {
    if (!productionLotId) {
      setFeedback({ type: "error", text: "Please select a Lot No. first." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const buildPayload = (e: ButterItemEntry) => {
        const st = calcEntryStats(e);
        return {
          production_lot_id: productionLotId,
          record_date: recordDate,
          operator_name: operatorName.trim(),
          sortex_2_waste_kg: nullableNumber(e.sortex_2_waste_kg),
          manual_sorting_belt_2_waste_kg: nullableNumber(e.manual_sorting_belt_2_waste_kg),
          batches_butter_count: nullableNumber(e.batches_butter_count),
          per_batch_peanut_kg: nullableNumber(e.per_batch_peanut_kg),
          per_batch_crunchy_kg: nullableNumber(e.per_batch_crunchy_kg),
          per_batch_sugar_kg: nullableNumber(e.per_batch_sugar_kg),
          per_batch_salt_kg: nullableNumber(e.per_batch_salt_kg),
          per_batch_dmg_kg: nullableNumber(e.per_batch_dmg_kg),
          per_batch_soya_kg: nullableNumber(e.per_batch_soya_kg),
          per_batch_ps_kg: nullableNumber(e.per_batch_ps_kg),
          total_weight_per_batch_kg: st.totalPerBatch,
          total_peanut_kg: round(st.peanut * st.batches, 3),
          total_crunch_kg: round(st.crunchy * st.batches, 3),
          total_sugar_kg: round(st.sugar * st.batches, 3),
          total_salt_kg: round(st.salt * st.batches, 3),
          total_dmg_kg: round(st.dmg * st.batches, 3),
          total_soya_kg: round(st.soya * st.batches, 3),
          total_ps_kg: round(st.ps * st.batches, 3),
          total_butter_production_kg: st.totalProduction,
          wastage_kg: st.sortex2TotalWaste,
          remark_wastage: e.remarks.trim(),
          is_draft: isDraft,
          updated_by: user?.id ?? null,
        };
      };

      if (editingId) {
        const { error } = await supabase
          .from("butter_records")
          .update(buildPayload(entries[0]))
          .eq("id", editingId);
        if (error) throw error;
        await writeAuditLog({
          tableName: "butter_records",
          recordId: editingId,
          productionLotId,
          action: "UPDATE",
          summary: `Updated butter record (${calcEntryStats(entries[0]).totalProduction} KG)`,
        });
      } else {
        const payloads = entries.map((e) => ({
          ...buildPayload(e),
          created_by: user?.id ?? null,
        }));
        const { data, error } = await supabase.from("butter_records").insert(payloads).select();
        if (error) throw error;
        const firstId = Array.isArray(data) ? data[0]?.id : data?.id;
        await writeAuditLog({
          tableName: "butter_records",
          recordId: String(firstId ?? "batch"),
          productionLotId,
          action: "CREATE",
          summary: `Added ${entries.length} butter entry/entries (${grandTotalButter} KG)`,
        });
      }

      let stockNote = "";
      if (!isDraft) {
        const lotNo = lots.find((l) => l.id === productionLotId)?.lot_number ?? "LOT";
        const dedItems = entries.flatMap((entry, idx) =>
          buildButterDeductions({
            batches: nullableNumber(entry.batches_butter_count),
            perBatchPeanut: nullableNumber(entry.per_batch_peanut_kg),
            // Crunchy intentionally EXCLUDED from stock deduction!
            perBatchSugar: nullableNumber(entry.per_batch_sugar_kg),
            perBatchSalt: nullableNumber(entry.per_batch_salt_kg),
            perBatchDmg: nullableNumber(entry.per_batch_dmg_kg),
            perBatchSoya: nullableNumber(entry.per_batch_soya_kg),
            perBatchPs: nullableNumber(entry.per_batch_ps_kg),
          }).map((it) => ({
            ...it,
            key: entries.length > 1 ? `e${idx + 1}_${it.key}` : it.key,
          }))
        );
        const stockRes = await syncStockDeductions({
          section: "Butter",
          recordId: editingId ?? String(lotNo),
          lotNumber: lotNo,
          recordDate,
          items: dedItems,
        });
        if (stockRes.summary) stockNote = ` · ${stockRes.summary}`;
      }

      setFeedback({
        type: "success",
        text: editingId
          ? `Butter record updated!${stockNote}`
          : `${entries.length} Butter entry/entries saved successfully!${stockNote}`,
      });
      setShowForm(false);
      resetForm();
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save butter record.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.from("butter_records").delete().eq("id", deleteTarget.id);
      if (error) throw error;
      setDeleteTarget(null);
      setFeedback({ type: "success", text: "Butter record deleted." });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete record.",
      });
    }
  }

  const filtered = records.filter((r) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (r.production_lots?.lot_number ?? "").toLowerCase().includes(q) ||
      r.operator_name.toLowerCase().includes(q) ||
      r.remark_wastage.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Butter Section</h1>
            <p className="text-sm text-[#526358]">
              Ek hi lot me multiple butter batches/recipes ek saath add aur save karein.
            </p>
          </div>
          {!showForm && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              New Butter Record
            </button>
          )}
        </div>

        {feedback && (
          <StatusBanner
            type={feedback.type}
            message={feedback.text}
            onClose={() => setFeedback(null)}
          />
        )}

        {showForm && (
          <div className="space-y-4 max-w-4xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#142218]">
                {editingId ? "Edit Butter Record" : "New Butter Record"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="btn-secondary !min-h-[38px] !px-3"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>

            {/* Common Header */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#15803d] border-b border-[#dce5de] pb-2">
                Basic Information (Common for all entries below)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="form-label" htmlFor="lotNo">
                    Lot No. *
                  </label>
                  <select
                    id="lotNo"
                    className="form-input font-semibold text-[#15803d]"
                    value={productionLotId}
                    onChange={(e) => setProductionLotId(e.target.value)}
                    required
                  >
                    <option value="">Select Lot No.</option>
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lot_number}
                        {l.production_date ? ` (${l.production_date})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="butterDate">
                    Date *
                  </label>
                  <input
                    id="butterDate"
                    type="date"
                    className="form-input"
                    value={recordDate}
                    onChange={(e) => setRecordDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="operatorName">
                    Operator Name
                  </label>
                  <input
                    id="operatorName"
                    type="text"
                    className="form-input"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Enter operator name"
                  />
                </div>
              </div>
            </div>

            {/* Multiple Butter Entries */}
            {entries.map((entry, idx) => {
              const st = calcEntryStats(entry);
              return (
                <div key={idx} className="card p-5 space-y-5 border-l-4 border-l-[#15803d]">
                  <div className="flex items-center justify-between border-b border-[#dce5de] pb-2">
                    <h3 className="text-sm font-bold text-[#142218]">
                      Butter Entry #{idx + 1}
                      {st.totalProduction > 0 && (
                        <span className="text-[#15803d] ml-2">
                          — {formatNumber(st.totalProduction)} KG
                        </span>
                      )}
                    </h3>
                    {!editingId && entries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeEntry(idx)}
                        className="text-red-600 hover:text-red-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  {/* Section 1: Sortex-2 */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                      1. Sortex-2
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="form-label">Sortex-2 Waste (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.sortex_2_waste_kg}
                          onChange={(e) => updateEntry(idx, "sortex_2_waste_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Manual Sorting Belt-2 Waste (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.manual_sorting_belt_2_waste_kg}
                          onChange={(e) =>
                            updateEntry(idx, "manual_sorting_belt_2_waste_kg", e.target.value)
                          }
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Butter */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                      2. Butter
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="form-label">No. of Batch Butter Processed</label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          className="form-input"
                          value={entry.batches_butter_count}
                          onChange={(e) => updateEntry(idx, "batches_butter_count", e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch Peanut (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_peanut_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_peanut_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch Crunchy (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_crunchy_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_crunchy_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch Sugar (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_sugar_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_sugar_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch Salt (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_salt_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_salt_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch DMG (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_dmg_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_dmg_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch Soya (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_soya_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_soya_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Per Batch PS (KG)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="form-input"
                          value={entry.per_batch_ps_kg}
                          onChange={(e) => updateEntry(idx, "per_batch_ps_kg", e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="form-label">Total Weight in KG per Batch</label>
                        <div className="form-input flex items-center font-bold text-[#15803d] bg-[#ecfdf3] border-[#bbf7d0]">
                          {formatNumber(st.totalPerBatch)} KG
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="form-label">Remarks</label>
                    <textarea
                      className="form-input min-h-[68px]"
                      value={entry.remarks}
                      onChange={(e) => updateEntry(idx, "remarks", e.target.value)}
                      placeholder="e.g. Creamy / Crunchy / Morning / Evening..."
                    />
                  </div>
                </div>
              );
            })}

            {/* Add Another Entry Buttons */}
            {!editingId && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => addEntry(true)}
                  className="btn-secondary border-dashed border-[#15803d] text-[#15803d]"
                >
                  <Copy className="h-4 w-4" />
                  + Add Another Butter Entry (Copy Recipe)
                </button>
                <button type="button" onClick={() => addEntry(false)} className="btn-secondary">
                  <Plus className="h-4 w-4" />
                  + Add Blank Entry
                </button>
              </div>
            )}

            {/* Combined Live Summary */}
            <div className="p-4 rounded-lg bg-[#ecfdf3] border border-[#bbf7d0] grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-[#166534]">Total Batches ({entries.length} entr{entries.length > 1 ? "ies" : "y"})</div>
                <div className="text-lg font-bold text-[#142218]">{grandTotalBatches}</div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Total Butter Production</div>
                <div className="text-lg font-bold text-[#15803d]">
                  {formatNumber(grandTotalButter)} KG
                </div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Total Sortex-2 Waste</div>
                <div className="text-lg font-bold text-red-700">
                  {formatNumber(grandTotalWaste)} KG
                </div>
              </div>
            </div>

            {/* Save Actions */}
            <div className="card p-4 flex flex-col sm:flex-row justify-end gap-3">
              <button
                type="button"
                onClick={() => saveRecord(true)}
                disabled={saving}
                className="btn-secondary"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => saveRecord(false)}
                disabled={saving}
                className="btn-primary"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Update Butter Record"
                  : `Submit Butter Record (${entries.length} Entr${entries.length > 1 ? "ies" : "y"})`}
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="card p-4">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              className="form-input pl-10"
              placeholder="Search lot number, operator, remarks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Records Table */}
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#526358]">Loading butter records...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#526358]">
              No butter records yet. Click &quot;New Butter Record&quot; to enter one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Lot #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3 text-right">Sortex-2 Waste</th>
                    <th className="px-4 py-3 text-right">Batches</th>
                    <th className="px-4 py-3 text-right">Per Batch (KG)</th>
                    <th className="px-4 py-3 text-right">Total Butter (KG)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {filtered.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#f8faf8]">
                      <td className="px-4 py-3 font-bold text-[#15803d]">
                        {rec.production_lots?.lot_number ?? "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{rec.record_date}</td>
                      <td className="px-4 py-3">{rec.operator_name || "—"}</td>
                      <td className="px-4 py-3 text-right text-red-700 font-medium">
                        {formatNumber(rec.wastage_kg)} KG
                      </td>
                      <td className="px-4 py-3 text-right">
                        {rec.batches_butter_count ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatNumber(rec.total_weight_per_batch_kg)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatNumber(rec.total_butter_production_kg)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={rec.is_draft ? "Draft" : "Submitted"} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDuplicateFromRecord(rec)}
                          title="Add another butter entry to this same lot"
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                          aria-label="Duplicate butter record"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 text-[#15803d] hover:bg-[#ecfdf3] rounded-md cursor-pointer ml-1"
                          aria-label="Edit butter record"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-md cursor-pointer ml-1"
                          aria-label="Delete butter record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Butter Record?"
        message="This butter record will be permanently deleted."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}

export default function ButterPage() {
  return (
    <Suspense fallback={null}>
      <ButterContent />
    </Suspense>
  );
}
