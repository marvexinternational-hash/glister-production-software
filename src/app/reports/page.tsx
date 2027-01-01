"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { FileDown, FileSpreadsheet, Calendar, Layers } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createClient } from "@/lib/supabase/client";
import type {
  ProductionLot,
  RoastingRecord,
  ButterRecord,
  FillingRecord,
  LabelingRecord,
} from "@/types/database";
import { formatNumber } from "@/lib/calculations";
import {
  exportLotReportToExcel,
  exportLotReportToPDF,
  exportCombinedDateReportToPDF,
  type LotFullReportData,
} from "@/lib/export-reports";

export default function ReportsPage() {
  const [tab, setTab] = useState<"lotwise" | "datewise">("lotwise");
  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [roasting, setRoasting] = useState<RoastingRecord[]>([]);
  const [butter, setButter] = useState<ButterRecord[]>([]);
  const [filling, setFilling] = useState<FillingRecord[]>([]);
  const [labeling, setLabeling] = useState<LabelingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Date-wise filter
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setFromDate(today);
    setToDate(today);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [l, ro, bu, fi, lb] = await Promise.all([
        supabase.from("production_lots").select("*").order("production_date", { ascending: false }),
        supabase.from("roasting_records").select("*"),
        supabase.from("butter_records").select("*"),
        supabase.from("filling_records").select("*"),
        supabase.from("labeling_records").select("*"),
      ]);
      setLots((l.data ?? []) as ProductionLot[]);
      setRoasting((ro.data ?? []) as RoastingRecord[]);
      setButter((bu.data ?? []) as ButterRecord[]);
      setFilling((fi.data ?? []) as FillingRecord[]);
      setLabeling((lb.data ?? []) as LabelingRecord[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function getLotPayload(lot: ProductionLot): LotFullReportData {
    return {
      lot,
      roastingRecords: roasting.filter((r) => r.production_lot_id === lot.id),
      butterRecords: butter.filter((b) => b.production_lot_id === lot.id),
      fillingRecords: filling.filter((f) => f.production_lot_id === lot.id),
      labelingRecords: labeling.filter((lb) => lb.production_lot_id === lot.id),
    };
  }

  function setQuickRange(days: number) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  }

  // Lots matching date range (either lot date or any linked record date inside range)
  const dateFilteredPayloads = useMemo(() => {
    if (!fromDate && !toDate) return lots.map((l) => getLotPayload(l));
    const inRange = (d?: string) => {
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    };

    return lots
      .map((lot) => {
        const ro = roasting.filter((r) => r.production_lot_id === lot.id && inRange(r.record_date));
        const bu = butter.filter((b) => b.production_lot_id === lot.id && inRange(b.record_date));
        const fi = filling.filter((f) => f.production_lot_id === lot.id && inRange(f.record_date));
        const lb = labeling.filter((x) => x.production_lot_id === lot.id && inRange(x.record_date));
        const lotMatches = inRange(lot.production_date);
        if (!lotMatches && ro.length === 0 && bu.length === 0 && fi.length === 0 && lb.length === 0) {
          return null;
        }
        return {
          lot,
          roastingRecords: ro.length ? ro : roasting.filter((r) => r.production_lot_id === lot.id && lotMatches),
          butterRecords: bu.length ? bu : butter.filter((b) => b.production_lot_id === lot.id && lotMatches),
          fillingRecords: fi.length ? fi : filling.filter((f) => f.production_lot_id === lot.id && lotMatches),
          labelingRecords: lb.length ? lb : labeling.filter((x) => x.production_lot_id === lot.id && lotMatches),
        } as LotFullReportData;
      })
      .filter((x): x is LotFullReportData => x !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lots, roasting, butter, filling, labeling, fromDate, toDate]);

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#142218]">Complete Combined Reports</h1>
          <p className="text-sm text-[#526358]">
            Generate detailed PDF & Excel reports containing all Roasting, Butter, Filling &
            Labeling form data — Lot-wise or Date-wise.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-[#dce5de] pb-2">
          <button
            type="button"
            onClick={() => setTab("lotwise")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer inline-flex items-center gap-2 ${
              tab === "lotwise"
                ? "bg-[#15803d] text-white"
                : "bg-white text-[#475569] border border-[#dce5de]"
            }`}
          >
            <Layers className="h-4 w-4" />
            Lot-wise Report
          </button>
          <button
            type="button"
            onClick={() => setTab("datewise")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer inline-flex items-center gap-2 ${
              tab === "datewise"
                ? "bg-[#15803d] text-white"
                : "bg-white text-[#475569] border border-[#dce5de]"
            }`}
          >
            <Calendar className="h-4 w-4" />
            Date-wise Combined Report
          </button>
        </div>

        {tab === "lotwise" && (
          <div className="card overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#526358]">Loading lots...</div>
            ) : lots.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#526358]">
                No production lots found yet. Create a Production Lot first.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Lot #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Records Included</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Download Combined Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2ef]">
                    {lots.map((lot) => {
                      const payload = getLotPayload(lot);
                      return (
                        <tr key={lot.id} className="hover:bg-[#f8faf8]">
                          <td className="px-4 py-3 font-bold text-[#15803d]">{lot.lot_number}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{lot.production_date}</td>
                          <td className="px-4 py-3 text-xs text-[#475569]">
                            Roast: <strong>{payload.roastingRecords.length}</strong> · Butter:{" "}
                            <strong>{payload.butterRecords.length}</strong> · Filling:{" "}
                            <strong>{payload.fillingRecords.length}</strong> · Labeling:{" "}
                            <strong>{payload.labelingRecords.length}</strong>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={lot.status} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                onClick={() => exportLotReportToPDF(payload)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#15803d] text-white hover:bg-[#166534] cursor-pointer"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                                Complete PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => exportLotReportToExcel(payload)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-[#cbd5e1] hover:bg-gray-50 cursor-pointer"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                Excel
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "datewise" && (
          <div className="space-y-4">
            <div className="card p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setQuickRange(1)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#dce5de] bg-white hover:bg-[#ecfdf3] cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setQuickRange(7)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#dce5de] bg-white hover:bg-[#ecfdf3] cursor-pointer"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => setQuickRange(30)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#dce5de] bg-white hover:bg-[#ecfdf3] cursor-pointer"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#dce5de] bg-white hover:bg-[#ecfdf3] cursor-pointer"
                >
                  All Dates
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="form-label" htmlFor="fromDate">
                    From Date
                  </label>
                  <input
                    id="fromDate"
                    type="date"
                    className="form-input"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="toDate">
                    To Date
                  </label>
                  <input
                    id="toDate"
                    type="date"
                    className="form-input"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const label =
                      fromDate || toDate
                        ? `${fromDate || "Start"} to ${toDate || "Today"}`
                        : "All Dates";
                    const stamp = `${fromDate || "all"}_${toDate || "all"}`;
                    exportCombinedDateReportToPDF(label, dateFilteredPayloads, stamp);
                  }}
                  className="btn-primary w-full"
                >
                  <FileDown className="h-4 w-4" />
                  Download Combined PDF ({dateFilteredPayloads.length} Lots)
                </button>
              </div>
            </div>

            {/* Preview of matching lots */}
            <div className="card overflow-hidden">
              {dateFilteredPayloads.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#526358]">
                  No production records found for the selected date range.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-xs uppercase text-[#475569]">
                      <tr>
                        <th className="px-4 py-3">Lot #</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Roasting</th>
                        <th className="px-4 py-3 text-right">Butter (KG)</th>
                        <th className="px-4 py-3 text-right">Filling Jars</th>
                        <th className="px-4 py-3 text-right">Labeled Jars</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2ef]">
                      {dateFilteredPayloads.map((p) => {
                        const totalButter = p.butterRecords.reduce(
                          (s, b) => s + Number(b.total_butter_production_kg || 0),
                          0
                        );
                        const totalFillJars = p.fillingRecords.reduce(
                          (s, f) => s + Number(f.jar_quantity || 0),
                          0
                        );
                        const totalLabeled = p.labelingRecords.reduce(
                          (s, lb) => s + Number(lb.total_labeled_jars || 0),
                          0
                        );
                        return (
                          <tr key={p.lot.id} className="hover:bg-[#f8faf8]">
                            <td className="px-4 py-3 font-bold text-[#15803d]">
                              {p.lot.lot_number}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">{p.lot.production_date}</td>
                            <td className="px-4 py-3 text-right">
                              {p.roastingRecords.length} rec
                            </td>
                            <td className="px-4 py-3 text-right">
                              {formatNumber(totalButter)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {formatNumber(totalFillJars, 0)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-[#15803d]">
                              {formatNumber(totalLabeled, 0)}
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
        )}
      </div>
    </AppShell>
  );
}
