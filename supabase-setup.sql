-- LINHA CRUZADA — EVENTO GLOBAL
-- Execute este arquivo no Supabase > SQL Editor.
-- A tabela guarda um único evento persistente. A função só permite
-- publicação a usuários previamente cadastrados em event_admins.

create table if not exists public.linha_cruzada_event (
  id integer primary key check (id = 1),
  published boolean not null default false,
  payload jsonb,
  published_at timestamptz
);

insert into public.linha_cruzada_event (id, published, payload)
values (1, false, null)
on conflict (id) do nothing;

create table if not exists public.linha_cruzada_event_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.linha_cruzada_event enable row level security;
alter table public.linha_cruzada_event_admins enable row level security;

-- Permite apenas a leitura pública do estado do evento.
grant select on public.linha_cruzada_event to anon, authenticated;
revoke insert, update, delete on public.linha_cruzada_event from anon, authenticated;
revoke all on public.linha_cruzada_event_admins from anon, authenticated;

drop policy if exists "Public can read event state" on public.linha_cruzada_event;
create policy "Public can read event state"
on public.linha_cruzada_event
for select
to anon, authenticated
using (true);

-- Nenhuma política de escrita pública é criada. A tabela de administradores
-- também não possui política de leitura ou escrita para o navegador.

create or replace function public.publish_linha_cruzada_event(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_published boolean;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.linha_cruzada_event_admins a
    where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado';
  end if;

  if jsonb_typeof(p_payload) <> 'object'
     or coalesce(length(trim(p_payload->>'user_name')), 0) = 0
     or coalesce(length(trim(p_payload->>'post_title')), 0) = 0
     or coalesce(length(trim(p_payload->>'post_body')), 0) = 0 then
    raise exception 'Dados do evento incompletos ou inválidos';
  end if;

  if jsonb_typeof(p_payload->'documents') <> 'array' then
    raise exception 'Os documentos precisam ser enviados em uma lista';
  end if;

  if jsonb_array_length(p_payload->'documents') <> 2 then
    raise exception 'O evento precisa conter exatamente dois documentos';
  end if;

  if coalesce(length(trim(p_payload->'documents'->0->>'title')), 0) = 0
     or coalesce(length(trim(p_payload->'documents'->0->>'body')), 0) = 0
     or coalesce(length(trim(p_payload->'documents'->1->>'title')), 0) = 0
     or coalesce(length(trim(p_payload->'documents'->1->>'body')), 0) = 0 then
    raise exception 'Os dois documentos precisam de título e conteúdo';
  end if;

  select published into current_published
  from public.linha_cruzada_event
  where id = 1
  for update;

  if current_published then
    raise exception 'Este evento já foi publicado';
  end if;

  update public.linha_cruzada_event
  set published = true,
      payload = p_payload,
      published_at = now()
  where id = 1;

  return jsonb_build_object('published', true);
end;
$$;

revoke all on function public.publish_linha_cruzada_event(jsonb) from public;
grant execute on function public.publish_linha_cruzada_event(jsonb) to authenticated;

-- Habilita atualização em tempo real para a tabela do evento.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'linha_cruzada_event'
  ) then
    alter publication supabase_realtime add table public.linha_cruzada_event;
  end if;
end $$;
