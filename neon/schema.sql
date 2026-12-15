-- Shopeto on Neon Data API + Managed Better Auth.
-- Run AFTER enabling Data API (Auth is enabled with it).
-- neon_auth.user must already exist.

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.org_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references neon_auth.user(id) on delete cascade,
  joined_at timestamptz default now(),
  unique (org_id, user_id)
);

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members
    where org_id = p_org_id
      and user_id = auth.uid()
  );
$$;

create table if not exists public.income_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id),
  name text not null,
  amount_cents integer not null,
  date date not null,
  tags text[],
  created_by uuid references neon_auth.user(id),
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.expense_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id),
  name text not null,
  amount_cents integer not null,
  date date not null,
  tags text[],
  created_by uuid references neon_auth.user(id),
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) unique,
  opening_balance_cents integer not null default 0,
  created_at timestamptz default now()
);

create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id),
  type text not null check (type in ('deposit', 'withdrawal')),
  amount_cents integer not null,
  note text,
  date date not null,
  created_by uuid references neon_auth.user(id),
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id),
  name text not null,
  active boolean default true,
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.volunteer_hours (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id),
  volunteer_id uuid references public.volunteers(id),
  date date not null,
  hours numeric(4, 1) not null,
  created_by uuid references neon_auth.user(id),
  created_at timestamptz default now(),
  deleted_at timestamptz
);

create table if not exists public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  email text not null,
  invited_by uuid not null references neon_auth.user(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (org_id, email)
);

alter table public.organisations enable row level security;
alter table public.org_members enable row level security;
alter table public.income_entries enable row level security;
alter table public.expense_entries enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.bank_transactions enable row level security;
alter table public.volunteers enable row level security;
alter table public.volunteer_hours enable row level security;
alter table public.org_invites enable row level security;

drop policy if exists organisations_member_select on public.organisations;
create policy organisations_member_select on public.organisations
  for select to authenticated
  using (public.is_org_member(id) and deleted_at is null);

drop policy if exists organisations_member_update on public.organisations;
create policy organisations_member_update on public.organisations
  for update to authenticated
  using (public.is_org_member(id))
  with check (public.is_org_member(id));

drop policy if exists org_members_select on public.org_members;
create policy org_members_select on public.org_members
  for select to authenticated
  using (public.is_org_member(org_id) or user_id = auth.uid());

drop policy if exists income_member_all on public.income_entries;
create policy income_member_all on public.income_entries
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

drop policy if exists expense_member_all on public.expense_entries;
create policy expense_member_all on public.expense_entries
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

drop policy if exists bank_accounts_member_all on public.bank_accounts;
create policy bank_accounts_member_all on public.bank_accounts
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

drop policy if exists bank_tx_member_all on public.bank_transactions;
create policy bank_tx_member_all on public.bank_transactions
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

drop policy if exists volunteers_member_all on public.volunteers;
create policy volunteers_member_all on public.volunteers
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

drop policy if exists volunteer_hours_member_all on public.volunteer_hours;
create policy volunteer_hours_member_all on public.volunteer_hours
  for all to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create or replace function public.create_organisation(p_name text, p_opening_balance_cents integer default 0)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_name is null or trim(p_name) = '' then
    raise exception 'Organisation name is required';
  end if;

  insert into public.organisations (name)
  values (trim(p_name))
  returning id into v_org_id;

  insert into public.org_members (org_id, user_id)
  values (v_org_id, v_uid);

  insert into public.bank_accounts (org_id, opening_balance_cents)
  values (v_org_id, coalesce(p_opening_balance_cents, 0));

  return v_org_id;
end;
$$;

create or replace function public.add_org_member(p_org_id uuid, p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organisation';
  end if;
  insert into public.org_members (org_id, user_id)
  values (p_org_id, p_target_user_id)
  on conflict (org_id, user_id) do nothing;
end;
$$;

create or replace function public.get_org_members_with_details(p_org_id uuid)
returns table (
  user_id uuid,
  email text,
  joined_at timestamptz
)
language plpgsql
security definer
set search_path = public, neon_auth
as $$
begin
  if not public.is_org_member(p_org_id) then
    return;
  end if;

  return query
  select m.user_id, u.email::text, m.joined_at
  from public.org_members m
  join neon_auth.user u on u.id = m.user_id
  where m.org_id = p_org_id
  order by m.joined_at asc;
end;
$$;

create or replace function public.lookup_user_id_by_email(p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, neon_auth
as $$
declare
  v_user_id uuid;
begin
  if auth.uid() is null then
    return null;
  end if;
  if p_email is null or trim(p_email) = '' then
    return null;
  end if;

  select u.id into v_user_id
  from neon_auth.user u
  where lower(trim(u.email)) = lower(trim(p_email))
  limit 1;

  return v_user_id;
end;
$$;

create or replace function public.invite_email_to_org(p_org_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organisation';
  end if;
  if v_email = '' then
    raise exception 'Email is required';
  end if;

  insert into public.org_invites (org_id, email, invited_by)
  values (p_org_id, v_email, auth.uid())
  on conflict (org_id, email) do update
    set invited_by = excluded.invited_by,
        created_at = now();
end;
$$;

create or replace function public.apply_org_invites_for_me()
returns integer
language plpgsql
security definer
set search_path = public, neon_auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_count integer := 0;
begin
  if v_uid is null then
    return 0;
  end if;

  select lower(trim(u.email)) into v_email
  from neon_auth.user u
  where u.id = v_uid;

  if v_email is null then
    return 0;
  end if;

  insert into public.org_members (org_id, user_id)
  select i.org_id, v_uid
  from public.org_invites i
  where lower(trim(i.email)) = v_email
  on conflict (org_id, user_id) do nothing;

  get diagnostics v_count = row_count;

  delete from public.org_invites where lower(trim(email)) = v_email;

  return v_count;
end;
$$;

grant usage on schema public to authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.create_organisation(text, integer) to authenticated;
grant execute on function public.add_org_member(uuid, uuid) to authenticated;
grant execute on function public.get_org_members_with_details(uuid) to authenticated;
grant execute on function public.lookup_user_id_by_email(text) to authenticated;
grant execute on function public.invite_email_to_org(uuid, text) to authenticated;
grant execute on function public.apply_org_invites_for_me() to authenticated;

grant select, insert, update, delete on public.organisations to authenticated;
grant select, insert, update, delete on public.org_members to authenticated;
grant select, insert, update, delete on public.income_entries to authenticated;
grant select, insert, update, delete on public.expense_entries to authenticated;
grant select, insert, update, delete on public.bank_accounts to authenticated;
grant select, insert, update, delete on public.bank_transactions to authenticated;
grant select, insert, update, delete on public.volunteers to authenticated;
grant select, insert, update, delete on public.volunteer_hours to authenticated;
grant select, insert, update, delete on public.org_invites to authenticated;
