begin;
insert into public.clients(id,full_name,email,phone) values
 ('00000000-0000-4000-8000-000000000001','Cliente Fictício A','a@example.invalid','(31) 90000-0001'),
 ('00000000-0000-4000-8000-000000000002','Cliente Fictício B','b@example.invalid','(31) 90000-0002');
insert into public.agendas(id,title,date,price,accepted_payment_methods) values ('10000000-0000-4000-8000-000000000001','Cachoeira do Tombador - Homologação','2099-10-18',145,array['PIX','CREDIT_CARD']);
insert into public.iva_commercial_consents(client_id,whatsapp_marketing,source,evidence_id,consented_at) values ('00000000-0000-4000-8000-000000000001',true,'homologation','fictional-a',now()),('00000000-0000-4000-8000-000000000002',false,'homologation','fictional-b',null);
insert into public.hidden_trail_campaigns(id,agenda_id,active,redemption_limit,discount_label,discount_percent,contact_name,whatsapp_number) values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true,20,'10% homologação',10,'Teste','5500000000000');
insert into public.iva_sales_campaigns(id,agenda_id,source_group_jid,source_group_name,requested_by,status,requested_discount_percent,requested_installments,activation_approved_at) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','120000000000000000@g.us','Grupo Fictício','admin-ficticio','approved',10,1,now());
do $$ declare code text; first jsonb; second jsonb; wrong jsonb; begin
 code:=public.iva_issue_campaign_coupon('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',now()+interval '1 day');
 wrong:=public.redeem_hidden_trail_coupon(code,array['10000000-0000-4000-8000-000000000001']::uuid[],'00000000-0000-4000-8000-000000000002'); if wrong->>'reason'<>'wrong_client' then raise exception 'coupon identity isolation failed'; end if;
 first:=public.redeem_hidden_trail_coupon(code,array['10000000-0000-4000-8000-000000000001']::uuid[],'00000000-0000-4000-8000-000000000001'); if first->>'valid'<>'true' or (first->>'discountPercent')::numeric<>10 then raise exception 'backend discount failed'; end if;
 second:=public.redeem_hidden_trail_coupon(code,array['10000000-0000-4000-8000-000000000001']::uuid[],'00000000-0000-4000-8000-000000000001'); if second->>'reason'<>'redeemed' then raise exception 'coupon replay prevention failed'; end if;
end $$;
rollback;
