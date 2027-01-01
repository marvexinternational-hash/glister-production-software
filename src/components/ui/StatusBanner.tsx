"use client";

import React from "react";
import { CheckCircle2, XCircle, X } from "lucide-react";

export function StatusBanner({
  type,
  message,
  onClose,
}: {
  type: "success" | "error";
  message: string;
  onClose?: () => void;
}) {
  const isSuccess = type === "success";
  return (
    <div
      className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm font-medium ${
        isSuccess
          ? "bg-[#ecfdf3] border-[#bbf7d0] text-[#166534]"
          : "bg-red-50 border-red-200 text-red-800"
      }`}
      role="alert"
    >
      <div className="flex items-center gap-2">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0" />
        )}
        <span>{message}</span>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="p-1 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
