-- Fila única dos modelos oficiais da Nivi (WhatsApp Cloud API).
-- Os gatilhos só registram o evento (sem dados pessoais); o texto é montado e
-- conferido no momento do envio por src/lib/server/nivi-templates/outbox.ts.
begin;

alter table public.agendas add column if not exists departure_time time;

create table if not exists public.nivi_template_outbox (
 id uuid primary key default gen_random_uuid(),
 dedupe_key text not null unique check (char_length(dedupe_key) between 3 and 200),
 template text not null check (template ~ '^nivi_[a-z_]{3,60}$'),
 client_id uuid references public.clients(id) on delete cascade,
 recipient text check (recipient is null or recipient ~ '^55[1-9][0-9]{9,10}$'),
 agenda_id uuid references public.agendas(id) on delete cascade,
 reserva_id uuid references public.reservas(id) on delete cascade,
 expect_status text,
 vars jsonb not null default '{}'::jsonb check (jsonb_typeof(vars) = 'object' and pg_column_size(vars) < 8000),
 source text not null default 'system' check (source in ('system','schedule','admin','admin_broadcast')),
 created_by uuid,
 state text not null default 'pending' check (state in ('pending','sending','accepted','retry','rejected','skipped','uncertain')),
 attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(),
 claimed_at timestamptz,
 sent_at timestamptz,
 provider_id text,
 error_code text,
 created_at timestamptz not null default now(),
 check (client_id is not null or recipient is not null)
);
alter table public.nivi_template_outbox enable row level security;
revoke all on public.nivi_template_outbox from public, anon, authenticated;
grant select, insert, update on public.nivi_template_outbox to service_role;
create index if not exists nivi_template_outbox_due on public.nivi_template_outbox(next_attempt_at) where state in ('pending','retry');
create index if not exists nivi_template_outbox_recent on public.nivi_template_outbox(created_at desc);

