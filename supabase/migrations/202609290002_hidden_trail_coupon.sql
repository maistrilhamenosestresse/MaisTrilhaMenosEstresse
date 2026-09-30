begin;

alter table public.hidden_trail_campaigns
  add column if not exists discount_percent numeric(5,2) not null default 10
  check (discount_percent > 0 and discount_percent <= 100);

create or replace function public.redeem_hidden_trail_coupon(p_claim_code text, p_agenda_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_claim public.hidden_trail_claims%rowtype;
  v_campaign public.hidden_trail_campaigns%rowtype;
begin
  select * into v_claim from public.hidden_trail_claims
    where upper(claim_code) = upper(trim(p_claim_code)) for update;
  if v_claim.id is null then return jsonb_build_object('valid', false, 'reason', 'invalid'); end if;
  if v_claim.status = 'redeemed' then return jsonb_build_object('valid', false, 'reason', 'redeemed'); end if;
  if v_claim.status = 'cancelled' then return jsonb_build_object('valid', false, 'reason', 'cancelled'); end if;
  select * into v_campaign from public.hidden_trail_campaigns where id = v_claim.campaign_id;
  if v_campaign.id is null or not (v_campaign.agenda_id = any(p_agenda_ids)) then
    return jsonb_build_object('valid', false, 'reason', 'wrong_trail');
  end if;
  update public.hidden_trail_claims set status = 'redeemed', redeemed_at = now() where id = v_claim.id;
  return jsonb_build_object('valid', true, 'claimId', v_claim.id, 'agendaId', v_campaign.agenda_id, 'discountPercent', v_campaign.discount_percent);
end;
$$;

revoke all on function public.redeem_hidden_trail_coupon(text,uuid[]) from public, anon, authenticated;
grant execute on function public.redeem_hidden_trail_coupon(text,uuid[]) to service_role;

create or replace function public.release_hidden_trail_coupon(p_claim_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.hidden_trail_claims
  set status = 'found', redeemed_at = null
  where id = p_claim_id and status = 'redeemed';
$$;
revoke all on function public.release_hidden_trail_coupon(uuid) from public, anon, authenticated;
grant execute on function public.release_hidden_trail_coupon(uuid) to service_role;

commit;
