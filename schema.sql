-- ROK ORDER initial database schema for Supabase
-- Run this in Supabase SQL Editor. Create users through Supabase Authentication first.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null check (role in ('boss','assistant')),
  created_at timestamptz not null default now()
);
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.permits (
  id uuid primary key default gen_random_uuid(),
  permit_no text not null unique,
  customer_id uuid references public.customers(id),
  product text not null,
  quantity_tons numeric(14,3) not null check(quantity_tons > 0),
  status text not null default 'pending' check(status in ('pending','signed_pending_approval','completed','rejected')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  customer_id uuid references public.customers(id),
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table if not exists public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  product text not null,
  expected_quantity numeric(14,3) not null check(expected_quantity > 0),
  actual_quantity numeric(14,3),
  supplier text,
  notes text,
  status text not null default 'pending' check(status in ('pending','accepted','discrepancy','rejected')),
  created_by uuid not null default auth.uid() references auth.users(id),
  verified_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create table if not exists public.customer_signatures (
  id uuid primary key default gen_random_uuid(),
  permit_id uuid not null references public.permits(id),
  signature_data text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  submitted_by uuid not null default auth.uid() references auth.users(id),
  reviewed_by uuid references auth.users(id),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns text language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() $$;

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.permits enable row level security;
alter table public.orders enable row level security;
alter table public.stock_receipts enable row level security;
alter table public.customer_signatures enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: users can read their own profile; Boss can read all profiles.
create policy "profile self or boss read" on public.profiles for select
using (id=auth.uid() or public.current_role()='boss');
create policy "boss manages profiles" on public.profiles for all
using (public.current_role()='boss') with check (public.current_role()='boss');

-- Business data: Boss full access; Assistant only the minimum operational access.
create policy "customer read" on public.customers for select
using (public.current_role() in ('boss','assistant'));
create policy "boss creates customers" on public.customers for insert
with check (public.current_role()='boss');
create policy "boss updates customers" on public.customers for update
using (public.current_role()='boss') with check (public.current_role()='boss');

create policy "permit read" on public.permits for select
using (public.current_role() in ('boss','assistant'));
create policy "boss manages permits" on public.permits for all
using (public.current_role()='boss') with check (public.current_role()='boss');

create policy "orders read" on public.orders for select
using (public.current_role()='boss');
create policy "boss manages orders" on public.orders for all
using (public.current_role()='boss') with check (public.current_role()='boss');

create policy "stock read" on public.stock_receipts for select
using (public.current_role() in ('boss','assistant'));
create policy "boss creates stock receipt" on public.stock_receipts for insert
with check (public.current_role()='boss');
create policy "assistant updates stock verification" on public.stock_receipts for update
using (public.current_role()='assistant' and status='pending')
with check (public.current_role()='assistant' and status in ('accepted','discrepancy'));
create policy "boss manages stock receipts" on public.stock_receipts for all
using (public.current_role()='boss') with check (public.current_role()='boss');

create policy "signature read" on public.customer_signatures for select
using (public.current_role()='boss');
create policy "assistant submits signature" on public.customer_signatures for insert
with check (public.current_role()='assistant' and submitted_by=auth.uid());
create policy "boss reviews signature" on public.customer_signatures for update
using (public.current_role()='boss') with check (public.current_role()='boss');

create policy "audit boss read" on public.audit_logs for select
using (public.current_role()='boss');
create policy "authenticated audit insert" on public.audit_logs for insert
with check (actor_id=auth.uid());

-- SECURITY NOTE: Do not expose service_role keys in the browser.
-- For production, signature approval and stock acceptance should be performed
-- through hardened database functions with stricter field-level validation.