create or replace function public.nivi_enqueue_template(
 p_key text, p_template text, p_client uuid, p_agenda uuid default null, p_reserva uuid default null,
 p_vars jsonb default '{}'::jsonb, p_delay interval default '0 seconds', p_expect_status text default null,
 p_recipient text default null, p_source text default 'system', p_actor uuid default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
 if p_client is null and p_recipient is null then return false; end if;
 insert into public.nivi_template_outbox(dedupe_key,template,client_id,recipient,agenda_id,reserva_id,vars,next_attempt_at,expect_status,source,created_by)
 values (p_key,p_template,p_client,p_recipient,p_agenda,p_reserva,coalesce(p_vars,'{}'::jsonb),now()+coalesce(p_delay,'0 seconds'),p_expect_status,p_source,p_actor)
 on conflict (dedupe_key) do nothing;
 get diagnostics v_count = row_count;
 return v_count > 0;
end $$;
revoke all on function public.nivi_enqueue_template(text,text,uuid,uuid,uuid,jsonb,interval,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.nivi_enqueue_template(text,text,uuid,uuid,uuid,jsonb,interval,text,text,text,uuid) to service_role;

create or replace function public.nivi_claim_template_outbox(p_limit integer)
returns setof public.nivi_template_outbox language plpgsql security definer set search_path = public as $$
begin
 -- Envio interrompido há mais de 10 min: não reenviar às cegas.
 update public.nivi_template_outbox set state='uncertain', error_code='claim_interrupted'
  where state='sending' and claimed_at < now() - interval '10 minutes';
 return query
 update public.nivi_template_outbox o set state='sending', attempts=o.attempts+1, claimed_at=now()
  where o.id in (select id from public.nivi_template_outbox
                 where state in ('pending','retry') and next_attempt_at <= now() and attempts < 6
                 order by next_attempt_at limit least(greatest(p_limit,1),100)
                 for update skip locked)
 returning o.*;
end $$;
revoke all on function public.nivi_claim_template_outbox(integer) from public, anon, authenticated;
grant execute on function public.nivi_claim_template_outbox(integer) to service_role;

-- Reservas -------------------------------------------------------------------
create or replace function public.nivi_reservas_templates() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_payer uuid; v_old text;
begin
 v_old := case when tg_op = 'INSERT' then null else old.status_pagamento end;
 if v_old is not distinct from new.status_pagamento then return new; end if;
 v_payer := coalesce(new.checkout_owner_id, new.client_id);

 if new.status_pagamento = 'pendente' and tg_op = 'INSERT' then
  -- Espera 30 min: se o pagamento cair antes, só vai a confirmação.
  perform public.nivi_enqueue_template('reserva_criada:'||new.id,'nivi_reserva_criada',new.client_id,new.agenda_id,new.id,'{}',interval '30 minutes','pendente');
 elsif new.status_pagamento = 'pago' then
  if coalesce(new.valor_pago,0) > 0 then
   perform public.nivi_enqueue_template('pagamento:'||coalesce(new.checkout_batch_id,new.id),'nivi_pagamento_confirmado',v_payer,new.agenda_id,new.id,
     jsonb_build_object('batch',new.checkout_batch_id),interval '1 minute','pago');
  end if;
  if new.client_id is distinct from v_payer or coalesce(new.valor_pago,0) <= 0 then
   perform public.nivi_enqueue_template('reserva_confirmada:'||new.id,'nivi_reserva_confirmada',new.client_id,new.agenda_id,new.id,'{}',interval '1 minute','pago');
  end if;
 elsif new.status_pagamento = 'cancelado' and v_old = 'pago' then
  perform public.nivi_enqueue_template('reserva_cancelada:'||new.id,'nivi_reserva_cancelada',new.client_id,new.agenda_id,new.id,'{}',interval '1 minute','cancelado');
 elsif new.status_pagamento = 'expirado' and v_old = 'pendente' then
  perform public.nivi_enqueue_template('reserva_expirada:'||new.id,'nivi_reserva_expirada',v_payer,new.agenda_id,new.id,'{}',interval '1 minute','expirado');
 elsif new.status_pagamento = 'estornado' then
  perform public.nivi_enqueue_template('reembolso:'||new.id,'nivi_reembolso_concluido',v_payer,new.agenda_id,new.id,
    jsonb_build_object('valor_reais',coalesce(new.valor_pago,0)),interval '1 minute','estornado');
 end if;
 return new;
exception when others then
 -- Notificação nunca pode impedir a gravação da reserva.
 raise warning 'nivi_reservas_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_reservas_templates on public.reservas;
create trigger nivi_reservas_templates after insert or update of status_pagamento on public.reservas
 for each row execute function public.nivi_reservas_templates();

-- Cadastro -------------------------------------------------------------------
create or replace function public.nivi_clients_templates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 if tg_op = 'INSERT' then
  perform public.nivi_enqueue_template('boas_vindas:'||new.id,'nivi_boas_vindas',new.id,null,null,'{}',interval '2 minutes');
 elsif new.phone is distinct from old.phone or new.email is distinct from old.email then
  perform public.nivi_enqueue_template('cadastro:'||new.id||':'||(extract(epoch from now())::bigint/3600),'nivi_atualizacao_cadastral',new.id,null,null,'{}',interval '2 minutes');
 end if;
 return new;
exception when others then
 raise warning 'nivi_clients_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_clients_templates on public.clients;
create trigger nivi_clients_templates after insert or update of phone, email on public.clients
 for each row execute function public.nivi_clients_templates();

-- Pontos (modelo de marketing: só sai com consentimento) ---------------------
create or replace function public.nivi_points_templates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 if new.points > 0 then
  perform public.nivi_enqueue_template('pontos:'||new.id,'nivi_pontos_creditados',new.client_id,null,null,
    jsonb_build_object('pontos',new.points::text,'referencia',left(new.description,120)),interval '2 minutes');
 end if;
 return new;
exception when others then
 raise warning 'nivi_points_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_points_templates on public.points_transactions;
create trigger nivi_points_templates after insert on public.points_transactions
 for each row execute function public.nivi_points_templates();

-- Corrida --------------------------------------------------------------------
create or replace function public.nivi_corrida_templates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 perform public.nivi_enqueue_template('corrida_inscricao:'||new.id,'nivi_corrida_inscricao',null,null,null,
   jsonb_build_object('nome',split_part(trim(new.name),' ',1)),interval '1 minute',null,new.phone_e164);
 return new;
exception when others then
 raise warning 'nivi_corrida_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_corrida_templates on public.corrida_competitors;
create trigger nivi_corrida_templates after insert on public.corrida_competitors
 for each row execute function public.nivi_corrida_templates();

-- Parcelamentos --------------------------------------------------------------
create or replace function public.nivi_recurring_plan_templates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 perform public.nivi_enqueue_template('parcelamento:'||new.id,'nivi_parcelamento_criado',new.client_id,null,null,
   jsonb_build_object('plano',new.title,'parcelas',new.installment_count::text,'primeiro_vencimento',to_char(new.first_due,'DD/MM/YYYY')),interval '2 minutes');
 return new;
exception when others then
 raise warning 'nivi_recurring_plan_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_recurring_plan_templates on public.nivi_recurring_plans_test;
create trigger nivi_recurring_plan_templates after insert on public.nivi_recurring_plans_test
 for each row execute function public.nivi_recurring_plan_templates();

create or replace function public.nivi_recurring_installment_templates() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record; v_open integer;
begin
 if new.status <> 'paid' or old.status = 'paid' then return new; end if;
 select id, client_id, title, installment_count into p from public.nivi_recurring_plans_test where id = new.plan_id;
 if not found then return new; end if;
 select count(*) into v_open from public.nivi_recurring_installments_test where plan_id = new.plan_id and status <> 'paid' and id <> new.id;
 if v_open = 0 then
  perform public.nivi_enqueue_template('quitacao:'||p.id,'nivi_quitacao_confirmada',p.client_id,null,null,
    jsonb_build_object('plano',p.title),interval '2 minutes');
 else
  perform public.nivi_enqueue_template('parcela_paga:'||new.id,'nivi_parcela_paga',p.client_id,null,null,
    jsonb_build_object('parcela',new.number||'/'||p.installment_count,'plano',p.title,'valor_cents',new.amount_cents),interval '2 minutes');
 end if;
 return new;
exception when others then
 raise warning 'nivi_recurring_installment_templates: %', sqlerrm;
 return new;
end $$;
drop trigger if exists nivi_recurring_installment_templates on public.nivi_recurring_installments_test;
create trigger nivi_recurring_installment_templates after update of status on public.nivi_recurring_installments_test
 for each row execute function public.nivi_recurring_installment_templates();

commit;
