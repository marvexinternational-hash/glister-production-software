"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  FileDown,
  FileSpreadsheet,
  Flame,
  Droplets,
  PackageCheck,
  Tag,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createClient } from "@/lib/supabase/client";
import type {
  ProductionLot,
  RoastingRecord,
  ButterRecord,
  FillingRecord,
  LabelingRecord,
} from "@/types/database";
import { formatNumber, nullableNumber, round } from "@/lib/calculations";
import { exportLotReportToExcel, exportLotReportToPDF } from "@/lib/export-reports";

function LotDetailContent() {
  const params = useParams<{ id: string }>();
  const lotId = params.id;

  const [lot, setLot] = useState<ProductionLot | null>(null);
  const [roasting, setRoasting] = useState<RoastingRecord[]>([]);
  const [butter, setButter] = useState<ButterRecord[]>([]);
  const [filling, setFilling] = useState<FillingRecord[]>([]);
  const [labeling, setLabeling] = useState<LabelingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    if (!lotId) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const [lotRes, roastRes, butterRes, fillRes, labelRes] = await Promise.all([
        supabase.from("production_lots").select("*").eq("id", lotId).single(),
        supabase
          .from("roasting_records")
          .select("*")
          .eq("production_lot_id", lotId)
          .order("record_date", { ascending: false }),
        supabase
          .from("butter_records")
          .select("*")
          .eq("production_lot_id", lotId)
          .order("record_date", { ascending: false }),
        supabase
          .from("filling_records")
          .select("*")
          .eq("production_lot_id", lotId)
          .order("record_date", { ascending: false }),
        supabase
          .from("labeling_records")
          .select("*")
          .eq("production_lot_id", lotId)
          .order("record_date", { ascending: false }),
      ]);

      if (lotRes.error) throw lotRes.error;
      setLot(lotRes.data as ProductionLot);
      setRoasting((roastRes.data ?? []) as RoastingRecord[]);
      setButter((butterRes.data ?? []) as ButterRecord[]);
      setFilling((fillRes.data ?? []) as FillingRecord[]);
      setLabeling((labelRes.data ?? []) as LabelingRecord[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load production lot history.",
      });
    } finally {
      setLoading(false);
    }
  }, [lotId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) {
    return (
      <AppShell>
        <div className="p-10 text-center text-sm text-[#526358]">
          Loading complete production history...
        </div>
      </AppShell>
    );
  }

  if (!lot) {
    return (
      <AppShell>
        <div className="card p-8 text-center space-y-3">
          <div className="text-lg font-semibold text-[#142218]">Production Lot not found</div>
          <Link href="/lots" className="btn-primary">
            Back to Production Lots
          </Link>
        </div>
      </AppShell>
    );
  }

  const reportPayload = {
    lot,
    roastingRecords: roasting,
    butterRecords: butter,
    fillingRecords: filling,
    labelingRecords: labeling,
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <Link href="/lots" className="btn-secondary !px-3 !min-h-[40px] mt-0.5">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-[#142218]">{lot.lot_number}</h1>
              <p className="text-sm text-[#526358]">Date: {lot.production_date}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportLotReportToPDF(reportPayload)}
              className="btn-primary !min-h-[40px] text-sm"
            >
              <FileDown className="h-4 w-4" />
              Complete PDF
            </button>
            <button
              type="button"
              onClick={() => exportLotReportToExcel(reportPayload)}
              className="btn-secondary !min-h-[40px] text-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </button>
          </div>
        </div>

        {feedback && (
          <StatusBanner
            type={feedback.type}
            message={feedback.text}
            onClose={() => setFeedback(null)}
          />
        )}

        {/* Quick Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            href={`/roasting?lotId=${lot.id}&new=1`}
            className="card p-3.5 flex items-center gap-2.5 hover:border-[#15803d] transition-colors"
          >
            <Flame className="h-5 w-5 text-orange-600 shrink-0" />
            <span className="text-sm font-semibold text-[#142218]">+ Roasting</span>
          </Link>
          <Link
            href={`/butter?lotId=${lot.id}&new=1`}
            className="card p-3.5 flex items-center gap-2.5 hover:border-[#15803d] transition-colors"
          >
            <Droplets className="h-5 w-5 text-amber-600 shrink-0" />
            <span className="text-sm font-semibold text-[#142218]">+ Butter</span>
          </Link>
          <Link
            href={`/filling?lotId=${lot.id}&new=1`}
            className="card p-3.5 flex items-center gap-2.5 hover:border-[#15803d] transition-colors"
          >
            <PackageCheck className="h-5 w-5 text-blue-600 shrink-0" />
            <span className="text-sm font-semibold text-[#142218]">+ Filling</span>
          </Link>
          <Link
            href={`/labeling?lotId=${lot.id}&new=1`}
            className="card p-3.5 flex items-center gap-2.5 hover:border-[#15803d] transition-colors"
          >
            <Tag className="h-5 w-5 text-[#15803d] shrink-0" />
            <span className="text-sm font-semibold text-[#142218]">+ Labeling</span>
          </Link>
        </div>

        {/* Roasting Details */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#142218]">
            Roasting Records ({roasting.length})
          </h2>
          {roasting.length === 0 ? (
            <p className="text-sm text-[#526358]">No roasting records for this lot yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#dce5de] text-xs uppercase text-[#526358]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Operator</th>
                    <th className="py-2 pr-3 text-right">Raw Bags</th>
                    <th className="py-2 pr-3 text-right">Batches × KG</th>
                    <th className="py-2 pr-3 text-right">Raw / Roast %</th>
                    <th className="py-2 pr-3 text-right">Total Waste (KG)</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {roasting.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{r.record_date}</td>
                      <td className="py-2.5 pr-3">{r.operator_name || "—"}</td>
                      <td className="py-2.5 pr-3 text-right">
                        {formatNumber(r.raw_peanut_bags_inward, 0)}
                      </td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                        {r.batches_roasted_count ?? "—"} × {r.per_batch_kg ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                        {r.raw_peanut_moisture_pct ?? r.avg_raw_moisture ?? "—"}% /{" "}
                        {r.roasted_peanut_moisture_pct ?? r.avg_roasted_moisture ?? "—"}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-red-700">
                        {formatNumber(r.wastage_kg)}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={r.is_draft ? "Draft" : "Submitted"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Butter Details */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#142218]">
            Butter Records ({butter.length})
          </h2>
          {butter.length === 0 ? (
            <p className="text-sm text-[#526358]">No butter records for this lot yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#dce5de] text-xs uppercase text-[#526358]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Operator</th>
                    <th className="py-2 pr-3 text-right">Sortex-2 Waste</th>
                    <th className="py-2 pr-3 text-right">Batches</th>
                    <th className="py-2 pr-3 text-right">Per Batch (KG)</th>
                    <th className="py-2 pr-3 text-right">Total Butter (KG)</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {butter.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{b.record_date}</td>
                      <td className="py-2.5 pr-3">{b.operator_name || "—"}</td>
                      <td className="py-2.5 pr-3 text-right text-red-700 font-medium">
                        {formatNumber(b.wastage_kg)} KG
                      </td>
                      <td className="py-2.5 pr-3 text-right">{b.batches_butter_count ?? "—"}</td>
                      <td className="py-2.5 pr-3 text-right">
                        {formatNumber(b.total_weight_per_batch_kg)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-[#15803d]">
                        {formatNumber(b.total_butter_production_kg)}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={b.is_draft ? "Draft" : "Submitted"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Filling Details */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#142218]">
            Filling Records ({filling.length})
          </h2>
          {filling.length === 0 ? (
            <p className="text-sm text-[#526358]">No filling records for this lot yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#dce5de] text-xs uppercase text-[#526358]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Item / Flavour</th>
                    <th className="py-2 pr-3 text-right">Jars / Caps / Wads</th>
                    <th className="py-2 pr-3">UV / Seal</th>
                    <th className="py-2 pr-3 text-right">Rej (PCS / KG)</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {filling.map((f) => {
                    const rejPcs =
                      (nullableNumber(f.total_jar_rejection_pcs) ?? 0) +
                      (nullableNumber(f.total_cap_rejection_pcs) ?? 0) +
                      (nullableNumber(f.total_wad_rejection_pcs) ?? 0);
                    return (
                      <tr key={f.id}>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{f.record_date}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{f.item_name || "—"}</div>
                          <div className="text-xs text-[#526358]">{f.flavour}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                          {formatNumber(f.jar_quantity, 0)} / {formatNumber(f.cap_quantity, 0)} /{" "}
                          {formatNumber(f.wad_quantity, 0)}
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-medium whitespace-nowrap">
                          {f.uv_light_status} / {f.sealing_status}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-red-700 font-medium whitespace-nowrap">
                          {formatNumber(rejPcs, 0)} PCS ·{" "}
                          {formatNumber(round(nullableNumber(f.total_butter_rejection_kg) ?? 0, 2))}{" "}
                          KG
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={f.is_draft ? "Draft" : "Submitted"} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Labeling Details */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#142218]">
            Labeling Records ({labeling.length})
          </h2>
          {labeling.length === 0 ? (
            <p className="text-sm text-[#526358]">No labeling records for this lot yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#dce5de] text-xs uppercase text-[#526358]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Operator</th>
                    <th className="py-2 pr-3">Item / Flavour</th>
                    <th className="py-2 pr-3 text-right">Labeled Jars</th>
                    <th className="py-2 pr-3 text-right">Rejection (PCS)</th>
                    <th className="py-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {labeling.map((lb) => (
                    <tr key={lb.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{lb.record_date}</td>
                      <td className="py-2.5 pr-3">{lb.operator_name || "—"}</td>
                      <td className="py-2.5 pr-3">
                        {lb.item_name || "—"} {lb.flavour || ""}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-[#15803d]">
                        {formatNumber(lb.total_labeled_jars, 0)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-red-700">
                        {formatNumber(lb.rejection_pcs, 0)}
                      </td>
                      <td className="py-2.5 text-[#526358]">{lb.remarks || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default function LotDetailPage() {
  return (
    <Suspense fallback={null}>
      <LotDetailContent />
    </Suspense>
  );
}
