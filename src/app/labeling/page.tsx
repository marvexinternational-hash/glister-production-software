"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Edit3, Trash2, X, Search, Copy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import type { ProductionLot, LabelingRecord } from "@/types/database";
import { formatNumber, nullableNumber } from "@/lib/calculations";
import { writeAuditLog } from "@/lib/audit";
import { buildLabelingDeductions, syncStockDeductions } from "@/lib/stock-integration";

interface LabelingItemEntry {
  item_name: string;
  flavour: string;
  jar_size: string;
  label_batch_no: string;
  total_labeled_jars: string;
  rejection_pcs: string;
  remarks: string;
}

function createEmptyEntry(): LabelingItemEntry {
  return {
    item_name: "",
    flavour: "",
    jar_size: "",
    label_batch_no: "",
    total_labeled_jars: "",
    rejection_pcs: "",
    remarks: "",
  };
}

function LabelingContent() {
  const searchParams = useSearchParams();

  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [records, setRecords] = useState<LabelingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LabelingRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Common header fields (entered once!)
  const [productionLotId, setProductionLotId] = useState("");
  const [recordDate, setRecordDate] = useState("");
  const [operatorName, setOperatorName] = useState("");

  // One or multiple Item / Flavour entries (e.g. 340g Creamy + 340g Crunchy)
  const [entries, setEntries] = useState<LabelingItemEntry[]>([createEmptyEntry()]);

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
          .from("labeling_records")
          .select("*, production_lots(id, lot_number, product_name, flavour)")
          .order("record_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      if (lotsRes.error) throw lotsRes.error;
      if (recRes.error) throw recRes.error;
      setLots((lotsRes.data ?? []) as ProductionLot[]);
      setRecords((recRes.data ?? []) as LabelingRecord[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load labeling records.",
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

  function openEdit(rec: LabelingRecord) {
    setEditingId(rec.id);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        item_name: rec.item_name || "",
        flavour: rec.flavour || "",
        jar_size: rec.jar_size || "",
        label_batch_no: rec.label_batch_no || "",
        total_labeled_jars: rec.total_labeled_jars?.toString() ?? "",
        rejection_pcs: rec.rejection_pcs?.toString() ?? "",
        remarks: rec.remarks || "",
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDuplicateFromRecord(rec: LabelingRecord) {
    setEditingId(null);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        ...createEmptyEntry(),
        item_name: rec.item_name || "",
        jar_size: rec.jar_size || "",
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateEntry(index: number, field: keyof LabelingItemEntry, value: string) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, [field]: value } : e)));
  }

  function addEntry(copyLast = false) {
    setEntries((prev) => {
      if (copyLast && prev.length > 0) {
        const last = prev[prev.length - 1];
        return [
          ...prev,
          {
            ...createEmptyEntry(),
            item_name: last.item_name,
            jar_size: last.jar_size,
          },
        ];
      }
      return [...prev, createEmptyEntry()];
    });
  }

  function removeEntry(index: number) {
    setEntries((prev) => prev.filter((_, i) => i !== index));
  }

  async function saveRecord(isDraft: boolean) {
    if (!productionLotId) {
      setFeedback({ type: "error", text: "Please select a Production Lot No. first." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const buildPayload = (e: LabelingItemEntry) => ({
        production_lot_id: productionLotId,
        record_date: recordDate,
        operator_name: operatorName.trim(),
        item_name: e.item_name.trim(),
        flavour: e.flavour.trim(),
        jar_size: e.jar_size.trim(),
        label_batch_no: e.label_batch_no.trim(),
        total_labeled_jars: nullableNumber(e.total_labeled_jars),
        rejection_pcs: nullableNumber(e.rejection_pcs),
        remarks: e.remarks.trim(),
        is_draft: isDraft,
        updated_by: user?.id ?? null,
      });

      if (editingId) {
        const { error } = await supabase
          .from("labeling_records")
          .update(buildPayload(entries[0]))
          .eq("id", editingId);
        if (error) throw error;
        await writeAuditLog({
          tableName: "labeling_records",
          recordId: editingId,
          productionLotId,
          action: "UPDATE",
          summary: `Updated labeling record (${entries[0].item_name} ${entries[0].flavour})`,
        });
      } else {
        const payloads = entries.map((e) => ({
          ...buildPayload(e),
          created_by: user?.id ?? null,
        }));
        const { data, error } = await supabase.from("labeling_records").insert(payloads).select();
        if (error) throw error;
        const firstId = Array.isArray(data) ? data[0]?.id : data?.id;
        await writeAuditLog({
          tableName: "labeling_records",
          recordId: String(firstId ?? "batch"),
          productionLotId,
          action: "CREATE",
          summary: `Added ${entries.length} labeling item(s) to lot`,
        });
      }

      let stockNote = "";
      if (!isDraft) {
        const lotNo = lots.find((l) => l.id === productionLotId)?.lot_number ?? "LOT";
        const dedItems = entries.flatMap((e, idx) =>
          buildLabelingDeductions({
            totalLabeledJars: nullableNumber(e.total_labeled_jars),
            itemName: e.item_name,
            flavour: e.flavour,
            jarSize: e.jar_size,
          }).map((it) => ({
            ...it,
            key: entries.length > 1 ? `e${idx + 1}_${it.key}` : it.key,
          }))
        );
        const stockRes = await syncStockDeductions({
          section: "Labeling",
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
          ? `Labeling record updated!${stockNote}`
          : `${entries.length} Labeling item(s) saved successfully!${stockNote}`,
      });
      setShowForm(false);
      resetForm();
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save labeling record.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.from("labeling_records").delete().eq("id", deleteTarget.id);
      if (error) throw error;
      setDeleteTarget(null);
      setFeedback({ type: "success", text: "Labeling record deleted." });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete record.",
      });
    }
  }

  const totalLabeledSum = entries.reduce(
    (s, e) => s + (nullableNumber(e.total_labeled_jars) ?? 0),
    0
  );
  const totalRejSum = entries.reduce((s, e) => s + (nullableNumber(e.rejection_pcs) ?? 0), 0);

  const filtered = records.filter((r) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (r.production_lots?.lot_number ?? "").toLowerCase().includes(q) ||
      r.item_name.toLowerCase().includes(q) ||
      (r.flavour ?? "").toLowerCase().includes(q) ||
      r.operator_name.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Labeling Section</h1>
            <p className="text-sm text-[#526358]">
              Ek hi lot me multiple items/flavours (jaise 340g Creamy + 340g Crunchy) ek saath save
              karein.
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
              New Lot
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
                {editingId ? "Edit Labeling Record" : "New Labeling Record"}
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
                Basic Information (Common for all items below)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="form-label" htmlFor="lotNo">
                    Production Lot No. *
                  </label>
                  <select
                    id="lotNo"
                    className="form-input font-semibold text-[#15803d]"
                    value={productionLotId}
                    onChange={(e) => setProductionLotId(e.target.value)}
                    required
                  >
                    <option value="">Select Production Lot</option>
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lot_number}
                        {l.production_date ? ` (${l.production_date})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="labelDate">
                    Date *
                  </label>
                  <input
                    id="labelDate"
                    type="date"
                    className="form-input"
                    value={recordDate}
                    onChange={(e) => setRecordDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="operator">
                    Operator
                  </label>
                  <input
                    id="operator"
                    type="text"
                    className="form-input"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Enter operator name"
                  />
                </div>
              </div>
            </div>

            {/* Multiple Entries */}
            {entries.map((entry, idx) => (
              <div key={idx} className="card p-5 space-y-4 border-l-4 border-l-[#15803d]">
                <div className="flex items-center justify-between border-b border-[#dce5de] pb-2">
                  <h3 className="text-sm font-bold text-[#142218]">
                    Item / Flavour Entry #{idx + 1}
                    {entry.item_name || entry.flavour ? (
                      <span className="text-[#15803d] ml-2">
                        — {[entry.item_name, entry.flavour].filter(Boolean).join(" ")}
                      </span>
                    ) : null}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="form-label">Item Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={entry.item_name}
                      onChange={(e) => updateEntry(idx, "item_name", e.target.value)}
                      placeholder="e.g. 340g Peanut Butter"
                    />
                  </div>
                  <div>
                    <label className="form-label">Flavour</label>
                    <input
                      type="text"
                      className="form-input"
                      value={entry.flavour}
                      onChange={(e) => updateEntry(idx, "flavour", e.target.value)}
                      placeholder="e.g. Creamy / Crunchy"
                    />
                  </div>
                  <div>
                    <label className="form-label">Jar Size</label>
                    <input
                      type="text"
                      className="form-input"
                      value={entry.jar_size}
                      onChange={(e) => updateEntry(idx, "jar_size", e.target.value)}
                      placeholder="e.g. 340g / 510g"
                    />
                  </div>
                  <div>
                    <label className="form-label">Label Roll / Batch No.</label>
                    <input
                      type="text"
                      className="form-input"
                      value={entry.label_batch_no}
                      onChange={(e) => updateEntry(idx, "label_batch_no", e.target.value)}
                      placeholder="Optional batch/roll ref"
                    />
                  </div>
                  <div>
                    <label className="form-label">Total Labeled Jars</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input font-semibold"
                      value={entry.total_labeled_jars}
                      onChange={(e) => updateEntry(idx, "total_labeled_jars", e.target.value)}
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <label className="form-label">Rejection (PCS)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input text-red-700 font-semibold"
                      value={entry.rejection_pcs}
                      onChange={(e) => updateEntry(idx, "rejection_pcs", e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label">Remarks</label>
                  <textarea
                    className="form-input min-h-[68px]"
                    value={entry.remarks}
                    onChange={(e) => updateEntry(idx, "remarks", e.target.value)}
                    placeholder="Enter remarks (e.g. Morning / Evening shift)..."
                  />
                </div>
              </div>
            ))}

            {/* Add Another Flavour / Item */}
            {!editingId && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => addEntry(true)}
                  className="btn-secondary border-dashed border-[#15803d] text-[#15803d]"
                >
                  <Copy className="h-4 w-4" />
                  + Add Another Flavour (Same Jar Size)
                </button>
                <button type="button" onClick={() => addEntry(false)} className="btn-secondary">
                  <Plus className="h-4 w-4" />
                  + Add Blank Item
                </button>
              </div>
            )}

            {/* Live Combined Summary */}
            <div className="p-4 rounded-lg bg-[#ecfdf3] border border-[#bbf7d0] grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-[#166534]">
                  Total Labeled Jars ({entries.length} item{entries.length > 1 ? "s" : ""})
                </div>
                <div className="text-lg font-bold text-[#15803d]">
                  {formatNumber(totalLabeledSum, 0)} PCS
                </div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Total Labeling Rejection</div>
                <div className="text-lg font-bold text-red-700">
                  {formatNumber(totalRejSum, 0)} PCS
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
                  ? "Update Labeling Record"
                  : `Submit Labeling Record (${entries.length} Item${entries.length > 1 ? "s" : ""})`}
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
              placeholder="Search lot number, item, flavour, operator..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Records List */}
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#526358]">Loading labeling records...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#526358]">
              No labeling records yet. Click &quot;New Lot&quot; to enter one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Lot #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3">Item / Flavour</th>
                    <th className="px-4 py-3 text-right">Labeled Jars</th>
                    <th className="px-4 py-3 text-right">Rejection</th>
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
                      <td className="px-4 py-3">
                        <div className="font-medium">{rec.item_name || "—"}</div>
                        <div className="text-xs text-[#526358]">
                          {[rec.flavour, rec.jar_size].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#15803d]">
                        {formatNumber(rec.total_labeled_jars, 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-red-700">
                        {formatNumber(rec.rejection_pcs, 0)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={rec.is_draft ? "Draft" : "Submitted"} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDuplicateFromRecord(rec)}
                          title="Add another flavour to this same lot"
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                          aria-label="Duplicate labeling record for another flavour"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 text-[#15803d] hover:bg-[#ecfdf3] rounded-md cursor-pointer ml-1"
                          aria-label="Edit labeling record"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-md cursor-pointer ml-1"
                          aria-label="Delete labeling record"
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
        title="Delete Labeling Record?"
        message="This labeling record will be permanently deleted."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}

export default function LabelingPage() {
  return (
    <Suspense fallback={null}>
      <LabelingContent />
    </Suspense>
  );
}
