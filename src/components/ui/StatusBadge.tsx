import React from "react";

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Planned: "bg-slate-100 text-slate-700 border-slate-200",
    "In Progress": "bg-amber-50 text-amber-800 border-amber-200",
    Completed: "bg-[#ecfdf3] text-[#166534] border-[#bbf7d0]",
    Draft: "bg-amber-50 text-amber-700 border-amber-200",
    Submitted: "bg-[#ecfdf3] text-[#166534] border-[#bbf7d0]",
    Roasting: "bg-orange-50 text-orange-800 border-orange-200",
    Butter: "bg-amber-50 text-amber-800 border-amber-200",
    Filling: "bg-blue-50 text-blue-800 border-blue-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[status] ?? "bg-gray-100 text-gray-700 border-gray-200"
      }`}
    >
      {status}
    </span>
  );
}
