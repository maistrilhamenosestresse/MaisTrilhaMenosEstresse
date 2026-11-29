alter table public.ai_assistant_settings
  add column if not exists personality_prompt text not null default 'Você é a assistente humana da Mais Trilha Menos Estresse. Seja acolhedora, objetiva e natural.';
alter table public.ai_assistant_settings
  add column if not exists training_notes text not null default '';
alter table public.ai_assistant_settings
  add column if not exists admin_offline boolean not null default false;
alter table public.ai_assistant_settings
  add column if not exists admin_offline_until timestamptz;
alter table public.ai_assistant_settings
  add column if not exists moderation_enabled boolean not null default true;
alter table public.ai_assistant_settings
  add column if not exists moderation_words text not null default 'pornografia, nudez, nude, sexo, assedio, assédio, estupro, violencia, violência, briga, ameaça, ameaca, merda, porra, caralho, idiota, imbecil, vai tomar no cu, filho da puta, vou te matar';
