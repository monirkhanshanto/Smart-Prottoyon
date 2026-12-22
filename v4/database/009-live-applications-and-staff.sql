-- Smart Prottoyon: additive live citizen-application foundation.
-- Run ONCE, after V4 migrations 001-008, in the dedicated project only.
-- Does not modify the existing TEST-ONLY tables or delete any records.
begin;

do $$
begin
  if to_regclass('public.sp_unions') is null
     or to_regclass('public.sp_staff') is null
     or to_regclass('public.sp_service_catalog') is null
     or to_regprocedure('sp_private.is_superadmin_aal2()') is null then
    raise exception 'V4/V5 foundation missing. Stop; do not run this migration.';
  end if;
  if not exists (select 1 from public.sp_staff where role='superadmin' and enabled) then
    raise exception 'Active Super Admin missing. Stop; verify the existing account first.';
  end if;
end
$$;

-- Restore the first union's user-provided officer display details.
update public.sp_unions
set administrator_name = 'মাহফুজ ইবনে আয়ুব',
    administrator_title = 'প্রশাসক',
    administrator_other_title = 'উপজেলা সমাজসেবা অফিসার, গৌরীপুর',
    secretary_name = 'মোঃ সুজন মিয়া'
where name = '১০নং সিধলা ইউনিয়ন পরিষদ'
  and district = 'ময়মনসিংহ'
  and upazila = 'গৌরীপুর';

create table public.sp_applications (
  id uuid primary key default gen_random_uuid(),
  application_no text not null unique
    check (application_no ~ '^SP-[0-9]{8}-[A-F0-9]{24}$'),
  union_id uuid not null references public.sp_unions(id) on delete restrict,
  service_code text not null references public.sp_service_catalog(code) on delete restrict,
  applicant_name text not null check (char_length(btrim(applicant_name)) between 2 and 120),
  father_name text not null default '' check (char_length(father_name) <= 120),
  mother_name text not null default '' check (char_length(mother_name) <= 120),
  birth_date date check (birth_date is null or birth_date <= current_date),
  mobile text not null check (mobile ~ '^01[3-9][0-9]{8}$'),
  identity_number text check (
    identity_number is null or identity_number = ''
    or identity_number ~ '^([0-9]{10}|[0-9]{13}|[0-9]{17})$'
  ),
  village text not null check (char_length(btrim(village)) between 1 and 120),
  ward smallint not null check (ward between 1 and 99),
  post_office text not null check (char_length(btrim(post_office)) between 1 and 120),
  address text not null check (char_length(btrim(address)) between 3 and 400),
  reason text not null default '' check (char_length(reason) <= 1200),
  tracking_mobile_hash text not null check (tracking_mobile_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending'
    check (status in ('pending','reviewed','approved','rejected')),
  rejection_reason text check (rejection_reason is null or char_length(btrim(rejection_reason)) between 3 and 500),
  last_actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status='rejected' and rejection_reason is not null)
      or (status<>'rejected' and rejection_reason is null))
);

create index sp_applications_union_status_idx
  on public.sp_applications(union_id,status,created_at desc);
create index sp_applications_union_recent_idx
  on public.sp_applications(union_id,created_at desc);
create index sp_applications_tracking_idx
  on public.sp_applications(application_no,tracking_mobile_hash);

