begin;

-- A listagem e a paginação dos álbuns sempre partem da trilha.
-- Sem este índice, o banco precisa percorrer toda a tabela de mídias.
create index if not exists fotos_trilhas_agenda_id_idx
  on public.fotos_trilhas (agenda_id, id desc);

commit;
