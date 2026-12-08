-- Endurecimento da auditoria de 08/12/2026.
begin;

-- 1. Agendas: custos internos de fidelidade deixam de ser legíveis pela API pública.
--    Leitura pública só das colunas que o site usa; novas colunas precisam ser
--    liberadas aqui de propósito. O admin lê custos pela rota com service_role.
revoke select on public.agendas from anon, authenticated;
grant select (id, created_at, title, date, price, description, meeting_point, images, video_url, flyer_url,
  views, max_capacity, requirements, duration_hours, distance_km, difficulty, accepted_payment_methods,
  taxa_gratis, infinitepay_options, monthly_pix_enabled, departure_time)
  on public.agendas to anon, authenticated;

-- 2. Cadastro: leitura própria só pelo vínculo (auth_user_id). O vínculo por e-mail
--    é feito no servidor e exige e-mail confirmado (resolveAuthenticatedClient).
drop policy if exists "clients own read" on public.clients;
create policy "clients own read" on public.clients for select to authenticated
  using (auth_user_id = auth.uid());

-- 3. Funções de gatilho não devem ficar expostas na API.
revoke execute on function public.nivi_reservas_templates() from public, anon, authenticated;
revoke execute on function public.nivi_clients_templates() from public, anon, authenticated;
revoke execute on function public.nivi_points_templates() from public, anon, authenticated;
revoke execute on function public.nivi_corrida_templates() from public, anon, authenticated;
revoke execute on function public.nivi_recurring_plan_templates() from public, anon, authenticated;
revoke execute on function public.nivi_recurring_installment_templates() from public, anon, authenticated;
revoke execute on function public.sync_experience_from_points() from public, anon, authenticated;

commit;
