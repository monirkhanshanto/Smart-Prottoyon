-- Smart Prottoyon V4: run ONCE in the NEW dedicated Supabase project.
-- This is the admin registry only; no citizen data or certificate issuance.
-- No public registration, demo credential or shared password is defined here.
begin;

create schema sp_private;
revoke all on schema sp_private from public, anon, authenticated;
grant usage on schema sp_private to authenticated;

create table public.sp_unions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  division text not null default '',
  district text not null check (char_length(btrim(district)) between 1 and 100),
  upazila text not null check (char_length(btrim(upazila)) between 1 and 100),
  administrator_name text not null default '',
  administrator_title text not null default '',
  administrator_other_title text not null default '',
  secretary_name text not null default '',
  ward_count integer check (ward_count between 1 and 99),
  villages text[] not null default '{}',
  post_offices text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now(),
  unique (name, district, upazila)
);

create table public.sp_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  role text not null check (role in ('superadmin','administrator','secretary','entrepreneur')),
  union_id uuid references public.sp_unions(id) on delete restrict,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role = 'superadmin' and union_id is null) or (role <> 'superadmin' and union_id is not null))
);

create table public.sp_union_audit (
  id uuid primary key default gen_random_uuid(),
  union_id uuid not null,
  union_name text not null,
  actor_id uuid,
  event text not null check (event in ('INSERT','UPDATE')),
  old_status text,
  new_status text not null,
  created_at timestamptz not null default now()
);
create index sp_union_audit_recent_idx on public.sp_union_audit(created_at desc);

-- Server-side authority comes from the protected staff table, never user-editable JWT metadata.
-- The elevated function is in an unexposed schema with a fixed search path.
create function sp_private.is_superadmin_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'aal') = 'aal2', false)
  and exists (
    select 1 from public.sp_staff s
    where s.user_id = (select auth.uid())
      and s.role = 'superadmin' and s.enabled
  );
$$;
revoke all on function sp_private.is_superadmin_aal2() from public, anon, authenticated;
grant execute on function sp_private.is_superadmin_aal2() to authenticated;

create function sp_private.audit_union_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sp_union_audit(union_id,union_name,actor_id,event,old_status,new_status)
  values (new.id,new.name,auth.uid(),TG_OP,
    case when TG_OP = 'UPDATE' then old.status else null end,new.status);
  return new;
end;
$$;
revoke all on function sp_private.audit_union_change() from public, anon, authenticated;
create trigger sp_union_audit_change
after insert or update on public.sp_unions
for each row execute function sp_private.audit_union_change();

-- Explicit grants: compatible with automatic Data API exposure turned OFF.
alter table public.sp_unions enable row level security;
alter table public.sp_staff enable row level security;
alter table public.sp_union_audit enable row level security;
revoke all on table public.sp_unions, public.sp_staff, public.sp_union_audit from public, anon, authenticated;

-- The authenticated user can read only their own enrollment record at AAL1.
-- No client can create a staff account, assign a role, or modify their permissions.
grant select (user_id,display_name,role,enabled) on public.sp_staff to authenticated;
create policy sp_staff_self_read on public.sp_staff
for select to authenticated using (user_id = (select auth.uid()) and enabled);

-- All online registry access requires an active Super Admin AND verified MFA.
grant select on public.sp_unions to authenticated;
grant insert(name,district,upazila,status) on public.sp_unions to authenticated;
grant update(status) on public.sp_unions to authenticated;
create policy sp_unions_admin_read on public.sp_unions for select to authenticated
using ((select sp_private.is_superadmin_aal2()));
create policy sp_unions_admin_insert on public.sp_unions for insert to authenticated
with check ((select sp_private.is_superadmin_aal2()) and status = 'pending');
create policy sp_unions_admin_update on public.sp_unions for update to authenticated
using ((select sp_private.is_superadmin_aal2()))
with check ((select sp_private.is_superadmin_aal2()));

-- The audit trigger writes the log; browser clients may only read it.
grant select on public.sp_union_audit to authenticated;
create policy sp_audit_admin_read on public.sp_union_audit for select to authenticated
using ((select sp_private.is_superadmin_aal2()));
commit;
