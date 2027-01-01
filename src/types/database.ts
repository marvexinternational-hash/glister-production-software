export type ProductionStatus = "Planned" | "In Progress" | "Completed";
export type ProductionSection = "Roasting" | "Butter" | "Filling";
export type RejectionUnit = "KG" | "PCS";
export type ToggleStatus = "ON" | "OFF";

export interface ProductionLot {
  id: string;
  lot_number: string;
  production_date: string;
  product_name: string;
  flavour: string;
  product_size: string;
  status: ProductionStatus;
  remarks: string;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  raw_material_lots?: RawMaterialLot[];
}

export interface RawMaterialLot {
  id: string;
  production_lot_id: string;
  supplier_name: string;
  supplier_lot_number: string;
  peanut_type: string;
  received_quantity_kg: number;
  remarks: string;
  created_at: string;
  updated_at: string;
}

export interface RoastingBatch {
  id?: string;
  roasting_record_id?: string;
  raw_material_lot_id?: string | null;
  serial_number: number;
  peanut_quantity_kg: number | null;
  temperature: number | null;
  time_in: string | null;
  time_out: string | null;
  duration_minutes: number | null;
  raw_moisture_pct: number | null;
  roasted_moisture_pct: number | null;
  peanut_type_batch: string;
}

export interface RoastingRecord {
  id: string;
  production_lot_id: string;
  name: string;
  batch_number: string;
  record_date: string;
  peanut_qty_net_kg: number | null;
  peanut_qty_gross_kg: number | null;
  document_number: string;
  start_time: string | null;
  stop_time: string | null;
  operator_name: string;
  // Section 1: Raw Peanut Inward & Sortex-1
  raw_peanut_bags_inward?: number | null;
  raw_peanut_moisture_pct?: number | null;
  destoner_waste_kg?: number | null;
  sortex_1_waste_kg?: number | null;
  manual_sorting_belt_1_waste_kg?: number | null;
  // Section 2: Roasting
  batches_roasted_count?: number | null;
  per_batch_kg?: number | null;
  roasting_temperature?: number | null;
  roasted_peanut_moisture_pct?: number | null;
  // Section 3: Blancher
  blancher_waste_kg?: number | null;
  hearts_waste_kg?: number | null;
  // Summary / stored aggregates (also computed live in app from batches)
  total_peanut_qty_kg: number;
  total_roasted_production_kg: number | null;
  total_duration_minutes: number;
  avg_raw_moisture: number | null;
  avg_roasted_moisture: number | null;
  wastage_kg: number | null;
  remark_wastage: string;
  operator_sign: string;
  production_in_charge: string;
  production_manager: string;
  is_draft: boolean;
  created_at: string;
  updated_at: string;
  roasting_batches?: RoastingBatch[];
  production_lots?: Pick<ProductionLot, "id" | "lot_number" | "product_name" | "flavour">;
}

export interface ButterBatch {
  id?: string;
  butter_record_id?: string;
  serial_number: number;
  peanut_kg: number | null;
  crunch_kg: number | null;
  sugar_kg: number | null;
  salt_kg: number | null;
  dmg_kg: number | null;
  soya_kg: number | null;
  ps_kg: number | null;
  total_weight_kg: number;
  time_in: string | null;
  time_out: string | null;
  primary_temp: number | null;
  heat_in_temp: number | null;
  heat_out_temp: number | null;
}

