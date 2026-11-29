-- Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira.

begin;

-- O histórico do antigo provedor permanece nas tabelas financeiras e nos
-- backups. Novos pagamentos usam somente InfinitePay ou benefícios internos.

create or replace function public.award_points_from_provider(
  p_client_id uuid,
  p_payment_id text,
  p_points integer,
  p_description text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  summary jsonb;
  award_rate numeric(8,4);
  awarded_points integer;
  decision_id uuid;
  inserted_id uuid;
begin
  if p_points <= 0 then return false; end if;
  summary := public.get_loyalty_financial_summary();
  award_rate := coalesce((summary->>'current_award_rate')::numeric, 0);
  awarded_points := greatest(floor(p_points * award_rate)::integer, 0);

  insert into public.loyalty_award_decisions (
    client_id, provider_payment_id, description, paid_amount,
    awarded_points, award_rate, financial_snapshot
  ) values (
    p_client_id, p_payment_id, p_description, p_points,
    awarded_points, award_rate, summary
  )
  on conflict (provider_payment_id, description) do nothing
  returning id into decision_id;

  if decision_id is null or awarded_points <= 0 then return false; end if;

  insert into public.points_transactions (
    client_id, points, description, provider_payment_id
  ) values (
    p_client_id, awarded_points, p_description, p_payment_id
  )
  on conflict (provider_payment_id, description) do nothing
  returning id into inserted_id;

  if inserted_id is null then return false; end if;
  update public.clients
  set pontos = coalesce(pontos, 0) + awarded_points
  where id = p_client_id;
  return true;
end;
$$;

create or replace function public.finalize_store_order_from_provider(
  p_order_id uuid,
  p_payment_id text,
  p_paid_amount numeric
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.pedidos_loja%rowtype;
begin
  select * into v_order
  from public.pedidos_loja
  where id = p_order_id
  for update;

  if v_order.id is null then raise exception 'Pedido não encontrado'; end if;
  if v_order.status_pagamento = 'pago' then return false; end if;
  if p_paid_amount + 0.01 < (
    v_order.valor_total - v_order.saldo_usado - v_order.points_discount_value
  ) then
    raise exception 'Valor recebido abaixo do total do pedido';
  end if;

  update public.pedidos_loja
  set status_pagamento = 'pago',
      payment_id = p_payment_id,
      metodo_pagamento = 'INFINITEPAY',
      updated_at = now()
  where id = p_order_id;

  perform public.award_points_from_provider(
    v_order.client_id,
    p_payment_id,
    floor(p_paid_amount)::integer,
    'Compra na loja'
  );
  return true;
end;
$$;

revoke all on function public.award_points_from_provider(uuid,text,integer,text)
  from public, anon, authenticated;
revoke all on function public.finalize_store_order_from_provider(uuid,text,numeric)
  from public, anon, authenticated;
grant execute on function public.award_points_from_provider(uuid,text,integer,text)
  to service_role;
grant execute on function public.finalize_store_order_from_provider(uuid,text,numeric)
  to service_role;

insert into public.audit_logs (action, resource_type, metadata)
values (
  'payment.infinitepay_only_runtime',
  'payment_provider',
  jsonb_build_object(
    'active_provider', 'INFINITEPAY',
    'internal_benefits', true,
    'legacy_financial_history_preserved', true
  )
);

commit;
