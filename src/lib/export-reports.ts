import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  ProductionLot,
  RoastingRecord,
  ButterRecord,
  FillingRecord,
  LabelingRecord,
} from "@/types/database";
import { formatNumber, nullableNumber, round } from "@/lib/calculations";

export interface LotFullReportData {
  lot: ProductionLot;
  roastingRecords: RoastingRecord[];
  butterRecords: ButterRecord[];
  fillingRecords: FillingRecord[];
  labelingRecords: LabelingRecord[];
}

function fmt(value: unknown, suffix = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    return `${formatNumber(value)}${suffix}`;
  }
  return `${String(value)}${suffix}`;
}

function getLastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 30;
}

function ensureSpace(doc: jsPDF, neededHeight = 35): number {
  const y = getLastY(doc) + 8;
  if (y + neededHeight > 280) {
    doc.addPage();
    return 18;
  }
  return y;
}

function renderSectionBanner(doc: jsPDF, text: string, y: number, color: [number, number, number]) {
  doc.setFillColor(color[0], color[1], color[2]);
  doc.rect(14, y, 182, 7.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(text, 17, y + 5.2);
  doc.setTextColor(20, 34, 24);
  return y + 9.5;
}

/**
 * Renders one Production Lot's complete Roasting, Butter, Filling & Labeling
 * records using the exact same section structure and field names as the forms.
 */
function renderLotIntoPDF(doc: jsPDF, data: LotFullReportData, startAtNewPage: boolean) {
  const { lot, roastingRecords, butterRecords, fillingRecords, labelingRecords } = data;
  if (startAtNewPage) doc.addPage();

  // Lot Header Banner
  doc.setFillColor(21, 128, 61);
  doc.rect(0, 0, 210, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text("GLISTER FOOD COMPANY", 14, 9.5);
  doc.setFontSize(10);
  doc.text(
    `Complete Production Report — Lot: ${lot.lot_number}  |  Date: ${lot.production_date}`,
    14,
    16.5
  );
  doc.setTextColor(20, 34, 24);

  let y = 28;

  // =========================================================================
  // 1. ROASTING SECTION
  // =========================================================================
  y = renderSectionBanner(doc, `ROASTING SECTION (${roastingRecords.length} record(s))`, y, [22, 101, 52]);

  if (roastingRecords.length === 0) {
    autoTable(doc, {
      startY: y,
      body: [["No roasting record entered for this lot."]],
      theme: "grid",
      styles: { fontSize: 9, textColor: [100, 116, 139] },
    });
  } else {
    roastingRecords.forEach((rec, idx) => {
      const batchCount = nullableNumber(rec.batches_roasted_count) ?? 0;
      const perBatchKg = nullableNumber(rec.per_batch_kg) ?? 0;
      const totalRoastedKg = round(batchCount * perBatchKg, 3);
      const sortexWaste =
        (nullableNumber(rec.destoner_waste_kg) ?? 0) +
        (nullableNumber(rec.sortex_1_waste_kg) ?? 0) +
        (nullableNumber(rec.manual_sorting_belt_1_waste_kg) ?? 0);
      const blancherWaste =
        (nullableNumber(rec.blancher_waste_kg) ?? 0) + (nullableNumber(rec.hearts_waste_kg) ?? 0);
      const totalWaste = round(sortexWaste + blancherWaste, 3);

      const startY = idx === 0 ? y : ensureSpace(doc, 70);
      autoTable(doc, {
        startY,
        head: [[`Roasting Record #${idx + 1} — ${lot.lot_number}`, "Value"]],
        headStyles: { fillColor: [240, 253, 244], textColor: [22, 101, 52], fontSize: 9 },
        body: [
          ["Lot No.", lot.lot_number],
          ["Date", fmt(rec.record_date)],
          ["Operator Name", fmt(rec.operator_name)],
          // Section 1
          [{ content: "1. Raw Peanut Inward & Sortex-1", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["Total Raw Peanut Bag Inward", fmt(rec.raw_peanut_bags_inward)],
          ["Raw Peanut Moisture (%)", fmt(rec.raw_peanut_moisture_pct ?? rec.avg_raw_moisture, "%")],
          ["De-stoner Waste (KG)", fmt(rec.destoner_waste_kg, " KG")],
          ["Sortex-1 Waste (KG)", fmt(rec.sortex_1_waste_kg, " KG")],
          ["Manual Sorting Belt-1 Waste (KG)", fmt(rec.manual_sorting_belt_1_waste_kg, " KG")],
          // Section 2
          [{ content: "2. Roasting", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["No. of Batch Roasted", fmt(rec.batches_roasted_count)],
          ["Per Batch KGs", fmt(rec.per_batch_kg, " KG")],
          ["Total Roasted (Batches × KG)", fmt(totalRoastedKg, " KG")],
          ["Roasting Temperature (°C)", fmt(rec.roasting_temperature, " °C")],
          ["Roasted Peanut Moisture (%)", fmt(rec.roasted_peanut_moisture_pct ?? rec.avg_roasted_moisture, "%")],
          // Section 3
          [{ content: "3. Blancher", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["Blancher Waste (KG)", fmt(rec.blancher_waste_kg, " KG")],
          ["Hearts Waste (KG)", fmt(rec.hearts_waste_kg, " KG")],
          [{ content: "Total Waste (Sortex-1 + Blancher)", styles: { fontStyle: "bold" } }, { content: fmt(totalWaste, " KG"), styles: { fontStyle: "bold", textColor: [185, 28, 28] } }],
          ["Remarks", fmt(rec.remark_wastage)],
        ],
        theme: "grid",
        styles: { fontSize: 8.5, cellPadding: 2.2 },
        columnStyles: { 0: { cellWidth: 85 } },
      });
    });
  }

  // =========================================================================
  // 2. BUTTER SECTION
  // =========================================================================
  y = ensureSpace(doc, 60);
  y = renderSectionBanner(doc, `BUTTER SECTION (${butterRecords.length} record(s))`, y, [22, 101, 52]);

  if (butterRecords.length === 0) {
    autoTable(doc, {
      startY: y,
      body: [["No butter record entered for this lot."]],
      theme: "grid",
      styles: { fontSize: 9, textColor: [100, 116, 139] },
    });
  } else {
    butterRecords.forEach((rec, idx) => {
      const sortex2Total =
        (nullableNumber(rec.sortex_2_waste_kg) ?? 0) +
        (nullableNumber(rec.manual_sorting_belt_2_waste_kg) ?? 0);
      const startY = idx === 0 ? y : ensureSpace(doc, 70);
      autoTable(doc, {
        startY,
        head: [[`Butter Record #${idx + 1} — ${lot.lot_number}`, "Value"]],
        headStyles: { fillColor: [240, 253, 244], textColor: [22, 101, 52], fontSize: 9 },
        body: [
          ["Lot No.", lot.lot_number],
          ["Date", fmt(rec.record_date)],
          ["Operator Name", fmt(rec.operator_name)],
          // Section 1
          [{ content: "1. Sortex-2", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["Sortex-2 Waste (KG)", fmt(rec.sortex_2_waste_kg, " KG")],
          ["Manual Sorting Belt-2 Waste (KG)", fmt(rec.manual_sorting_belt_2_waste_kg, " KG")],
          ["Sortex-2 Total Waste (KG)", fmt(round(sortex2Total, 3), " KG")],
          // Section 2
          [{ content: "2. Butter", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["No. of Batch Butter Processed", fmt(rec.batches_butter_count)],
          ["Per Batch Peanut (KG)", fmt(rec.per_batch_peanut_kg, " KG")],
          ["Per Batch Crunchy (KG)", fmt(rec.per_batch_crunchy_kg, " KG")],
          ["Per Batch Sugar (KG)", fmt(rec.per_batch_sugar_kg, " KG")],
          ["Per Batch Salt (KG)", fmt(rec.per_batch_salt_kg, " KG")],
          ["Per Batch DMG (KG)", fmt(rec.per_batch_dmg_kg, " KG")],
          ["Per Batch Soya (KG)", fmt(rec.per_batch_soya_kg, " KG")],
          ["Per Batch PS (KG)", fmt(rec.per_batch_ps_kg, " KG")],
          ["Total Weight in KG per Batch", fmt(rec.total_weight_per_batch_kg, " KG")],
          [{ content: "Total Butter Production (KG)", styles: { fontStyle: "bold" } }, { content: fmt(rec.total_butter_production_kg, " KG"), styles: { fontStyle: "bold", textColor: [21, 128, 61] } }],
          ["Remarks", fmt(rec.remark_wastage)],
        ],
        theme: "grid",
        styles: { fontSize: 8.5, cellPadding: 2.2 },
        columnStyles: { 0: { cellWidth: 85 } },
      });
    });
  }

  // =========================================================================
  // 3. FILLING SECTION
  // =========================================================================
  y = ensureSpace(doc, 60);
  y = renderSectionBanner(doc, `FILLING SECTION (${fillingRecords.length} record(s))`, y, [22, 101, 52]);

  if (fillingRecords.length === 0) {
    autoTable(doc, {
      startY: y,
      body: [["No filling record entered for this lot."]],
      theme: "grid",
      styles: { fontSize: 9, textColor: [100, 116, 139] },
    });
  } else {
    fillingRecords.forEach((rec, idx) => {
      const startY = idx === 0 ? y : ensureSpace(doc, 70);
      autoTable(doc, {
        startY,
        head: [[`Filling Record #${idx + 1} — ${lot.lot_number}`, "Value"]],
        headStyles: { fillColor: [240, 253, 244], textColor: [22, 101, 52], fontSize: 9 },
        body: [
          [{ content: "1. Basic Information", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["Production Lot No.", lot.lot_number],
          ["Date", fmt(rec.record_date)],
          ["Operator", fmt(rec.operator_name)],
          ["Item Name", fmt(rec.item_name)],
          ["Flavour", fmt(rec.flavour)],
          [{ content: "2. Jars, Caps & Wads", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["Jar Type", fmt(rec.jar_type)],
          ["Cap Type", fmt(rec.cap_type)],
          ["Color", fmt(rec.color)],
          ["Jar Quantity", fmt(rec.jar_quantity)],
          ["Cap Quantity", fmt(rec.cap_quantity)],
          ["Wad Quantity", fmt(rec.wad_quantity)],
          [{ content: "3. Filling", colSpan: 2, styles: { fillColor: [248, 250, 248], fontStyle: "bold" } }],
          ["UV Light Status", fmt(rec.uv_light_status)],
          ["Sealing Status", fmt(rec.sealing_status)],
          ["Filling Temp (°C)", fmt(rec.filling_temp, " °C")],
          ["Cold Temp IN (°C)", fmt(rec.cold_temp_in, " °C")],
          ["Cold Temp OUT (°C)", fmt(rec.cold_temp_out, " °C")],
          [{ content: "4. Rejection", colSpan: 2, styles: { fillColor: [254, 242, 242], textColor: [185, 28, 28], fontStyle: "bold" } }],
          ["Jar Rejection (PCS)", fmt(rec.total_jar_rejection_pcs, " PCS")],
          ["Cap Rejection (PCS)", fmt(rec.total_cap_rejection_pcs, " PCS")],
          ["Wad Rejection (PCS)", fmt(rec.total_wad_rejection_pcs, " PCS")],
          ["Butter Rejection (KG)", fmt(rec.total_butter_rejection_kg, " KG")],
          ["Remarks", fmt(rec.remarks)],
        ],
        theme: "grid",
        styles: { fontSize: 8.5, cellPadding: 2.2 },
        columnStyles: { 0: { cellWidth: 85 } },
      });
    });
  }

  // =========================================================================
  // 4. LABELING SECTION
  // =========================================================================
  y = ensureSpace(doc, 50);
  y = renderSectionBanner(doc, `LABELING SECTION (${labelingRecords.length} record(s))`, y, [22, 101, 52]);

  if (labelingRecords.length === 0) {
    autoTable(doc, {
      startY: y,
      body: [["No labeling record entered for this lot."]],
      theme: "grid",
      styles: { fontSize: 9, textColor: [100, 116, 139] },
    });
  } else {
    labelingRecords.forEach((rec, idx) => {
      const startY = idx === 0 ? y : ensureSpace(doc, 50);
      autoTable(doc, {
        startY,
        head: [[`Labeling Record #${idx + 1} — ${lot.lot_number}`, "Value"]],
        headStyles: { fillColor: [240, 253, 244], textColor: [22, 101, 52], fontSize: 9 },
        body: [
          ["Production Lot No.", lot.lot_number],
          ["Date", fmt(rec.record_date)],
          ["Operator", fmt(rec.operator_name)],
          ["Item Name", fmt(rec.item_name)],
          ["Flavour", fmt(rec.flavour)],
          ["Jar Size", fmt(rec.jar_size)],
          ["Label Roll / Batch No.", fmt(rec.label_batch_no)],
          [{ content: "Total Labeled Jars", styles: { fontStyle: "bold" } }, { content: fmt(rec.total_labeled_jars, " PCS"), styles: { fontStyle: "bold", textColor: [21, 128, 61] } }],
          [{ content: "Rejection (PCS)", styles: { fontStyle: "bold" } }, { content: fmt(rec.rejection_pcs, " PCS"), styles: { fontStyle: "bold", textColor: [185, 28, 28] } }],
          ["Remarks", fmt(rec.remarks)],
        ],
        theme: "grid",
        styles: { fontSize: 8.5, cellPadding: 2.2 },
        columnStyles: { 0: { cellWidth: 85 } },
      });
    });
  }
}

export function exportLotReportToPDF(data: LotFullReportData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  renderLotIntoPDF(doc, data, false);
  doc.save(`GLISTER_${data.lot.lot_number}_Complete_Report.pdf`);
}

export function exportCombinedDateReportToPDF(
  dateRangeLabel: string,
  lotsData: LotFullReportData[],
  fileStamp: string
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  if (lotsData.length === 0) {
    doc.setFillColor(21, 128, 61);
    doc.rect(0, 0, 210, 22, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.text("GLISTER FOOD COMPANY", 14, 10);
    doc.setFontSize(10);
    doc.text(`Combined Report — ${dateRangeLabel}`, 14, 17);
    doc.setTextColor(30, 41, 59);
    doc.text("No production records found in the selected date range.", 14, 34);
  } else {
    lotsData.forEach((lotData, idx) => {
      renderLotIntoPDF(doc, lotData, idx > 0);
    });
  }
  doc.save(`GLISTER_Combined_Report_${fileStamp}.pdf`);
}

export function exportLotReportToExcel(data: LotFullReportData) {
  const wb = XLSX.utils.book_new();
  const { lot, roastingRecords, butterRecords, fillingRecords, labelingRecords } = data;

  // Roasting Sheet
  const roastRows = roastingRecords.map((r) => ({
    "Lot No.": lot.lot_number,
    Date: r.record_date,
    "Operator Name": r.operator_name,
    "Total Raw Peanut Bag Inward": r.raw_peanut_bags_inward ?? "",
    "Raw Peanut Moisture (%)": r.raw_peanut_moisture_pct ?? r.avg_raw_moisture ?? "",
    "De-stoner Waste (KG)": r.destoner_waste_kg ?? "",
    "Sortex-1 Waste (KG)": r.sortex_1_waste_kg ?? "",
    "Manual Sorting Belt-1 Waste (KG)": r.manual_sorting_belt_1_waste_kg ?? "",
    "No. of Batch Roasted": r.batches_roasted_count ?? "",
    "Per Batch KGs": r.per_batch_kg ?? "",
    "Roasting Temperature (°C)": r.roasting_temperature ?? "",
    "Roasted Peanut Moisture (%)": r.roasted_peanut_moisture_pct ?? r.avg_roasted_moisture ?? "",
    "Blancher Waste (KG)": r.blancher_waste_kg ?? "",
    "Hearts Waste (KG)": r.hearts_waste_kg ?? "",
    "Total Waste (KG)": r.wastage_kg ?? "",
    Remarks: r.remark_wastage,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(roastRows.length ? roastRows : [{ Info: "No roasting records" }]),
    "Roasting"
  );

  // Butter Sheet
  const butterRows = butterRecords.map((b) => ({
    "Lot No.": lot.lot_number,
    Date: b.record_date,
    "Operator Name": b.operator_name,
    "Sortex-2 Waste (KG)": b.sortex_2_waste_kg ?? "",
    "Manual Sorting Belt-2 Waste (KG)": b.manual_sorting_belt_2_waste_kg ?? "",
    "No. of Batch Butter Processed": b.batches_butter_count ?? "",
    "Per Batch Peanut (KG)": b.per_batch_peanut_kg ?? "",
    "Per Batch Crunchy (KG)": b.per_batch_crunchy_kg ?? "",
    "Per Batch Sugar (KG)": b.per_batch_sugar_kg ?? "",
    "Per Batch Salt (KG)": b.per_batch_salt_kg ?? "",
    "Per Batch DMG (KG)": b.per_batch_dmg_kg ?? "",
    "Per Batch Soya (KG)": b.per_batch_soya_kg ?? "",
    "Per Batch PS (KG)": b.per_batch_ps_kg ?? "",
    "Total Weight per Batch (KG)": b.total_weight_per_batch_kg ?? "",
    "Total Butter Production (KG)": b.total_butter_production_kg,
    Remarks: b.remark_wastage,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(butterRows.length ? butterRows : [{ Info: "No butter records" }]),
    "Butter"
  );

  // Filling Sheet
  const fillRows = fillingRecords.map((f) => ({
    "Production Lot No.": lot.lot_number,
    Date: f.record_date,
    Operator: f.operator_name,
    "Item Name": f.item_name,
    Flavour: f.flavour,
    "Jar Type": f.jar_type ?? "",
    "Cap Type": f.cap_type ?? "",
    Color: f.color ?? "",
    "Jar Quantity": f.jar_quantity ?? "",
    "Cap Quantity": f.cap_quantity ?? "",
    "Wad Quantity": f.wad_quantity ?? "",
    "UV Light Status": f.uv_light_status,
    "Sealing Status": f.sealing_status,
    "Filling Temp (°C)": f.filling_temp ?? "",
    "Cold Temp IN (°C)": f.cold_temp_in ?? "",
    "Cold Temp OUT (°C)": f.cold_temp_out ?? "",
    "Jar Rejection (PCS)": f.total_jar_rejection_pcs ?? 0,
    "Cap Rejection (PCS)": f.total_cap_rejection_pcs ?? 0,
    "Wad Rejection (PCS)": f.total_wad_rejection_pcs ?? 0,
    "Butter Rejection (KG)": f.total_butter_rejection_kg ?? 0,
    Remarks: f.remarks,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(fillRows.length ? fillRows : [{ Info: "No filling records" }]),
    "Filling"
  );

  // Labeling Sheet
  const labelRows = labelingRecords.map((lb) => ({
    "Production Lot No.": lot.lot_number,
    Date: lb.record_date,
    Operator: lb.operator_name,
    "Item Name": lb.item_name,
    Flavour: lb.flavour ?? "",
    "Jar Size": lb.jar_size ?? "",
    "Label Roll / Batch No.": lb.label_batch_no ?? "",
    "Total Labeled Jars": lb.total_labeled_jars ?? "",
    "Rejection (PCS)": lb.rejection_pcs ?? 0,
    Remarks: lb.remarks,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(labelRows.length ? labelRows : [{ Info: "No labeling records" }]),
    "Labeling"
  );

  XLSX.writeFile(wb, `GLISTER_${lot.lot_number}_Complete_Report.xlsx`);
}

export function exportFullBackupToJSON(backupData: Record<string, unknown>) {
  const blob = new Blob([JSON.stringify(backupData, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `GLISTER_Database_Backup_${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFullBackupToExcel(tables: Record<string, Array<Record<string, unknown>>>) {
  const wb = XLSX.utils.book_new();
  Object.entries(tables).forEach(([sheetName, rows]) => {
    const safeName = sheetName.slice(0, 31);
    const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: "Empty table" }]);
    XLSX.utils.book_append_sheet(wb, sheet, safeName);
  });
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `GLISTER_Database_Backup_${stamp}.xlsx`);
}
