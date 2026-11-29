begin;
create or replace function public.corrida_sync_referral_sales(p_payment text default null)
returns integer language plpgsql security definer set search_path=public as $$
declare v_count integer;
begin
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select distinct on (coalesce(r.checkout_batch_id,r.id),r.agenda_id)
 i.competitor_id,'referral_purchase','ref-sale:'||coalesce(r.checkout_batch_id,r.id)::text||':'||r.agenda_id::text,10,
 jsonb_build_object('reservation_id',r.id,'invite_id',i.id,'agenda_id',r.agenda_id,'checkout_batch_id',r.checkout_batch_id),e.occurred_at
 from public.corrida_invites i
 join public.corrida_competitors c on c.id=i.invitee_competitor_id and c.client_id is not null and c.terms_accepted_at is not null
 join public.corrida_competitors ref on ref.id=i.competitor_id and ref.terms_accepted_at is not null and ref.client_id is distinct from c.client_id
 join public.reservas r on coalesce(r.checkout_owner_id,r.client_id)=c.client_id and r.status_pagamento='pago' and r.created_at>=i.created_at
 join public.ai_operational_events e on e.source='checkout' and e.event_type='purchase.completed' and e.external_id is not null and e.metadata->'reservationIds' ? r.id::text
 where i.status='confirmed' and e.occurred_at>=i.created_at and (p_payment is null or e.external_id=p_payment)
 and not exists(select 1 from public.corrida_score_events old where old.source_key='ref-sale:'||r.id::text)
 order by coalesce(r.checkout_batch_id,r.id),r.agenda_id,e.occurred_at,r.id
 on conflict(source_key) do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end $$;
create or replace function public.corrida_referral_purchase_summary(p_competitor_id uuid)
returns integer language sql stable security definer set search_path=public as $$
 select count(*)::integer from public.corrida_score_events where competitor_id=p_competitor_id and event_kind='referral_purchase';
$$;
revoke all on function public.corrida_sync_referral_sales(text),public.corrida_referral_purchase_summary(uuid) from public,anon,authenticated;
grant execute on function public.corrida_sync_referral_sales(text),public.corrida_referral_purchase_summary(uuid) to service_role;
select public.corrida_sync_referral_sales(null);
notify pgrst,'reload schema';
commit;