drop function if exists public.iva_reconcile_outbox_receipt(text, text);
drop function if exists public.iva_resolve_outbox(uuid, timestamptz, text, text, text);
-- As colunas de reconciliação são preservadas para evitar perda de evidência de entrega.
