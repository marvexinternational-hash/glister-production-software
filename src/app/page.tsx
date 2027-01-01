"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Flame,
  Droplets,
  PackageCheck,
  Tag,
  FileDown,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";
import type {
  ProductionLot,
  RoastingRecord,
  ButterRecord,
  FillingRecord,
  LabelingRecord,
} from "@/types/database";
import { formatNumber, nullableNumber, round } from "@/lib/calculations";
import { exportLotReportToPDF } from "@/lib/export-reports";

export default function DashboardPage() {
  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [roasting, setRoasting] = useState<RoastingRecord[]>([]);
  const [butter, setButter] = useState<ButterRecord[]>([]);
  const [filling, setFilling] = useState<FillingRecord[]>([]);
  const [labeling, setLabeling] = useState<LabelingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Only ONE simple filter: Lot No.
  const [selectedLotId, setSelectedLotId] = useState("ALL");
  const [lotSearch, setLotSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [lotsRes, roastRes, butterRes, fillRes, labelRes] = await Promise.all([
        supabase.from("production_lots").select("*").order("production_date", { ascending: false }),
        supabase.from("roasting_records").select("*"),
        supabase.from("butter_records").select("*"),
        supabase.from("filling_records").select("*"),
        supabase.from("labeling_records").select("*"),
      ]);
      setLots((lotsRes.data ?? []) as ProductionLot[]);
      setRoasting((roastRes.data ?? []) as RoastingRecord[]);
      setButter((butterRes.data ?? []) as ButterRecord[]);
      setFilling((fillRes.data ?? []) as FillingRecord[]);
      setLabeling((labelRes.data ?? []) as LabelingRecord[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Match Lot search text automatically if user types a lot no.
  const matchingLots = useMemo(() => {
    if (!lotSearch.trim()) return lots;
    const q = lotSearch.trim().toLowerCase();
    return lots.filter((l) => l.lot_number.toLowerCase().includes(q));
  }, [lots, lotSearch]);

  const activeLotId = useMemo(() => {
    if (selectedLotId !== "ALL") return selectedLotId;
    if (lotSearch.trim() && matchingLots.length === 1) return matchingLots[0].id;
    return "ALL";
  }, [selectedLotId, lotSearch, matchingLots]);

  const allowedIds = useMemo(() => {
    if (activeLotId !== "ALL") return new Set([activeLotId]);
    if (lotSearch.trim()) return new Set(matchingLots.map((l) => l.id));
    return new Set(lots.map((l) => l.id));
  }, [activeLotId, lotSearch, matchingLots, lots]);

  const fRoast = useMemo(
    () => roasting.filter((r) => allowedIds.has(r.production_lot_id)),
    [roasting, allowedIds]
  );
  const fButter = useMemo(
    () => butter.filter((b) => allowedIds.has(b.production_lot_id)),
    [butter, allowedIds]
  );
  const fFill = useMemo(
    () => filling.filter((f) => allowedIds.has(f.production_lot_id)),
    [filling, allowedIds]
  );
  const fLabel = useMemo(
    () => labeling.filter((l) => allowedIds.has(l.production_lot_id)),
    [labeling, allowedIds]
  );

  // Sum helper
  const sum = (val: unknown) => nullableNumber(val) ?? 0;

  // ==========================
  // FINAL PRODUCTION TOTALS
  // ==========================
  const rawBagsInward = round(
    fRoast.reduce((s, r) => s + sum(r.raw_peanut_bags_inward), 0),
    2
  );
  const totalBatchesRoasted = fRoast.reduce((s, r) => s + sum(r.batches_roasted_count), 0);
  const totalRoastedKg = round(
    fRoast.reduce(
      (s, r) => s + sum(r.batches_roasted_count) * sum(r.per_batch_kg),
      0
    ),
    2
  );
  const totalButterBatches = fButter.reduce((s, b) => s + sum(b.batches_butter_count), 0);
  const totalButterKg = round(
    fButter.reduce((s, b) => s + sum(b.total_butter_production_kg), 0),
    2
  );
  const totalFillingJars = fFill.reduce((s, f) => s + sum(f.jar_quantity), 0);
  const totalLabeledJars = fLabel.reduce((s, l) => s + sum(l.total_labeled_jars), 0);

  // ==========================
  // ALL REJECTIONS & WASTAGE
  // ==========================
  const destonerWaste = round(fRoast.reduce((s, r) => s + sum(r.destoner_waste_kg), 0), 2);
  const sortex1Waste = round(fRoast.reduce((s, r) => s + sum(r.sortex_1_waste_kg), 0), 2);
  const manualBelt1Waste = round(
    fRoast.reduce((s, r) => s + sum(r.manual_sorting_belt_1_waste_kg), 0),
    2
  );
  const blancherWaste = round(fRoast.reduce((s, r) => s + sum(r.blancher_waste_kg), 0), 2);
  const heartsWaste = round(fRoast.reduce((s, r) => s + sum(r.hearts_waste_kg), 0), 2);
  // Totals (KG and PCS strictly separate!)
  const roastingTotalWaste = round(
    destonerWaste + sortex1Waste + manualBelt1Waste + blancherWaste + heartsWaste,
    2
  );

  const sortex2Waste = round(fButter.reduce((s, b) => s + sum(b.sortex_2_waste_kg), 0), 2);
  const manualBelt2Waste = round(
    fButter.reduce((s, b) => s + sum(b.manual_sorting_belt_2_waste_kg), 0),
    2
  );
  const butterSectionWaste = round(sortex2Waste + manualBelt2Waste, 2);

  const jarRejPcs = fFill.reduce((s, f) => s + sum(f.total_jar_rejection_pcs), 0);
  const capRejPcs = fFill.reduce((s, f) => s + sum(f.total_cap_rejection_pcs), 0);
  const wadRejPcs = fFill.reduce((s, f) => s + sum(f.total_wad_rejection_pcs), 0);
  const butterRejKg = round(fFill.reduce((s, f) => s + sum(f.total_butter_rejection_kg), 0), 2);

  const labelRejPcs = fLabel.reduce((s, l) => s + sum(l.rejection_pcs), 0);

  const selectedLotObj = activeLotId !== "ALL" ? lots.find((l) => l.id === activeLotId) : null;

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Production & Rejection Dashboard</h1>
            <p className="text-sm text-[#526358]">
              Lot No. select karein — us lot ke saare rejections, wastage aur final production ki
              detail turant dekhein.
            </p>
          </div>
          {selectedLotObj && (
            <button
              type="button"
              onClick={() =>
                exportLotReportToPDF({
                  lot: selectedLotObj,
                  roastingRecords: fRoast,
                  butterRecords: fButter,
                  fillingRecords: fFill,
                  labelingRecords: fLabel,
                })
              }
              className="btn-primary !min-h-[42px] text-sm"
            >
              <FileDown className="h-4 w-4" />
              Download {selectedLotObj.lot_number} PDF
            </button>
          )}
        </div>

        {/* ONLY ONE SIMPLE FILTER: LOT NO. */}
        <div className="card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="form-input pl-10"
              placeholder="Type Lot No. (e.g. GL-001)..."
              value={lotSearch}
              onChange={(e) => {
                setLotSearch(e.target.value);
                setSelectedLotId("ALL");
              }}
            />
          </div>
          <select
            className="form-input sm:w-64 font-semibold text-[#15803d]"
            value={selectedLotId}
            onChange={(e) => {
              setSelectedLotId(e.target.value);
              setLotSearch("");
            }}
          >
            <option value="ALL">All Lots ({lots.length})</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.lot_number}
                {l.production_date ? ` — ${l.production_date}` : ""}
              </option>
            ))}
          </select>
          {(selectedLotId !== "ALL" || lotSearch.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedLotId("ALL");
                setLotSearch("");
              }}
              className="btn-secondary !min-h-[42px] text-sm"
            >
              Show All
            </button>
          )}
        </div>

        {/* Selected Lot Heading */}
        <div className="flex items-center justify-between px-1">
          <div className="text-sm font-semibold text-[#142218]">
            Showing:{" "}
            <span className="text-[#15803d]">
              {selectedLotObj
                ? `${selectedLotObj.lot_number} (${selectedLotObj.production_date})`
                : lotSearch.trim()
                ? `${matchingLots.length} matching lot(s)`
                : `All Lots (${lots.length})`}
            </span>
          </div>
        </div>

        {/* Detailed Section-by-Section Rejection & Final Production Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Roasting Details */}
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-[#142218] border-b border-[#dce5de] pb-2">
              <Flame className="h-4 w-4 text-orange-600" />
              Roasting & Blancher
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#526358]">Raw Peanut Bags</span>
                <span className="font-semibold">{formatNumber(rawBagsInward, 0)} Bags</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Roasted ({totalBatchesRoasted} batch)</span>
                <span className="font-semibold">{formatNumber(totalRoastedKg)} KG</span>
              </div>
              <hr className="border-[#eef2ef]" />
              <div className="flex justify-between">
                <span className="text-[#526358]">De-stoner Waste</span>
                <span className="font-medium text-red-700">{formatNumber(destonerWaste)} KG</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Sortex-1 Waste</span>
                <span className="font-medium text-red-700">{formatNumber(sortex1Waste)} KG</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Manual Belt-1 Waste</span>
                <span className="font-medium text-red-700">
                  {formatNumber(manualBelt1Waste)} KG
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Blancher Waste</span>
                <span className="font-medium text-red-700">{formatNumber(blancherWaste)} KG</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Hearts Waste</span>
                <span className="font-medium text-red-700">{formatNumber(heartsWaste)} KG</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#dce5de] font-bold text-red-700">
                <span>Total Waste</span>
                <span>{formatNumber(roastingTotalWaste)} KG</span>
              </div>
            </div>
          </div>

          {/* Butter Details */}
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-[#142218] border-b border-[#dce5de] pb-2">
              <Droplets className="h-4 w-4 text-amber-600" />
              Sortex-2 & Butter
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#526358]">Batches Processed</span>
                <span className="font-semibold">{totalButterBatches}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Butter Production</span>
                <span className="font-bold text-[#15803d]">{formatNumber(totalButterKg)} KG</span>
              </div>
              <hr className="border-[#eef2ef]" />
              <div className="flex justify-between">
                <span className="text-[#526358]">Sortex-2 Waste</span>
                <span className="font-medium text-red-700">{formatNumber(sortex2Waste)} KG</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Manual Belt-2 Waste</span>
                <span className="font-medium text-red-700">
                  {formatNumber(manualBelt2Waste)} KG
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#dce5de] font-bold text-red-700">
                <span>Total Sortex-2 Waste</span>
                <span>{formatNumber(butterSectionWaste)} KG</span>
              </div>
            </div>
          </div>

          {/* Filling Details */}
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-[#142218] border-b border-[#dce5de] pb-2">
              <PackageCheck className="h-4 w-4 text-blue-600" />
              Filling
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#526358]">Filled Jars</span>
                <span className="font-bold text-[#15803d]">
                  {formatNumber(totalFillingJars, 0)} PCS
                </span>
              </div>
              <hr className="border-[#eef2ef]" />
              <div className="flex justify-between">
                <span className="text-[#526358]">Jar Rejection</span>
                <span className="font-medium text-red-700">{formatNumber(jarRejPcs, 0)} PCS</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Cap Rejection</span>
                <span className="font-medium text-red-700">{formatNumber(capRejPcs, 0)} PCS</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526358]">Wad Rejection</span>
                <span className="font-medium text-red-700">{formatNumber(wadRejPcs, 0)} PCS</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#dce5de] font-bold text-red-700">
                <span>Butter Rejection</span>
                <span>{formatNumber(butterRejKg)} KG</span>
              </div>
            </div>
          </div>

          {/* Labeling Details */}
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-[#142218] border-b border-[#dce5de] pb-2">
              <Tag className="h-4 w-4 text-[#15803d]" />
              Labeling
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#526358]">Total Labeled Jars</span>
                <span className="font-bold text-[#15803d]">
                  {formatNumber(totalLabeledJars, 0)} PCS
                </span>
              </div>
              <hr className="border-[#eef2ef]" />
              <div className="flex justify-between font-bold text-red-700">
                <span>Labeling Rejection</span>
                <span>{formatNumber(labelRejPcs, 0)} PCS</span>
              </div>
              <div className="pt-3">
                <Link
                  href="/reports"
                  className="text-xs font-semibold text-[#15803d] hover:underline"
                >
                  Open Complete Reports →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Empty State */}
        {!loading && lots.length === 0 && (
          <div className="card p-6 bg-[#ecfdf3]/60 border-[#bbf7d0] text-center space-y-2">
            <h2 className="text-base font-semibold text-[#142218]">
              Abhi koi Production Lot nahi bana hai
            </h2>
            <p className="text-sm text-[#526358]">
              Start karne ke liye apna pehla Lot create karein:
            </p>
            <div className="pt-1">
              <Link href="/lots/new" className="btn-primary">
                + Create First Production Lot
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
