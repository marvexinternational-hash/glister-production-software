"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SetupNotice } from "@/components/SetupNotice";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { generateNextLotNumber } from "@/lib/calculations";
import { writeAuditLog } from "@/lib/audit";

export default function NewProductionLotPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [lotNumber, setLotNumber] = useState("GL-001");
  const [productionDate, setProductionDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setProductionDate(new Date().toISOString().slice(0, 10));
    const supabase = createClient();

    supabase
      .from("production_lots")
      .select("lot_number")
      .then(({ data }: { data: Array<{ lot_number: string }> | null }) => {
        if (data && data.length > 0) {
          setLotNumber(generateNextLotNumber(data.map((d) => d.lot_number)));
        }
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!lotNumber.trim() || !productionDate) {
      setError("Production Lot Number and Date are required.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data: lot, error: lotErr } = await supabase
        .from("production_lots")
        .insert({
          lot_number: lotNumber.trim().toUpperCase(),
          production_date: productionDate,
          product_name: "",
          flavour: "",
          product_size: "",
          status: "Planned",
          remarks: "",
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
        })
        .select()
        .single();

      if (lotErr) {
        if (lotErr.code === "23505") {
          throw new Error(`Lot number "${lotNumber.trim().toUpperCase()}" already exists.`);
        }
        throw lotErr;
      }

      await writeAuditLog({
        tableName: "production_lots",
        recordId: lot.id,
        productionLotId: lot.id,
        action: "CREATE",
        summary: `Created production lot ${lot.lot_number}`,
      });

      router.push(`/lots/${lot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save production lot.");
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5 max-w-xl">
        <div className="flex items-center gap-3">
          <Link href="/lots" className="btn-secondary !px-3 !min-h-[40px]">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-[#142218]">Create Production Lot</h1>
            <p className="text-sm text-[#526358]">
              Enter Production Lot Number and Date.
            </p>
          </div>
        </div>

        {!configured && <SetupNotice />}
        {error && <StatusBanner type="error" message={error} onClose={() => setError(null)} />}

        <form onSubmit={handleSubmit} className="card p-5 md:p-6 space-y-5">
          <div>
            <label className="form-label" htmlFor="lotNumber">
              Production Lot Number *
            </label>
            <input
              id="lotNumber"
              className="form-input font-bold text-[#15803d]"
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              placeholder="GL-001"
              required
            />
          </div>

          <div>
            <label className="form-label" htmlFor="prodDate">
              Date *
            </label>
            <input
              id="prodDate"
              type="date"
              className="form-input"
              value={productionDate}
              onChange={(e) => setProductionDate(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link href="/lots" className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Create Lot"}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
