-- The one table behind Cap 7. It sits next to Dash's table in the same Supabase project and uses its
-- stamp_item() function, so run Dash's database/setup.sql first. Every row belongs to the person who
-- saved it, and nobody else can read or change it.

create table public.cap7 (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list text not null check (list in ('chapters', 'cards', 'days', 'work', 'mocks', 'settings')),
  id text not null check (length(id) between 1 and 100),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  updated_at timestamptz not null default now(),
  primary key (owner, list, id)
);

-- Every change is stamped, so an open page can tell with one small question that something is new.
create trigger stamp before insert or update on public.cap7 for each row execute function public.stamp_item();

-- Signed-out visitors get nothing at all. Signed-in people reach only their own rows.
revoke all on public.cap7 from public, anon, authenticated;
grant select, insert, update, delete on public.cap7 to authenticated;
alter table public.cap7 enable row level security;
create policy "only your own rows" on public.cap7 for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
