-- Cole tudo no SQL Editor do Supabase e rode uma vez.
create table public.listas (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null default substr(replace(gen_random_uuid()::text,'-',''),1,10),
  criado_em timestamptz not null default now()
);
create table public.membros (
  lista_id uuid not null references public.listas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (lista_id, user_id)
);
create table public.registros (
  lista_id uuid not null references public.listas on delete cascade,
  tipo text not null check (tipo in ('itens','produtos','compras')),
  id text not null,
  dados jsonb not null default '{}',
  apagado boolean not null default false,
  atualizado_em bigint not null,
  primary key (lista_id, tipo, id)
);

alter table public.listas enable row level security;
alter table public.membros enable row level security;
alter table public.registros enable row level security;

create policy "vejo meus vinculos" on public.membros for select to authenticated using (user_id = auth.uid());
create policy "vejo minhas listas" on public.listas for select to authenticated
  using (exists (select 1 from public.membros m where m.lista_id = id and m.user_id = auth.uid()));
create policy "membros leem e gravam" on public.registros for all to authenticated
  using (exists (select 1 from public.membros m where m.lista_id = registros.lista_id and m.user_id = auth.uid()))
  with check (exists (select 1 from public.membros m where m.lista_id = registros.lista_id and m.user_id = auth.uid()));

grant select on public.listas, public.membros to authenticated;
grant select, insert, update on public.registros to authenticated;

-- alteração antiga (aparelho que estava offline) não sobrescreve uma mais nova
create function public.so_mais_novo() returns trigger language plpgsql as $$
begin
  if new.atualizado_em < old.atualizado_em then return null; end if;
  return new;
end $$;
create trigger registros_so_mais_novo before update on public.registros
  for each row execute function public.so_mais_novo();

create function public.minha_lista() returns table (id uuid, codigo text)
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  /* o app pode chamar duas vezes no primeiro login; a trava evita criar duas listas */
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  /* prefere a lista compartilhada e, entre elas, a que tem mais registros */
  select m.lista_id into l from membros m where m.user_id = auth.uid()
    order by (select count(*) from membros n where n.lista_id = m.lista_id) desc,
             (select count(*) from registros r where r.lista_id = m.lista_id) desc, m.lista_id
    limit 1;
  if l is null then
    insert into listas default values returning listas.id into l;
    insert into membros values (l, auth.uid());
  end if;
  return query select x.id, x.codigo from listas x where x.id = l;
end $$;

create function public.entrar_lista(cod text) returns table (id uuid, codigo text)
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  select x.id into l from listas x where x.codigo = lower(trim(cod));
  if l is null then raise exception 'código não encontrado'; end if;
  insert into membros values (l, auth.uid()) on conflict do nothing;
  return query select x.id, x.codigo from listas x where x.id = l;
end $$;

revoke execute on function public.minha_lista(), public.entrar_lista(text) from public, anon;
grant execute on function public.minha_lista(), public.entrar_lista(text) to authenticated;
