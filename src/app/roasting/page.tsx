"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Save, Edit3, Trash2, X, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SetupNotice } from "@/components/SetupNotice";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { ProductionLot, RoastingRecord } from "@/types/database";
import { formatNumber, nullableNumber } from "@/lib/calculations";
import { writeAuditLog } from "@/lib/audit";
import { buildRoastingDeductions, syncStockDeductions } from "@/lib/stock-integration";

function RoastingContent() {
  const configured = isSupabaseConfigured();
  const searchParams = useSearchParams();

  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [records, setRecords] = useState<RoastingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoastingRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Top 3 Fields
  const [productionLotId, setProductionLotId] = useState("");
  const [recordDate, setRecordDate] = useState("");
  const [operatorName, setOperatorName] = useState("");

  // Section 1: Raw Peanut Inward & Sortex-1
  const [rawBagsInward, setRawBagsInward] = useState("");
  const [rawMoisture, setRawMoisture] = useState("");
  const [destonerWaste, setDestonerWaste] = useState("");
  const [sortex1Waste, setSortex1Waste] = useState("");
  const [manualBelt1Waste, setManualBelt1Waste] = useState("");

  // Section 2: Roasting
  const [batchesRoasted, setBatchesRoasted] = useState("");
  const [perBatchKg, setPerBatchKg] = useState("");
  const [roastingTemp, setRoastingTemp] = useState("");
  const [roastedMoisture, setRoastedMoisture] = useState("");

  // Section 3: Blancher
  const [blancherWaste, setBlancherWaste] = useState("");
  const [heartsWaste, setHeartsWaste] = useState("");

  // Remarks
  const [remarks, setRemarks] = useState("");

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
          .from("roasting_records")
          .select("*, production_lots(id, lot_number, product_name, flavour)")
          .order("record_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      if (lotsRes.error) throw lotsRes.error;
      if (recRes.error) throw recRes.error;
      setLots((lotsRes.data ?? []) as ProductionLot[]);
      setRecords((recRes.data ?? []) as RoastingRecord[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load roasting records.",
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
    setRawBagsInward("");
    setRawMoisture("");
    setDestonerWaste("");
    setSortex1Waste("");
    setManualBelt1Waste("");
    setBatchesRoasted("");
    setPerBatchKg("");
    setRoastingTemp("");
    setRoastedMoisture("");
    setBlancherWaste("");
    setHeartsWaste("");
    setRemarks("");
  }

  function openEdit(rec: RoastingRecord) {
    setEditingId(rec.id);
    setProductionLotId(rec.production_lot_id);
    setRecordDate(rec.record_date);
    setOperatorName(rec.operator_name || "");
    setRawBagsInward(rec.raw_peanut_bags_inward?.toString() ?? "");
    setRawMoisture(
      rec.raw_peanut_moisture_pct?.toString() ?? rec.avg_raw_moisture?.toString() ?? ""
    );
    setDestonerWaste(rec.destoner_waste_kg?.toString() ?? "");
    setSortex1Waste(rec.sortex_1_waste_kg?.toString() ?? "");
    setManualBelt1Waste(rec.manual_sorting_belt_1_waste_kg?.toString() ?? "");
    setBatchesRoasted(rec.batches_roasted_count?.toString() ?? "");
    setPerBatchKg(rec.per_batch_kg?.toString() ?? "");
    setRoastingTemp(rec.roasting_temperature?.toString() ?? "");
    setRoastedMoisture(
      rec.roasted_peanut_moisture_pct?.toString() ?? rec.avg_roasted_moisture?.toString() ?? ""
    );
    setBlancherWaste(rec.blancher_waste_kg?.toString() ?? "");
    setHeartsWaste(rec.hearts_waste_kg?.toString() ?? "");
    setRemarks(rec.remark_wastage || "");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Live auto-calculations
  const batchCountNum = nullableNumber(batchesRoasted) ?? 0;
  const perBatchNum = nullableNumber(perBatchKg) ?? 0;
  const totalRoastedInputKg = batchCountNum * perBatchNum;

  const sortexTotalWaste =
    (nullableNumber(destonerWaste) ?? 0) +
    (nullableNumber(sortex1Waste) ?? 0) +
    (nullableNumber(manualBelt1Waste) ?? 0);

  const blancherTotalWaste =
    (nullableNumber(blancherWaste) ?? 0) + (nullableNumber(heartsWaste) ?? 0);

  const totalWasteKg = sortexTotalWaste + blancherTotalWaste;
  const netRoastedAfterBlancher =
    totalRoastedInputKg > 0 ? Math.max(0, totalRoastedInputKg - blancherTotalWaste) : null;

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

      const rawMoistNum = nullableNumber(rawMoisture);
      const roastMoistNum = nullableNumber(roastedMoisture);

      const payload = {
        production_lot_id: productionLotId,
        record_date: recordDate,
        operator_name: operatorName.trim(),
        // Section 1: Raw Peanut Inward & Sortex-1
        raw_peanut_bags_inward: nullableNumber(rawBagsInward),
        raw_peanut_moisture_pct: rawMoistNum,
        destoner_waste_kg: nullableNumber(destonerWaste),
        sortex_1_waste_kg: nullableNumber(sortex1Waste),
        manual_sorting_belt_1_waste_kg: nullableNumber(manualBelt1Waste),
        // Section 2: Roasting
        batches_roasted_count: nullableNumber(batchesRoasted),
        per_batch_kg: nullableNumber(perBatchKg),
        roasting_temperature: nullableNumber(roastingTemp),
        roasted_peanut_moisture_pct: roastMoistNum,
        // Section 3: Blancher
        blancher_waste_kg: nullableNumber(blancherWaste),
        hearts_waste_kg: nullableNumber(heartsWaste),
        // Summary fields for dashboard, lot history & reports
        total_peanut_qty_kg: totalRoastedInputKg,
        total_roasted_production_kg: netRoastedAfterBlancher,
        total_duration_minutes: 0,
        avg_raw_moisture: rawMoistNum,
        avg_roasted_moisture: roastMoistNum,
        wastage_kg: totalWasteKg,
        remark_wastage: remarks.trim(),
        is_draft: isDraft,
        updated_by: user?.id ?? null,
      };

      let recordId = editingId;
      if (editingId) {
        const { error } = await supabase
          .from("roasting_records")
          .update(payload)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("roasting_records")
          .insert({ ...payload, created_by: user?.id ?? null })
          .select()
          .single();
        if (error) throw error;
        recordId = data.id;
      }

      await writeAuditLog({
        tableName: "roasting_records",
        recordId: recordId!,
        productionLotId,
        action: editingId ? "UPDATE" : "CREATE",
        summary: `${isDraft ? "Saved draft" : "Submitted"} roasting record (${batchCountNum} batches, ${formatNumber(totalWasteKg)} KG waste)`,
      });

      let stockNote = "";
      if (!isDraft) {
        const lotNo = lots.find((l) => l.id === productionLotId)?.lot_number ?? "LOT";
        const stockRes = await syncStockDeductions({
          section: "Roasting",
          recordId: recordId!,
          lotNumber: lotNo,
          recordDate,
          items: buildRoastingDeductions(nullableNumber(rawBagsInward)),
        });
        if (stockRes.summary) stockNote = ` · ${stockRes.summary}`;
      }

      setFeedback({
        type: "success",
        text: isDraft
          ? "Roasting draft saved."
          : `Roasting record saved successfully!${stockNote}`,
      });
      setShowForm(false);
      resetForm();
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save roasting record.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.from("roasting_records").delete().eq("id", deleteTarget.id);
      if (error) throw error;
      setDeleteTarget(null);
      setFeedback({ type: "success", text: "Roasting record deleted." });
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
            <h1 className="text-2xl font-bold text-[#142218]">Roasting Section</h1>
            <p className="text-sm text-[#526358]">
              Raw Peanut Inward & Sortex-1, Roasting, and Blancher waste record.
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

        {!configured && <SetupNotice />}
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
                {editingId ? "Edit Roasting Record" : "New Roasting Record"}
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

            {/* Top 3 Fields: Lot No, Date, Operator Name */}
            <div className="card p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                <label className="form-label" htmlFor="roastDate">
                  Date *
                </label>
                <input
                  id="roastDate"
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

            {/* Section 1: Raw Peanut Inward & Sortex-1 */}
            <div className="card p-5 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#15803d] border-b border-[#dce5de] pb-2">
                1. Raw Peanut Inward & Sortex-1
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="form-label" htmlFor="rawBagsInward">
                    Total Raw Peanut Bag Inward
                  </label>
                  <input
                    id="rawBagsInward"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={rawBagsInward}
                    onChange={(e) => setRawBagsInward(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="rawMoisture">
                    Raw Peanut Moisture (%)
                  </label>
                  <input
                    id="rawMoisture"
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    className="form-input"
                    value={rawMoisture}
                    onChange={(e) => setRawMoisture(e.target.value)}
                    placeholder="e.g. 7.5"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="destonerWaste">
                    De-stoner Waste (KG)
                  </label>
                  <input
                    id="destonerWaste"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={destonerWaste}
                    onChange={(e) => setDestonerWaste(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="sortex1Waste">
                    Sortex-1 Waste (KG)
                  </label>
                  <input
                    id="sortex1Waste"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={sortex1Waste}
                    onChange={(e) => setSortex1Waste(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="manualBelt1Waste">
                    Manual Sorting Belt-1 Waste (KG)
                  </label>
                  <input
                    id="manualBelt1Waste"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={manualBelt1Waste}
                    onChange={(e) => setManualBelt1Waste(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Roasting */}
            <div className="card p-5 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#15803d] border-b border-[#dce5de] pb-2">
                2. Roasting
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="form-label" htmlFor="batchesRoasted">
                    No. of Batch Roasted
                  </label>
                  <input
                    id="batchesRoasted"
                    type="number"
                    step="1"
                    min="0"
                    className="form-input"
                    value={batchesRoasted}
                    onChange={(e) => setBatchesRoasted(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="perBatchKg">
                    Per Batch KGs
                  </label>
                  <input
                    id="perBatchKg"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={perBatchKg}
                    onChange={(e) => setPerBatchKg(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="roastingTemp">
                    Roasting Temperature (°C)
                  </label>
                  <input
                    id="roastingTemp"
                    type="number"
                    step="any"
                    className="form-input"
                    value={roastingTemp}
                    onChange={(e) => setRoastingTemp(e.target.value)}
                    placeholder="e.g. 160"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="roastedMoisture">
                    Roasted Peanut Moisture (%)
                  </label>
                  <input
                    id="roastedMoisture"
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    className="form-input"
                    value={roastedMoisture}
                    onChange={(e) => setRoastedMoisture(e.target.value)}
                    placeholder="e.g. 2.0"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Blancher */}
            <div className="card p-5 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#15803d] border-b border-[#dce5de] pb-2">
                3. Blancher
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="form-label" htmlFor="blancherWaste">
                    Blancher Waste (KG)
                  </label>
                  <input
                    id="blancherWaste"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={blancherWaste}
                    onChange={(e) => setBlancherWaste(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="heartsWaste">
                    Hearts Waste (KG)
                  </label>
                  <input
                    id="heartsWaste"
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={heartsWaste}
                    onChange={(e) => setHeartsWaste(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>

            {/* Live Auto Summary */}
            <div className="p-4 rounded-lg bg-[#ecfdf3] border border-[#bbf7d0] grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <div className="text-xs text-[#166534]">Total Roasted (Batches × KG)</div>
                <div className="text-lg font-bold text-[#142218]">
                  {formatNumber(totalRoastedInputKg)} KG
                </div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Sortex-1 Waste Total</div>
                <div className="text-lg font-bold text-[#142218]">
                  {formatNumber(sortexTotalWaste)} KG
                </div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Blancher Waste Total</div>
                <div className="text-lg font-bold text-[#142218]">
                  {formatNumber(blancherTotalWaste)} KG
                </div>
              </div>
              <div>
                <div className="text-xs text-[#166534]">Total Waste</div>
                <div className="text-lg font-bold text-red-700">
                  {formatNumber(totalWasteKg)} KG
                </div>
              </div>
            </div>

            {/* Remarks & Actions */}
            <div className="card p-5 space-y-4">
              <div>
                <label className="form-label" htmlFor="remarks">
                  Remarks
                </label>
                <textarea
                  id="remarks"
                  className="form-input min-h-[84px]"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter any remarks..."
                />
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-[#dce5de]">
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
                  {saving ? "Saving..." : "Submit Roasting Record"}
                </button>
              </div>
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

        {/* Records List */}
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#526358]">
              Loading roasting records...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#526358]">
              No roasting records yet. Click &quot;New Lot&quot; to enter one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Lot #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Operator</th>
                    <th className="px-4 py-3 text-right">Raw Bags</th>
                    <th className="px-4 py-3 text-right">Batches × KG</th>
                    <th className="px-4 py-3 text-right">Temp (°C)</th>
                    <th className="px-4 py-3 text-right">Raw / Roast %</th>
                    <th className="px-4 py-3 text-right">Total Waste (KG)</th>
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
                      <td className="px-4 py-3 text-right">
                        {formatNumber(rec.raw_peanut_bags_inward, 0)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {rec.batches_roasted_count ?? "—"} × {rec.per_batch_kg ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {rec.roasting_temperature ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {rec.raw_peanut_moisture_pct ?? rec.avg_raw_moisture ?? "—"}% /{" "}
                        {rec.roasted_peanut_moisture_pct ?? rec.avg_roasted_moisture ?? "—"}%
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-red-700">
                        {formatNumber(rec.wastage_kg)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={rec.is_draft ? "Draft" : "Submitted"} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 text-[#15803d] hover:bg-[#ecfdf3] rounded-md cursor-pointer"
                          aria-label="Edit roasting record"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-md cursor-pointer ml-1"
                          aria-label="Delete roasting record"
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
        title="Delete Roasting Record?"
        message="This roasting record will be permanently deleted."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}

export default function RoastingPage() {
  return (
    <Suspense fallback={null}>
      <RoastingContent />
    </Suspense>
  );
}
