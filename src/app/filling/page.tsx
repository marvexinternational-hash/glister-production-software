"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Edit3, Trash2, X, Search, Copy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import type { ProductionLot, FillingRecord, ToggleStatus } from "@/types/database";
import { formatNumber, nullableNumber } from "@/lib/calculations";
import { writeAuditLog } from "@/lib/audit";
import { buildFillingDeductions, syncStockDeductions } from "@/lib/stock-integration";

interface FillingItemEntry {
  item_name: string;
  flavour: string;
  jar_type: string;
  cap_type: string;
  color: string;
  jar_quantity: string;
  cap_quantity: string;
  wad_quantity: string;
  uv_light_status: ToggleStatus;
  sealing_status: ToggleStatus;
  filling_temp: string;
  cold_temp_in: string;
  cold_temp_out: string;
  total_jar_rejection_pcs: string;
  total_cap_rejection_pcs: string;
  total_wad_rejection_pcs: string;
  total_butter_rejection_kg: string;
  remarks: string;
}

function createEmptyEntry(): FillingItemEntry {
  return {
    item_name: "",
    flavour: "",
    jar_type: "",
    cap_type: "",
    color: "",
    jar_quantity: "",
    cap_quantity: "",
    wad_quantity: "",
    uv_light_status: "ON",
    sealing_status: "ON",
    filling_temp: "",
    cold_temp_in: "",
    cold_temp_out: "",
    total_jar_rejection_pcs: "",
    total_cap_rejection_pcs: "",
    total_wad_rejection_pcs: "",
    total_butter_rejection_kg: "",
    remarks: "",
  };
}

