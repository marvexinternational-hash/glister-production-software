/**
 * Pure calculation utilities for Glister Production Management.
 * Rules:
 * - Never combine KG and PCS.
 * - Never return a percentage when required input/denominator is missing or <= 0.
 * - Time calculations handle same-day and overnight shifts safely.
 */

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const parts = timeStr.trim().split(":");
  if (parts.length < 2) return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function calculateDurationMinutes(
  timeIn?: string | null,
  timeOut?: string | null
): number | null {
  const start = parseTimeToMinutes(timeIn);
  const end = parseTimeToMinutes(timeOut);
  if (start === null || end === null) return null;
  let diff = end - start;
  // Support overnight shift rollover
  if (diff < 0) diff += 24 * 60;
  return diff;
}

export function formatDuration(minutes?: number | null): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "—";
  }
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function calculateMachineRunningMinutes(
  startTime?: string | null,
  stopTime?: string | null,
  downtimeMinutes?: number | null
): number | null {
  const total = calculateDurationMinutes(startTime, stopTime);
  if (total === null) return null;
  const down = downtimeMinutes ?? 0;
  if (!Number.isFinite(down) || down < 0) return null;
  return Math.max(0, total - down);
}

export function calculateButterBatchTotal(batch: {
  peanut_kg?: number | null;
  crunch_kg?: number | null;
  sugar_kg?: number | null;
  salt_kg?: number | null;
  dmg_kg?: number | null;
  soya_kg?: number | null;
  ps_kg?: number | null;
}): number {
  const values = [
    batch.peanut_kg,
    batch.crunch_kg,
    batch.sugar_kg,
    batch.salt_kg,
    batch.dmg_kg,
    batch.soya_kg,
    batch.ps_kg,
  ];
  const sum = values.reduce<number>(
    (acc, val) => acc + (typeof val === "number" && Number.isFinite(val) ? val : 0),
    0
  );
  return round(sum, 3);
}

export function calculateSafePercentage(
  numerator?: number | null,
  denominator?: number | null
): number | null {
  if (
    numerator === null ||
    numerator === undefined ||
    denominator === null ||
    denominator === undefined ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0
  ) {
    return null;
  }
  return round((numerator / denominator) * 100, 2);
}

export function calculateAverage(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, b) => a + b, 0);
  return round(sum / valid.length, 2);
}

export function round(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatNumber(
  value?: number | null,
  decimals = 2,
  suffix = ""
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const formatted = Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function formatPct(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Missing data";
  }
  return `${round(value, 2)}%`;
}

export function generateNextLotNumber(existingLotNumbers: string[]): string {
  let maxNum = 0;
  for (const raw of existingLotNumbers) {
    const match = /^GL-(\d+)$/i.exec(raw.trim());
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `GL-${String(maxNum + 1).padStart(3, "0")}`;
}

export function toInputTime(value?: string | null): string {
  if (!value) return "";
  return value.slice(0, 5);
}

export function nullableNumber(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
