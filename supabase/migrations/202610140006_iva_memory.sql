-- Memórias explícitas; nenhuma extração automática de conversas.
create table if not exists public.iva_memory_consents (
  client_id uuid primary key references public.clients(id) on delete cascade,
  preferences boolean not null default false,
  service_history boolean not null default false,
  commercial boolean not null default false,
  granted_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.iva_memories (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  scope text not null check (scope in ('individual','group')),
  group_jid text,
  category text not null check (category in ('preference','service','commercial')),
  memory_key text not null,
  value_encrypted text not null,
  source text not null check (source in ('declared','service_event','purchase_event')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope='individual' and group_jid is null) or (scope='group' and group_jid is not null)),
  unique nulls not distinct (client_id,scope,group_jid,category,memory_key)
);
create index if not exists iva_memories_client_idx on public.iva_memories(client_id,scope,category);
alter table public.iva_memory_consents enable row level security;
alter table public.iva_memories enable row level security;
revoke all on public.iva_memory_consents, public.iva_memories from anon, authenticated;
