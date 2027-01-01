"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Plus, Search, Eye, Trash2, Layers } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import type { ProductionLot } from "@/types/database";
import { writeAuditLog } from "@/lib/audit";

export default function ProductionLotsPage() {
  const [lots, setLots] = useState<ProductionLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProductionLot | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const loadLots = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("production_lots")
        .select("*")
        .order("production_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      setLots((data ?? []) as ProductionLot[]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load production lots.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLots();
  }, [loadLots]);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("production_lots")
        .delete()
        .eq("id", deleteTarget.id);
      if (error) throw error;
      await writeAuditLog({
        tableName: "production_lots",
        recordId: deleteTarget.id,
        productionLotId: null,
        action: "DELETE",
        summary: `Deleted production lot ${deleteTarget.lot_number}`,
      });
      setFeedback({
        type: "success",
        text: `Production lot ${deleteTarget.lot_number} deleted.`,
      });
      setDeleteTarget(null);
      await loadLots();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not delete lot.",
      });
    } finally {
      setDeleting(false);
    }
  }

  const filtered = lots.filter((lot) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      lot.lot_number.toLowerCase().includes(q) ||
      lot.production_date.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Production Lots</h1>
            <p className="text-sm text-[#526358]">
              Har Roasting, Butter, Filling aur Labeling record ek Lot Number se connected hai.
            </p>
          </div>
          <Link href="/lots/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Create Production Lot
          </Link>
        </div>

        {feedback && (
          <StatusBanner
            type={feedback.type}
            message={feedback.text}
            onClose={() => setFeedback(null)}
          />
        )}

        {/* Search */}
        <div className="card p-4">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="form-input pl-10"
              placeholder="Search lot number or date..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Clean Table: Lot #, Date, Actions */}
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#526358]">Loading production lots...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-full bg-[#ecfdf3] text-[#15803d] flex items-center justify-center">
                <Layers className="h-6 w-6" />
              </div>
              <div className="text-base font-semibold text-[#142218]">No production lots found</div>
              <p className="text-sm text-[#526358]">
                {lots.length === 0
                  ? "Create your first Production Lot (e.g. GL-001) to start tracking production."
                  : "Try clearing your search."}
              </p>
              {lots.length === 0 && (
                <Link href="/lots/new" className="btn-primary mt-2">
                  + Create First Lot
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f8faf8] border-b border-[#dce5de] text-[#475569] uppercase text-xs tracking-wide">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Lot #</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ef]">
                  {filtered.map((lot) => (
                    <tr key={lot.id} className="hover:bg-[#f8faf8]">
                      <td className="px-4 py-3 font-bold text-[#15803d]">
                        <Link href={`/lots/${lot.id}`} className="hover:underline">
                          {lot.lot_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#334155] whitespace-nowrap">
                        {lot.production_date}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/lots/${lot.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#ecfdf3] text-[#15803d] hover:bg-[#dcfce7]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Open
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lot)}
                            className="p-1.5 rounded-md text-[#64748b] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            aria-label={`Delete ${lot.lot_number}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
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
        title={`Delete ${deleteTarget?.lot_number}?`}
        message="This will permanently delete this production lot and all linked roasting, butter, filling, and labeling records."
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}
