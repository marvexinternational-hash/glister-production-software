-- =============================================================================
-- GLISTER FOOD COMPANY - Production & Rejection Management System
-- Initial PostgreSQL Schema for Supabase
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid() (available by default in Supabase)
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Helper trigger function for updated_at
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. User Profiles (extends auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'manager' check (role in ('admin', 'manager', 'operator')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

alter table public.profiles enable row level security;

create policy "Authenticated users can view profiles"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) is not null);

create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- -----------------------------------------------------------------------------
-- 2. Production Lots (Central linking entity: GL-001, GL-002, ...)
-- -----------------------------------------------------------------------------
create table if not exists public.production_lots (
  id uuid primary key default gen_random_uuid(),
  lot_number text not null unique,
  production_date date not null default current_date,
  product_name text not null default '',
  flavour text not null default '',
  product_size text not null default '',
  status text not null default 'Planned' check (status in ('Planned', 'In Progress', 'Completed')),
  remarks text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_production_lots_date on public.production_lots (production_date desc);
create index if not exists idx_production_lots_status on public.production_lots (status);
create index if not exists idx_production_lots_product on public.production_lots (product_name, flavour);

create trigger trg_production_lots_updated_at
  before update on public.production_lots
  for each row execute function public.handle_updated_at();

alter table public.production_lots enable row level security;

create policy "Authenticated users can read production_lots"
  on public.production_lots for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert production_lots"
  on public.production_lots for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update production_lots"
  on public.production_lots for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete production_lots"
  on public.production_lots for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 3. Raw Material Lots (Multiple supplier lots can link to ONE production lot)
-- -----------------------------------------------------------------------------
create table if not exists public.raw_material_lots (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  supplier_name text not null,
  supplier_lot_number text not null,
  peanut_type text not null default '',
  received_quantity_kg numeric(12, 3) not null check (received_quantity_kg >= 0),
  remarks text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_raw_material_lots_prod_lot on public.raw_material_lots (production_lot_id);
create index if not exists idx_raw_material_lots_supplier on public.raw_material_lots (supplier_name, supplier_lot_number);

create trigger trg_raw_material_lots_updated_at
  before update on public.raw_material_lots
  for each row execute function public.handle_updated_at();

alter table public.raw_material_lots enable row level security;

create policy "Authenticated users can read raw_material_lots"
  on public.raw_material_lots for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert raw_material_lots"
  on public.raw_material_lots for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update raw_material_lots"
  on public.raw_material_lots for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete raw_material_lots"
  on public.raw_material_lots for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 4. Roasting Records
-- -----------------------------------------------------------------------------
create table if not exists public.roasting_records (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  name text not null default '',
  batch_number text not null default '',
  record_date date not null default current_date,
  peanut_qty_net_kg numeric(12, 3) check (peanut_qty_net_kg is null or peanut_qty_net_kg >= 0),
  peanut_qty_gross_kg numeric(12, 3) check (peanut_qty_gross_kg is null or peanut_qty_gross_kg >= 0),
  document_number text not null default '',
  start_time time,
  stop_time time,
  operator_name text not null default '',
  -- Section 1: Raw Peanut Inward & Sortex-1
  raw_peanut_bags_inward numeric(12, 2) check (raw_peanut_bags_inward is null or raw_peanut_bags_inward >= 0),
  raw_peanut_moisture_pct numeric(5, 2) check (raw_peanut_moisture_pct is null or (raw_peanut_moisture_pct >= 0 and raw_peanut_moisture_pct <= 100)),
  destoner_waste_kg numeric(12, 3) check (destoner_waste_kg is null or destoner_waste_kg >= 0),
  sortex_1_waste_kg numeric(12, 3) check (sortex_1_waste_kg is null or sortex_1_waste_kg >= 0),
  manual_sorting_belt_1_waste_kg numeric(12, 3) check (manual_sorting_belt_1_waste_kg is null or manual_sorting_belt_1_waste_kg >= 0),
  -- Section 2: Roasting
  batches_roasted_count integer check (batches_roasted_count is null or batches_roasted_count >= 0),
  per_batch_kg numeric(12, 3) check (per_batch_kg is null or per_batch_kg >= 0),
  roasting_temperature numeric(6, 2),
  roasted_peanut_moisture_pct numeric(5, 2) check (roasted_peanut_moisture_pct is null or (roasted_peanut_moisture_pct >= 0 and roasted_peanut_moisture_pct <= 100)),
  -- Section 3: Blancher
  blancher_waste_kg numeric(12, 3) check (blancher_waste_kg is null or blancher_waste_kg >= 0),
  hearts_waste_kg numeric(12, 3) check (hearts_waste_kg is null or hearts_waste_kg >= 0),
  -- Summary / stored aggregates (also computed live in app from batches)
  total_peanut_qty_kg numeric(12, 3) not null default 0,
  total_roasted_production_kg numeric(12, 3) check (total_roasted_production_kg is null or total_roasted_production_kg >= 0),
  total_duration_minutes integer not null default 0,
  avg_raw_moisture numeric(6, 2),
  avg_roasted_moisture numeric(6, 2),
  wastage_kg numeric(12, 3) check (wastage_kg is null or wastage_kg >= 0),
  remark_wastage text not null default '',
  operator_sign text not null default '',
  production_in_charge text not null default '',
  production_manager text not null default '',
  is_draft boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_roasting_records_prod_lot on public.roasting_records (production_lot_id);
create index if not exists idx_roasting_records_date on public.roasting_records (record_date desc);

create trigger trg_roasting_records_updated_at
  before update on public.roasting_records
  for each row execute function public.handle_updated_at();

alter table public.roasting_records enable row level security;

create policy "Authenticated users can read roasting_records"
  on public.roasting_records for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert roasting_records"
  on public.roasting_records for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update roasting_records"
  on public.roasting_records for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete roasting_records"
  on public.roasting_records for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 5. Roasting Batches (Up to 27 batches per roasting record)
-- -----------------------------------------------------------------------------
create table if not exists public.roasting_batches (
  id uuid primary key default gen_random_uuid(),
  roasting_record_id uuid not null references public.roasting_records (id) on delete cascade,
  raw_material_lot_id uuid references public.raw_material_lots (id) on delete set null,
  serial_number integer not null check (serial_number >= 1 and serial_number <= 27),
  peanut_quantity_kg numeric(12, 3) check (peanut_quantity_kg is null or peanut_quantity_kg >= 0),
  temperature numeric(6, 2),
  time_in time,
  time_out time,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  raw_moisture_pct numeric(5, 2) check (raw_moisture_pct is null or (raw_moisture_pct >= 0 and raw_moisture_pct <= 100)),
  roasted_moisture_pct numeric(5, 2) check (roasted_moisture_pct is null or (roasted_moisture_pct >= 0 and roasted_moisture_pct <= 100)),
  peanut_type_batch text not null default '',
  created_at timestamptz not null default now(),
  unique (roasting_record_id, serial_number)
);

create index if not exists idx_roasting_batches_record on public.roasting_batches (roasting_record_id);
create index if not exists idx_roasting_batches_rm_lot on public.roasting_batches (raw_material_lot_id);

alter table public.roasting_batches enable row level security;

create policy "Authenticated users can read roasting_batches"
  on public.roasting_batches for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert roasting_batches"
  on public.roasting_batches for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update roasting_batches"
  on public.roasting_batches for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete roasting_batches"
  on public.roasting_batches for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 6. Butter Records
-- -----------------------------------------------------------------------------
create table if not exists public.butter_records (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  name text not null default '',
  batch_number text not null default '',
  record_date date not null default current_date,
  butter_qty_net_kg numeric(12, 3) check (butter_qty_net_kg is null or butter_qty_net_kg >= 0),
  butter_qty_gross_kg numeric(12, 3) check (butter_qty_gross_kg is null or butter_qty_gross_kg >= 0),
  document_number text not null default '',
  start_time time,
  stop_time time,
  operator_name text not null default '',
  -- Section 1: Sortex-2
  sortex_2_waste_kg numeric(12, 3) check (sortex_2_waste_kg is null or sortex_2_waste_kg >= 0),
  manual_sorting_belt_2_waste_kg numeric(12, 3) check (manual_sorting_belt_2_waste_kg is null or manual_sorting_belt_2_waste_kg >= 0),
  -- Section 2: Butter
  batches_butter_count integer check (batches_butter_count is null or batches_butter_count >= 0),
  per_batch_peanut_kg numeric(12, 3) check (per_batch_peanut_kg is null or per_batch_peanut_kg >= 0),
  per_batch_crunchy_kg numeric(12, 3) check (per_batch_crunchy_kg is null or per_batch_crunchy_kg >= 0),
  per_batch_sugar_kg numeric(12, 3) check (per_batch_sugar_kg is null or per_batch_sugar_kg >= 0),
  per_batch_salt_kg numeric(12, 3) check (per_batch_salt_kg is null or per_batch_salt_kg >= 0),
  per_batch_dmg_kg numeric(12, 3) check (per_batch_dmg_kg is null or per_batch_dmg_kg >= 0),
  per_batch_soya_kg numeric(12, 3) check (per_batch_soya_kg is null or per_batch_soya_kg >= 0),
  per_batch_ps_kg numeric(12, 3) check (per_batch_ps_kg is null or per_batch_ps_kg >= 0),
  total_weight_per_batch_kg numeric(12, 3) not null default 0,
  -- Summary totals
  total_peanut_kg numeric(12, 3) not null default 0,
  total_crunch_kg numeric(12, 3) not null default 0,
  total_sugar_kg numeric(12, 3) not null default 0,
  total_salt_kg numeric(12, 3) not null default 0,
  total_dmg_kg numeric(12, 3) not null default 0,
  total_soya_kg numeric(12, 3) not null default 0,
  total_ps_kg numeric(12, 3) not null default 0,
  total_butter_production_kg numeric(12, 3) not null default 0,
  wastage_kg numeric(12, 3) check (wastage_kg is null or wastage_kg >= 0),
  remark_wastage text not null default '',
  operator_sign text not null default '',
  production_in_charge text not null default '',
  production_manager text not null default '',
  is_draft boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_butter_records_prod_lot on public.butter_records (production_lot_id);
create index if not exists idx_butter_records_date on public.butter_records (record_date desc);

create trigger trg_butter_records_updated_at
  before update on public.butter_records
  for each row execute function public.handle_updated_at();

alter table public.butter_records enable row level security;

create policy "Authenticated users can read butter_records"
  on public.butter_records for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert butter_records"
  on public.butter_records for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update butter_records"
  on public.butter_records for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete butter_records"
  on public.butter_records for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 7. Butter Batches (Up to 15 batches per butter record)
-- -----------------------------------------------------------------------------
create table if not exists public.butter_batches (
  id uuid primary key default gen_random_uuid(),
  butter_record_id uuid not null references public.butter_records (id) on delete cascade,
  serial_number integer not null check (serial_number >= 1 and serial_number <= 15),
  peanut_kg numeric(12, 3) check (peanut_kg is null or peanut_kg >= 0),
  crunch_kg numeric(12, 3) check (crunch_kg is null or crunch_kg >= 0),
  sugar_kg numeric(12, 3) check (sugar_kg is null or sugar_kg >= 0),
  salt_kg numeric(12, 3) check (salt_kg is null or salt_kg >= 0),
  dmg_kg numeric(12, 3) check (dmg_kg is null or dmg_kg >= 0),
  soya_kg numeric(12, 3) check (soya_kg is null or soya_kg >= 0),
  ps_kg numeric(12, 3) check (ps_kg is null or ps_kg >= 0),
  total_weight_kg numeric(12, 3) not null default 0,
  time_in time,
  time_out time,
  primary_temp numeric(6, 2),
  heat_in_temp numeric(6, 2),
  heat_out_temp numeric(6, 2),
  created_at timestamptz not null default now(),
  unique (butter_record_id, serial_number)
);

create index if not exists idx_butter_batches_record on public.butter_batches (butter_record_id);

alter table public.butter_batches enable row level security;

create policy "Authenticated users can read butter_batches"
  on public.butter_batches for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert butter_batches"
  on public.butter_batches for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update butter_batches"
  on public.butter_batches for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete butter_batches"
  on public.butter_batches for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 8. Filling Records
-- -----------------------------------------------------------------------------
create table if not exists public.filling_records (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  raw_material_lot_id uuid references public.raw_material_lots (id) on delete set null,
  record_date date not null default current_date,
  peanut_supplier_lot_number text not null default '',
  operator_name text not null default '',
  flavour text not null default '',
  start_time time,
  stop_time time,
  item_name text not null default '',
  jar_size text not null default '',
  -- Packing Material Details
  jar_type text not null default '',
  cap_type text not null default '',
  color text not null default '',
  jar_quantity integer check (jar_quantity is null or jar_quantity >= 0),
  cap_quantity integer check (cap_quantity is null or cap_quantity >= 0),
  wad_quantity integer check (wad_quantity is null or wad_quantity >= 0),
  -- Weight Verification
  underweight numeric(12, 3),
  overweight numeric(12, 3),
  -- Temperature Details
  cold_temp_in numeric(6, 2),
  cold_temp_out numeric(6, 2),
  -- 6 Filling Machine Heads
  head_1_weight numeric(10, 3),
  head_2_weight numeric(10, 3),
  head_3_weight numeric(10, 3),
  head_4_weight numeric(10, 3),
  head_5_weight numeric(10, 3),
  head_6_weight numeric(10, 3),
  filling_temp numeric(6, 2),
  uv_light_status text not null default 'ON' check (uv_light_status in ('ON', 'OFF')),
  sealing_status text not null default 'ON' check (sealing_status in ('ON', 'OFF')),
  -- Rejection / Production Details
  total_jar_rejection_pcs integer check (total_jar_rejection_pcs is null or total_jar_rejection_pcs >= 0),
  total_cap_rejection_pcs integer check (total_cap_rejection_pcs is null or total_cap_rejection_pcs >= 0),
  total_wad_rejection_pcs integer check (total_wad_rejection_pcs is null or total_wad_rejection_pcs >= 0),
  total_butter_rejection_kg numeric(12, 3) check (total_butter_rejection_kg is null or total_butter_rejection_kg >= 0),
  -- Additional Details
  total_production_kg numeric(12, 3) check (total_production_kg is null or total_production_kg >= 0),
  machine_downtime_minutes integer check (machine_downtime_minutes is null or machine_downtime_minutes >= 0),
  actual_running_minutes integer check (actual_running_minutes is null or actual_running_minutes >= 0),
  remarks text not null default '',
  operator_sign text not null default '',
  production_manager text not null default '',
  qc_in_charge text not null default '',
  is_draft boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_filling_records_prod_lot on public.filling_records (production_lot_id);
create index if not exists idx_filling_records_date on public.filling_records (record_date desc);

create trigger trg_filling_records_updated_at
  before update on public.filling_records
  for each row execute function public.handle_updated_at();

alter table public.filling_records enable row level security;

create policy "Authenticated users can read filling_records"
  on public.filling_records for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert filling_records"
  on public.filling_records for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update filling_records"
  on public.filling_records for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete filling_records"
  on public.filling_records for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 8b. Labeling Records
-- -----------------------------------------------------------------------------
create table if not exists public.labeling_records (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  record_date date not null default current_date,
  operator_name text not null default '',
  item_name text not null default '',
  flavour text not null default '',
  jar_size text not null default '',
  label_batch_no text not null default '',
  total_labeled_jars integer check (total_labeled_jars is null or total_labeled_jars >= 0),
  rejection_pcs integer check (rejection_pcs is null or rejection_pcs >= 0),
  remarks text not null default '',
  is_draft boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_labeling_records_prod_lot on public.labeling_records (production_lot_id);
create index if not exists idx_labeling_records_date on public.labeling_records (record_date desc);

create trigger trg_labeling_records_updated_at
  before update on public.labeling_records
  for each row execute function public.handle_updated_at();

alter table public.labeling_records enable row level security;

create policy "Authenticated users can read labeling_records"
  on public.labeling_records for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert labeling_records"
  on public.labeling_records for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update labeling_records"
  on public.labeling_records for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete labeling_records"
  on public.labeling_records for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 9. Rejection Records
-- -----------------------------------------------------------------------------
create table if not exists public.rejection_records (
  id uuid primary key default gen_random_uuid(),
  production_lot_id uuid not null references public.production_lots (id) on delete cascade,
  record_date date not null default current_date,
  product_name text not null default '',
  flavour text not null default '',
  section text not null check (section in ('Roasting', 'Butter', 'Filling')),
  rejected_item text not null,
  rejection_quantity numeric(12, 3) not null check (rejection_quantity > 0),
  unit text not null check (unit in ('KG', 'PCS')),
  rejection_reason text not null,
  remarks text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rejection_records_prod_lot on public.rejection_records (production_lot_id);
create index if not exists idx_rejection_records_date on public.rejection_records (record_date desc);
create index if not exists idx_rejection_records_section on public.rejection_records (section);

create trigger trg_rejection_records_updated_at
  before update on public.rejection_records
  for each row execute function public.handle_updated_at();

alter table public.rejection_records enable row level security;

create policy "Authenticated users can read rejection_records"
  on public.rejection_records for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert rejection_records"
  on public.rejection_records for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can update rejection_records"
  on public.rejection_records for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "Authenticated users can delete rejection_records"
  on public.rejection_records for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 10. Edit History / Audit Log
-- -----------------------------------------------------------------------------
create table if not exists public.record_audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  production_lot_id uuid references public.production_lots (id) on delete set null,
  action text not null check (action in ('CREATE', 'UPDATE', 'DELETE')),
  summary text not null default '',
  changed_by uuid references auth.users (id) on delete set null,
  changed_by_email text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_lot on public.record_audit_logs (production_lot_id, created_at desc);
create index if not exists idx_audit_logs_record on public.record_audit_logs (table_name, record_id);

alter table public.record_audit_logs enable row level security;

create policy "Authenticated users can read audit logs"
  on public.record_audit_logs for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can insert audit logs"
  on public.record_audit_logs for insert to authenticated
  with check ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 11. Company Settings & Dropdown Presets
-- -----------------------------------------------------------------------------
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'GLISTER',
  product_names text[] not null default array['Peanut Butter'],
  flavours text[] not null default array['Classic Creamy', 'Crunchy', 'Unsweetened', 'Chocolate'],
  jar_sizes text[] not null default array['200g', '340g', '510g', '1kg'],
  rejection_reasons text[] not null default array['Damaged Jar', 'Cap Defect', 'Wad Missing/Damaged', 'Burnt/Over-roasted', 'Underweight', 'Overweight', 'Sealing Failure', 'Spillage', 'Foreign Particle'],
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

alter table public.app_settings enable row level security;

create policy "Authenticated users can read app_settings"
  on public.app_settings for select to authenticated
  using ((select auth.uid()) is not null);

create policy "Authenticated users can update app_settings"
  on public.app_settings for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- Data API Grants (least privilege: no anon access to factory records)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.profiles,
  public.production_lots,
  public.raw_material_lots,
  public.roasting_records,
  public.roasting_batches,
  public.butter_records,
  public.butter_batches,
  public.filling_records,
  public.labeling_records,
  public.rejection_records,
  public.record_audit_logs,
  public.app_settings
to authenticated;
