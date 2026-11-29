create table if not exists public.iva_admin_identities (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text unique,
  whatsapp_jid text unique,
  whatsapp_lid text unique,
  display_name text,
  role text not null check (role in ('owner', 'operational', 'finance', 'support')),
  active boolean not null default true,
  step_up_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone_e164 is not null or whatsapp_jid is not null or whatsapp_lid is not null)
);
create index if not exists iva_admin_identities_active_idx on public.iva_admin_identities (active, role);
alter table public.iva_admin_identities enable row level security;
revoke all on public.iva_admin_identities from anon, authenticated;
notify pgrst, 'reload schema';
