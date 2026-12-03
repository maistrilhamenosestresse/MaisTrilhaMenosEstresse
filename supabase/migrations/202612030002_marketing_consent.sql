create table if not exists public.marketing_preferences (
 client_id uuid primary key references public.clients(id) on delete cascade,
 whatsapp boolean not null default false, email boolean not null default false, personalized_ads boolean not null default false,
 version text not null, updated_at timestamptz not null default now()
);
alter table public.marketing_preferences enable row level security;
revoke all on public.marketing_preferences from public,anon,authenticated;
grant select,insert,update on public.marketing_preferences to service_role;
create table if not exists public.marketing_consent_events (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients(id) on delete cascade,
 whatsapp boolean not null, email boolean not null, personalized_ads boolean not null, version text not null,
 source text not null, occurred_at timestamptz not null default now()
);
alter table public.marketing_consent_events enable row level security;
revoke all on public.marketing_consent_events from public,anon,authenticated;
grant select,insert on public.marketing_consent_events to service_role;
create or replace function public.save_marketing_preferences(p_client uuid,p_whatsapp boolean,p_email boolean,p_ads boolean,p_version text,p_source text) returns void language plpgsql security definer set search_path=public as $fn$
declare v_now timestamptz:=now(); v_adult boolean;
begin
 select birth_date<=current_date-interval '18 years' into v_adult from public.clients where id=p_client;
 if not found then raise exception 'client not found'; end if;
 if v_adult is distinct from true then p_whatsapp:=false; p_email:=false; p_ads:=false; end if;
 if p_version <> '2026.12.03' or p_source not in ('registration','dependent_invite','profile') then raise exception 'invalid consent source'; end if;
 insert into public.marketing_preferences(client_id,whatsapp,email,personalized_ads,version,updated_at) values(p_client,p_whatsapp,p_email,p_ads,p_version,v_now) on conflict(client_id) do update set whatsapp=excluded.whatsapp,email=excluded.email,personalized_ads=excluded.personalized_ads,version=excluded.version,updated_at=excluded.updated_at;
 insert into public.marketing_consent_events(client_id,whatsapp,email,personalized_ads,version,source,occurred_at) values(p_client,p_whatsapp,p_email,p_ads,p_version,p_source,v_now);
 insert into public.iva_commercial_consents(client_id,whatsapp_marketing,source,evidence_id,consented_at,revoked_at,updated_at) values(p_client,p_whatsapp,p_source,'marketing:'||p_version||':'||p_client::text,case when p_whatsapp then v_now end,case when not p_whatsapp then v_now end,v_now) on conflict(client_id) do update set whatsapp_marketing=excluded.whatsapp_marketing,source=excluded.source,evidence_id=excluded.evidence_id,consented_at=excluded.consented_at,revoked_at=excluded.revoked_at,updated_at=excluded.updated_at;
end $fn$;
revoke all on function public.save_marketing_preferences(uuid,boolean,boolean,boolean,text,text) from public,anon,authenticated;
grant execute on function public.save_marketing_preferences(uuid,boolean,boolean,boolean,text,text) to service_role;