export interface ButterRecord {
  id: string;
  production_lot_id: string;
  name: string;
  batch_number: string;
  record_date: string;
  butter_qty_net_kg: number | null;
  butter_qty_gross_kg: number | null;
  document_number: string;
  start_time: string | null;
  stop_time: string | null;
  operator_name: string;
  // Section 1: Sortex-2
  sortex_2_waste_kg?: number | null;
  manual_sorting_belt_2_waste_kg?: number | null;
  // Section 2: Butter
  batches_butter_count?: number | null;
  per_batch_peanut_kg?: number | null;
  per_batch_crunchy_kg?: number | null;
  per_batch_sugar_kg?: number | null;
  per_batch_salt_kg?: number | null;
  per_batch_dmg_kg?: number | null;
  per_batch_soya_kg?: number | null;
  per_batch_ps_kg?: number | null;
  total_weight_per_batch_kg?: number | null;
  total_peanut_kg: number;
  total_crunch_kg: number;
  total_sugar_kg: number;
  total_salt_kg: number;
  total_dmg_kg: number;
  total_soya_kg: number;
  total_ps_kg: number;
  total_butter_production_kg: number;
  wastage_kg: number | null;
  remark_wastage: string;
  operator_sign: string;
  production_in_charge: string;
  production_manager: string;
  is_draft: boolean;
  created_at: string;
  updated_at: string;
  butter_batches?: ButterBatch[];
  production_lots?: Pick<ProductionLot, "id" | "lot_number" | "product_name" | "flavour">;
}

export interface FillingRecord {
  id: string;
  production_lot_id: string;
  raw_material_lot_id: string | null;
  record_date: string;
  peanut_supplier_lot_number: string;
  operator_name: string;
  flavour: string;
  start_time: string | null;
  stop_time: string | null;
  item_name: string;
  jar_size: string;
  jar_type?: string;
  cap_type?: string;
  color?: string;
  jar_quantity: number | null;
  cap_quantity: number | null;
  wad_quantity: number | null;
  underweight: number | null;
  overweight: number | null;
  cold_temp_in: number | null;
  cold_temp_out: number | null;
  head_1_weight: number | null;
  head_2_weight: number | null;
  head_3_weight: number | null;
  head_4_weight: number | null;
  head_5_weight: number | null;
  head_6_weight: number | null;
  filling_temp: number | null;
  uv_light_status: ToggleStatus;
  sealing_status: ToggleStatus;
  total_jar_rejection_pcs: number | null;
  total_cap_rejection_pcs: number | null;
  total_wad_rejection_pcs: number | null;
  total_butter_rejection_kg: number | null;
  total_production_kg: number | null;
  machine_downtime_minutes: number | null;
  actual_running_minutes: number | null;
  remarks: string;
  operator_sign: string;
  production_manager: string;
  qc_in_charge: string;
  is_draft: boolean;
  created_at: string;
  updated_at: string;
  production_lots?: Pick<ProductionLot, "id" | "lot_number" | "product_name" | "flavour">;
}

export interface LabelingRecord {
  id: string;
  production_lot_id: string;
  record_date: string;
  operator_name: string;
  item_name: string;
  flavour?: string;
  jar_size?: string;
  label_batch_no?: string;
  total_labeled_jars: number | null;
  rejection_pcs: number | null;
  remarks: string;
  is_draft: boolean;
  created_at: string;
  updated_at: string;
  production_lots?: Pick<ProductionLot, "id" | "lot_number" | "product_name" | "flavour">;
}

export interface RejectionRecord {
  id: string;
  production_lot_id: string;
  record_date: string;
  product_name: string;
  flavour: string;
  section: ProductionSection;
  rejected_item: string;
  rejection_quantity: number;
  unit: RejectionUnit;
  rejection_reason: string;
  remarks: string;
  created_at: string;
  updated_at: string;
  production_lots?: Pick<ProductionLot, "id" | "lot_number" | "product_name" | "flavour">;
}

export interface AuditLog {
  id: string;
  table_name: string;
  record_id: string;
  production_lot_id: string | null;
  action: "CREATE" | "UPDATE" | "DELETE";
  summary: string;
  changed_by_email: string;
  created_at: string;
}

export interface AppSettings {
  id: number;
  company_name: string;
  product_names: string[];
  flavours: string[];
  jar_sizes: string[];
  rejection_reasons: string[];
  updated_at: string;
}