create table public.sp_application_audit (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.sp_applications(id) on delete restrict,
  union_id uuid not null references public.sp_unions(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null check (actor_role in ('citizen','entrepreneur','secretary','administrator','superadmin')),
  event text not null check (event in ('submitted','reviewed','approved','rejected')),
  old_status text check (old_status in ('pending','reviewed','approved','rejected')),
  new_status text not null check (new_status in ('pending','reviewed','approved','rejected')),
  created_at timestamptz not null default now()
);
create index sp_application_audit_union_recent_idx
  on public.sp_application_audit(union_id,created_at desc);

-- Private active-union resolver. Every staff operation requires AAL2.
create function sp_private.current_staff_union(p_roles text[])
returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.union_id
  from public.sp_staff s
  join public.sp_unions u on u.id=s.union_id
  where s.user_id=(select auth.uid())
    and s.enabled
    and u.status='active'
    and (select auth.jwt()->>'aal')='aal2'
    and s.role=any(p_roles)
$$;
revoke all on function sp_private.current_staff_union(text[]) from public,anon,authenticated;
grant execute on function sp_private.current_staff_union(text[]) to authenticated;

create function sp_private.staff_context()
returns table(union_id uuid,union_name text,staff_role text,division text,district text,upazila text)
language sql stable security definer set search_path = ''
as $$
  select u.id,u.name,s.role,u.division,u.district,u.upazila
  from public.sp_staff s
  join public.sp_unions u on u.id=s.union_id
  where s.user_id=(select auth.uid())
    and s.enabled and u.status='active'
    and s.role in ('entrepreneur','secretary','administrator')
    and u.id=sp_private.current_staff_union(array['entrepreneur','secretary','administrator']::text[])
$$;
revoke all on function sp_private.staff_context() from public,anon,authenticated;
grant execute on function sp_private.staff_context() to authenticated;

create function public.sp_staff_context()
returns table(union_id uuid,union_name text,staff_role text,division text,district text,upazila text)
language sql stable security invoker set search_path = ''
as $$
  select c.union_id,c.union_name,c.staff_role,c.division,c.district,c.upazila
  from sp_private.staff_context() c
$$;
revoke all on function public.sp_staff_context() from public,anon,authenticated;
grant execute on function public.sp_staff_context() to authenticated;

-- Only non-sensitive directory fields are public.
create function public.sp_public_directory()
returns table(
  id uuid,name text,division text,district text,upazila text,
  administrator_name text,administrator_title text,administrator_other_title text,
  secretary_name text,ward_count integer,villages text[],post_offices text[]
)
language sql stable security definer set search_path = ''
as $$
  select u.id,u.name,u.division,u.district,u.upazila,
         u.administrator_name,u.administrator_title,u.administrator_other_title,
         u.secretary_name,u.ward_count,u.villages,u.post_offices
  from public.sp_unions u
  where u.status='active'
  order by u.name
$$;
revoke all on function public.sp_public_directory() from public;
grant execute on function public.sp_public_directory() to anon,authenticated;

create function public.sp_public_services()
returns table(code text,name_bn text,sort_order smallint)
language sql stable security definer set search_path = ''
as $$
  select c.code,c.name_bn,c.sort_order
  from public.sp_service_catalog c
  order by c.sort_order
$$;
revoke all on function public.sp_public_services() from public;
grant execute on function public.sp_public_services() to anon,authenticated;

-- Public rate limits are keyed by server-side HMACs, never raw IP addresses.
create table public.sp_public_rate_limits (
  key_hash text not null check (key_hash ~ '^[a-f0-9]{64}$'),
  action text not null check (action in ('submit','track')),
  window_started timestamptz not null default now(),
  hits integer not null default 0 check (hits >= 0),
  primary key(key_hash,action)
);
alter table public.sp_public_rate_limits enable row level security;
revoke all on public.sp_public_rate_limits from public,anon,authenticated;

create function public.sp_consume_public_rate_limit(
  p_key_hash text,p_action text,p_limit integer,p_window_seconds integer
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_hits integer;
  v_now timestamptz := clock_timestamp();
begin
  if p_key_hash is null or p_key_hash !~ '^[a-f0-9]{64}$'
     or p_action not in ('submit','track')
     or p_limit not between 1 and 100
     or p_window_seconds not between 60 and 86400 then
    return false;
  end if;

  insert into public.sp_public_rate_limits as r(key_hash,action,window_started,hits)
  values(p_key_hash,p_action,v_now,1)
  on conflict(key_hash,action) do update
  set window_started = case
        when r.window_started <= v_now-(p_window_seconds * interval '1 second') then v_now
        else r.window_started end,
      hits = case
        when r.window_started <= v_now-(p_window_seconds * interval '1 second') then 1
        else r.hits+1 end
  returning hits into v_hits;

  return v_hits <= p_limit;
end
$$;
revoke all on function public.sp_consume_public_rate_limit(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.sp_consume_public_rate_limit(text,text,integer,integer) to service_role;

-- New public submissions automatically create an audit event.
create function sp_private.audit_public_application_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.sp_application_audit(application_id,union_id,actor_id,actor_role,event,old_status,new_status)
  values(new.id,new.union_id,null,'citizen','submitted',null,'pending');
  return new;
end
$$;
revoke all on function sp_private.audit_public_application_insert() from public,anon,authenticated;
create trigger sp_application_public_insert_audit
after insert on public.sp_applications
for each row execute function sp_private.audit_public_application_insert();

-- Only the Secretary or Administrator can independently review, approve or reject.
create function public.sp_staff_transition_application(
  p_application_id uuid,p_action text,p_rejection_reason text default null
)
returns table(application_id uuid,status text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_union uuid;
  v_role text;
  v_old_status text;
  v_new_status text;
  v_reason text;
begin
  select s.union_id,s.role into v_union,v_role
  from public.sp_staff s
  join public.sp_unions u on u.id=s.union_id
  where s.user_id=(select auth.uid())
    and s.enabled and u.status='active'
    and s.role in ('secretary','administrator')
    and (select auth.jwt()->>'aal')='aal2';

  if v_union is null then
    raise exception 'Officer permission and MFA required' using errcode='42501';
  end if;

  select a.status into v_old_status
  from public.sp_applications a
  where a.id=p_application_id and a.union_id=v_union
  for update;

  if not found then
    raise exception 'Application not found in your union' using errcode='P0002';
  end if;

  if p_action='review' and v_old_status='pending' then
    v_new_status:='reviewed';
    v_reason:=null;
  elsif p_action='approve' and v_old_status in ('pending','reviewed') then
    v_new_status:='approved';
    v_reason:=null;
  elsif p_action='reject' and v_old_status in ('pending','reviewed')
        and char_length(btrim(coalesce(p_rejection_reason,''))) between 3 and 500 then
    v_new_status:='rejected';
    v_reason:=btrim(p_rejection_reason);
  else
    raise exception 'Invalid or stale application transition' using errcode='42501';
  end if;

  update public.sp_applications
  set status=v_new_status,rejection_reason=v_reason,
      last_actor_id=(select auth.uid()),updated_at=now()
  where id=p_application_id and union_id=v_union;

  insert into public.sp_application_audit(
    application_id,union_id,actor_id,actor_role,event,old_status,new_status
  ) values(
    p_application_id,v_union,(select auth.uid()),v_role,v_new_status,v_old_status,v_new_status
  );

  return query select p_application_id,v_new_status;
end
$$;
revoke all on function public.sp_staff_transition_application(uuid,text,text) from public,anon,authenticated;
grant execute on function public.sp_staff_transition_application(uuid,text,text) to authenticated;

alter table public.sp_applications enable row level security;
alter table public.sp_application_audit enable row level security;
revoke all on public.sp_applications,public.sp_application_audit from public,anon,authenticated;
grant select on public.sp_applications to authenticated;
grant select on public.sp_application_audit to authenticated;

create policy sp_applications_staff_read on public.sp_applications
for select to authenticated
using (
  (select sp_private.is_superadmin_aal2())
  or union_id=(select sp_private.current_staff_union(
    array['entrepreneur','secretary','administrator']::text[]
  ))
);

create policy sp_application_audit_officer_read on public.sp_application_audit
for select to authenticated
using (
  (select sp_private.is_superadmin_aal2())
  or union_id=(select sp_private.current_staff_union(
    array['secretary','administrator']::text[]
  ))
);

notify pgrst,'reload schema';
commit;
