/* Colunas de agendas liberadas para leitura pública (anon/authenticated) no banco.
 * Custos internos (loyalty_*) só são lidos pelo servidor com service_role.
 * Ao criar uma coluna nova que o site precise ler pelo navegador, libere-a também
 * na migration de permissões (grant select (...) on public.agendas). */
export const AGENDA_PUBLIC_COLUMNS =
  "id,created_at,title,date,price,description,meeting_point,images,video_url,flyer_url,views,max_capacity,requirements,duration_hours,distance_km,difficulty,accepted_payment_methods,taxa_gratis,infinitepay_options,monthly_pix_enabled,departure_time";
