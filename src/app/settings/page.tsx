"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Link2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  isStockAutoSyncEnabled,
  setStockAutoSyncEnabled,
} from "@/lib/stock-integration";

export default function SettingsPage() {
  const configured = isSupabaseConfigured();
  const [userEmail, setUserEmail] = useState("");
  const [stockSyncOn, setStockSyncOn] = useState(true);

  useEffect(() => {
    setStockSyncOn(isStockAutoSyncEnabled());
    if (!configured) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      if (data.user?.email) setUserEmail(data.user.email);
    });
  }, [configured]);

  return (
    <AppShell>
      <div className="space-y-5 max-w-2xl">
        <div>
          <h1 className="text-2xl font-bold text-[#142218]">Settings</h1>
          <p className="text-sm text-[#526358]">Database connection & stock sync control.</p>
        </div>

        {/* Database Status */}
        <div className="card p-5 space-y-2.5">
          <div className="flex items-center gap-2.5">
            {configured ? (
              <CheckCircle2 className="h-5 w-5 text-[#15803d]" />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-600" />
            )}
            <h2 className="text-base font-semibold text-[#142218]">
              Hosted Database Status (Supabase PostgreSQL)
            </h2>
          </div>
          {configured ? (
            <div className="text-sm text-[#334155] space-y-1">
              <p>
                Status: <strong className="text-[#15803d]">Configured & Connected</strong>
              </p>
              {userEmail && (
                <p>
                  Logged in as: <strong>{userEmail}</strong>
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-amber-900">Not configured yet.</p>
          )}
        </div>

        {/* Clean Auto-Deduct Toggle Only */}
        <div className="card p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Link2 className="h-5 w-5 text-[#15803d] shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-[#142218]">
                Stock Management Auto-Deduction
              </h2>
              <p className="text-xs text-[#526358]">
                Automatically deduct submitted usage from Stock Management.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !stockSyncOn;
              setStockSyncOn(next);
              setStockAutoSyncEnabled(next);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer shrink-0 ${
              stockSyncOn
                ? "bg-[#15803d] text-white border-[#15803d]"
                : "bg-white text-[#475569] border-[#cbd5e1]"
            }`}
          >
            {stockSyncOn ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </AppShell>
  );
}