function FillingContent() {
  const searchParams = useSearchParams();

  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [records, setRecords] = useState<FillingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FillingRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Shared top fields (entered ONCE even when filling 2+ items/flavours!)
  const [productionLotId, setProductionLotId] = useState("");
  const [recordDate, setRecordDate] = useState("");
  const [operatorName, setOperatorName] = useState("");

  // One or multiple Item / Flavour entries (e.g. 340g Creamy + 340g Crunchy)
  const [entries, setEntries] = useState<FillingItemEntry[]>([createEmptyEntry()]);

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
          .from("filling_records")
          .select("*, production_lots(id, lot_number, product_name, flavour)")
          .order("record_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      if (lotsRes.error) throw lotsRes.error;
      if (recRes.error) throw recRes.error;
      setLots((lotsRes.data ?? []) as ProductionLot[]);
      setRecords((recRes.data ?? []) as FillingRecord[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load filling records.",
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

  function openEdit(rec: FillingRecord) {
    setEditingId(rec.id);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        item_name: rec.item_name || "",
        flavour: rec.flavour || "",
        jar_type: rec.jar_type || "",
        cap_type: rec.cap_type || "",
        color: rec.color || "",
        jar_quantity: rec.jar_quantity?.toString() ?? "",
        cap_quantity: rec.cap_quantity?.toString() ?? "",
        wad_quantity: rec.wad_quantity?.toString() ?? "",
        uv_light_status: rec.uv_light_status,
        sealing_status: rec.sealing_status,
        filling_temp: rec.filling_temp?.toString() ?? "",
        cold_temp_in: rec.cold_temp_in?.toString() ?? "",
        cold_temp_out: rec.cold_temp_out?.toString() ?? "",
        total_jar_rejection_pcs: rec.total_jar_rejection_pcs?.toString() ?? "",
        total_cap_rejection_pcs: rec.total_cap_rejection_pcs?.toString() ?? "",
        total_wad_rejection_pcs: rec.total_wad_rejection_pcs?.toString() ?? "",
        total_butter_rejection_kg: rec.total_butter_rejection_kg?.toString() ?? "",
        remarks: rec.remarks || "",
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDuplicateFromRecord(rec: FillingRecord) {
    setEditingId(null);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setEntries([
      {
        ...createEmptyEntry(),
        item_name: rec.item_name || "",
        jar_type: rec.jar_type || "",
        cap_type: rec.cap_type || "",
        color: rec.color || "",
        uv_light_status: rec.uv_light_status,
        sealing_status: rec.sealing_status,
      },
    ]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateEntry<K extends keyof FillingItemEntry>(
    index: number,
    field: K,
    value: FillingItemEntry[K]
  ) {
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
            jar_type: last.jar_type,
            cap_type: last.cap_type,
            color: last.color,
            uv_light_status: last.uv_light_status,
            sealing_status: last.sealing_status,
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

      const buildPayload = (e: FillingItemEntry) => ({
        production_lot_id: productionLotId,
        record_date: recordDate,
        operator_name: operatorName.trim(),
        item_name: e.item_name.trim(),
        flavour: e.flavour.trim(),
        jar_type: e.jar_type.trim(),
        cap_type: e.cap_type.trim(),
        color: e.color.trim(),
        jar_quantity: nullableNumber(e.jar_quantity),
        cap_quantity: nullableNumber(e.cap_quantity),
        wad_quantity: nullableNumber(e.wad_quantity),
        uv_light_status: e.uv_light_status,
        sealing_status: e.sealing_status,
        filling_temp: nullableNumber(e.filling_temp),
        cold_temp_in: nullableNumber(e.cold_temp_in),
        cold_temp_out: nullableNumber(e.cold_temp_out),
        total_jar_rejection_pcs: nullableNumber(e.total_jar_rejection_pcs),
        total_cap_rejection_pcs: nullableNumber(e.total_cap_rejection_pcs),
        total_wad_rejection_pcs: nullableNumber(e.total_wad_rejection_pcs),
        total_butter_rejection_kg: nullableNumber(e.total_butter_rejection_kg),
        remarks: e.remarks.trim(),
        is_draft: isDraft,
        updated_by: user?.id ?? null,
      });

      if (editingId) {
        const { error } = await supabase
          .from("filling_records")
          .update(buildPayload(entries[0]))
          .eq("id", editingId);
        if (error) throw error;
        await writeAuditLog({
          tableName: "filling_records",
          recordId: editingId,
          productionLotId,
          action: "UPDATE",
          summary: `Updated filling record (${entries[0].item_name} ${entries[0].flavour})`,
        });
      } else {
        const payloads = entries.map((e) => ({
          ...buildPayload(e),
          created_by: user?.id ?? null,
        }));
        const { data, error } = await supabase.from("filling_records").insert(payloads).select();
        if (error) throw error;
        const firstId = Array.isArray(data) ? data[0]?.id : data?.id;
        await writeAuditLog({
          tableName: "filling_records",
          recordId: String(firstId ?? "batch"),
          productionLotId,
          action: "CREATE",
          summary: `Added ${entries.length} filling item(s) to lot`,
        });
      }

      let stockNote = "";
      if (!isDraft) {
        const lotNo = lots.find((l) => l.id === productionLotId)?.lot_number ?? "LOT";
        const dedItems = entries.flatMap((e, idx) =>
          buildFillingDeductions({
            jarQty: nullableNumber(e.jar_quantity),
            jarType: e.jar_type,
            capQty: nullableNumber(e.cap_quantity),
            capType: e.cap_type,
            color: e.color,
            wadQty: nullableNumber(e.wad_quantity),
          }).map((it) => ({
            ...it,
            key: entries.length > 1 ? `e${idx + 1}_${it.key}` : it.key,
          }))
        );
        const stockRes = await syncStockDeductions({
          section: "Filling",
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
          ? `Filling record updated!${stockNote}`
          : `${entries.length} Filling item(s) saved successfully!${stockNote}`,
      });
      setShowForm(false);
      resetForm();
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save filling record.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.from("filling_records").delete().eq("id", deleteTarget.id);
      if (error) throw error;
      setDeleteTarget(null);
      setFeedback({ type: "success", text: "Filling record deleted." });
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
      r.item_name.toLowerCase().includes(q) ||
      r.flavour.toLowerCase().includes(q) ||
      r.operator_name.toLowerCase().includes(q)
    );
  });

  function ToggleButton({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: ToggleStatus;
    onChange: (v: ToggleStatus) => void;
  }) {
    return (
      <div>
        <span className="form-label">{label}</span>
        <div className="grid grid-cols-2 gap-2">
          {(["ON", "OFF"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`min-h-[44px] rounded-lg font-bold text-sm border cursor-pointer transition-colors ${
                value === opt
                  ? opt === "ON"
                    ? "bg-[#15803d] text-white border-[#15803d]"
                    : "bg-red-600 text-white border-red-600"
                  : "bg-white text-[#475569] border-[#cbd5e1]"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Filling Section</h1>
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
                {editingId ? "Edit Filling Record" : "New Filling Record"}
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

            {/* Common Header (entered once for all items/shifts) */}
            <div className="card p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#15803d] border-b border-[#dce5de] pb-2">
                1. Basic Information (Common for all items below)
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
                  <label className="form-label" htmlFor="fillDate">
                    Date *
                  </label>
                  <input
                    id="fillDate"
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

            {/* Multiple Item / Flavour Entries */}
            {entries.map((entry, idx) => (
              <div key={idx} className="card p-5 space-y-5 border-l-4 border-l-[#15803d]">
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

                {/* Item & Flavour */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                </div>

                {/* 2. Jars, Caps & Wads */}
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                    2. Jars, Caps & Wads
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="form-label">Jar Type</label>
                      <input
                        type="text"
                        className="form-input"
                        value={entry.jar_type}
                        onChange={(e) => updateEntry(idx, "jar_type", e.target.value)}
                        placeholder="e.g. PET / Glass"
                      />
                    </div>
                    <div>
                      <label className="form-label">Cap Type</label>
                      <input
                        type="text"
                        className="form-input"
                        value={entry.cap_type}
                        onChange={(e) => updateEntry(idx, "cap_type", e.target.value)}
                        placeholder="e.g. Screw / Flip-top"
                      />
                    </div>
                    <div>
                      <label className="form-label">Color</label>
                      <input
                        type="text"
                        className="form-input"
                        value={entry.color}
                        onChange={(e) => updateEntry(idx, "color", e.target.value)}
                        placeholder="e.g. Black / Green"
                      />
                    </div>
                    <div>
                      <label className="form-label">Jar Quantity</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.jar_quantity}
                        onChange={(e) => updateEntry(idx, "jar_quantity", e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="form-label">Cap Quantity</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.cap_quantity}
                        onChange={(e) => updateEntry(idx, "cap_quantity", e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="form-label">Wad Quantity</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.wad_quantity}
                        onChange={(e) => updateEntry(idx, "wad_quantity", e.target.value)}
                        placeholder="0"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Filling */}
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                    3. Filling
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ToggleButton
                      label="UV Light Status"
                      value={entry.uv_light_status}
                      onChange={(v) => updateEntry(idx, "uv_light_status", v)}
                    />
                    <ToggleButton
                      label="Sealing Status"
                      value={entry.sealing_status}
                      onChange={(v) => updateEntry(idx, "sealing_status", v)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="form-label">Filling Temp (°C)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-input"
                        value={entry.filling_temp}
                        onChange={(e) => updateEntry(idx, "filling_temp", e.target.value)}
                        placeholder="°C"
                      />
                    </div>
                    <div>
                      <label className="form-label">Cold Temp IN (°C)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-input"
                        value={entry.cold_temp_in}
                        onChange={(e) => updateEntry(idx, "cold_temp_in", e.target.value)}
                        placeholder="°C"
                      />
                    </div>
                    <div>
                      <label className="form-label">Cold Temp OUT (°C)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-input"
                        value={entry.cold_temp_out}
                        onChange={(e) => updateEntry(idx, "cold_temp_out", e.target.value)}
                        placeholder="°C"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Rejection */}
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-red-700">
                    4. Rejection
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="form-label">Jar Rejection (PCS)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.total_jar_rejection_pcs}
                        onChange={(e) =>
                          updateEntry(idx, "total_jar_rejection_pcs", e.target.value)
                        }
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="form-label">Cap Rejection (PCS)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.total_cap_rejection_pcs}
                        onChange={(e) =>
                          updateEntry(idx, "total_cap_rejection_pcs", e.target.value)
                        }
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="form-label">Wad Rejection (PCS)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={entry.total_wad_rejection_pcs}
                        onChange={(e) =>
                          updateEntry(idx, "total_wad_rejection_pcs", e.target.value)
                        }
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="form-label">Butter Rejection (KG)</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        className="form-input"
                        value={entry.total_butter_rejection_kg}
                        onChange={(e) =>
                          updateEntry(idx, "total_butter_rejection_kg", e.target.value)
                        }
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="form-label">Remarks</label>
                  <textarea
                    className="form-input min-h-[70px]"
                    value={entry.remarks}
                    onChange={(e) => updateEntry(idx, "remarks", e.target.value)}
                    placeholder="Enter remarks (e.g. Morning / Evening shift)..."
                  />
                </div>
              </div>
            ))}

            {/* Add Another Item / Flavour Buttons */}
            {!editingId && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => addEntry(true)}
                  className="btn-secondary border-dashed border-[#15803d] text-[#15803d]"
                >
                  <Copy className="h-4 w-4" />
                  + Add Another Flavour (Same Jar/Cap)
                </button>
                <button type="button" onClick={() => addEntry(false)} className="btn-secondary">
                  <Plus className="h-4 w-4" />
                  + Add Blank Item
                </button>
              </div>
            )}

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
                  ? "Update Filling Record"
                  : `Submit Filling Record (${entries.length} Item${entries.length > 1 ? "s" : ""})`}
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
            <div className="p-8 text-center text-sm text-[#526358]">Loading filling records...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#526358]">
              No filling records yet. Click &quot;New Lot&quot; to enter one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Lot #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Item / Flavour</th>
                    <th className="px-4 py-3 text-right">Jars / Caps / Wads</th>
                    <th className="px-4 py-3">UV / Seal</th>
                    <th className="px-4 py-3 text-right">Fill Temp</th>
                    <th className="px-4 py-3 text-right">Rej (PCS / KG)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {filtered.map((rec) => {
                    const rejPcs =
                      (rec.total_jar_rejection_pcs ?? 0) +
                      (rec.total_cap_rejection_pcs ?? 0) +
                      (rec.total_wad_rejection_pcs ?? 0);
                    return (
                      <tr key={rec.id} className="hover:bg-[#f8faf8]">
                        <td className="px-4 py-3 font-bold text-[#15803d]">
                          {rec.production_lots?.lot_number ?? "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{rec.record_date}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{rec.item_name || "—"}</div>
                          <div className="text-xs text-[#526358]">{rec.flavour}</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {formatNumber(rec.jar_quantity, 0)} / {formatNumber(rec.cap_quantity, 0)}{" "}
                          / {formatNumber(rec.wad_quantity, 0)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                          {rec.uv_light_status} / {rec.sealing_status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {rec.filling_temp !== null ? `${rec.filling_temp}°C` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-red-700 font-medium whitespace-nowrap">
                          {formatNumber(rejPcs, 0)} PCS ·{" "}
                          {formatNumber(rec.total_butter_rejection_kg)} KG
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
                            aria-label="Duplicate filling record for another flavour"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(rec)}
                            className="p-1.5 text-[#15803d] hover:bg-[#ecfdf3] rounded-md cursor-pointer ml-1"
                            aria-label="Edit filling record"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-md cursor-pointer ml-1"
                            aria-label="Delete filling record"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Filling Record?"
        message="This filling record will be permanently deleted."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}

export default function FillingPage() {
  return (
    <Suspense fallback={null}>
      <FillingContent />
    </Suspense>
  );
}
