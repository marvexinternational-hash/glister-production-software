import { createClient } from "@/lib/supabase/client";

export async function writeAuditLog(params: {
  tableName: string;
  recordId: string;
  productionLotId?: string | null;
  action: "CREATE" | "UPDATE" | "DELETE";
  summary: string;
}) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    await supabase.from("record_audit_logs").insert({
      table_name: params.tableName,
      record_id: params.recordId,
      production_lot_id: params.productionLotId ?? null,
      action: params.action,
      summary: params.summary,
      changed_by: user?.id ?? null,
      changed_by_email: user?.email ?? "",
    });
  } catch {
    // Non-blocking audit log write
  }
}
