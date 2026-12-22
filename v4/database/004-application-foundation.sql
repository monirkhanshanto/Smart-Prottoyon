
-- Smart Prottoyon V5 — additive TEST-ONLY application / certificate registry.
-- Run ONCE only after 001, 002 and 003 in the dedicated Smart Prottoyon project.
-- No real citizen data, official certificates, public intake, uploads or public QR
-- verification. Do not copy local/demo-storage records into this database.
-- This transaction never changes the existing V4 tables, policies or configuration.

begin;

-- Fail early if the prerequisite schema is missing.
do $$
begin
  if to_regclass('public.sp_unions') is null
      or to_regclass('public.sp_staff') is null
      or to_regclass('public.sp_union_audit') is null
      or to_regnamespace('sp_private') is null then
    raise exception 'V4 foundation is missing. Stop and check the selected project.';
  end if;

  if not exists (
    select 1 from public.sp_staff
    where role = 'superadmin' and enabled
  ) then
    raise exception 'No active V4 Super Admin. Stop and check 003.';
  end if;
end
$$;

-- Shared catalog: exact 22 service names from V4.
create table public.sp_service_catalog (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,63}$'),
  name_bn text not null unique,
  sort_order smallint not null unique check (sort_order between 1 and 22)
);

insert into public.sp_service_catalog(code, name_bn, sort_order) values
  ('citizenship_bn', 'নাগরিক সনদ (বাংলা)', 1),
  ('citizenship_en', 'নাগরিক সনদ (ইংরেজি)', 2),
  ('heir_bn', 'ওয়ারিশ সনদ (বাংলা)', 3),
  ('heir_en', 'ওয়ারিশ সনদ (ইংরেজি)', 4),
  ('trade_license', 'ট্রেড লাইসেন্স', 5),
  ('annual_income', 'বার্ষিক আয় প্রত্যয়ন', 6),
  ('no_remarriage', 'পুনর্বিবাহ না হওয়ার সনদ', 7),
  ('landless', 'ভূমিহীন প্রত্যয়ন', 8),
  ('same_person', 'একই ব্যক্তির দুই নামের প্রত্যয়ন', 9),
  ('permanent_resident', 'স্থায়ী বাসিন্দা সনদ', 10),
  ('character', 'চারিত্রিক সনদ', 11),
  ('unemployment', 'বেকারত্ব সনদ', 12),
  ('general_bn', 'সাধারণ প্রত্যয়ন', 13),
  ('general_en', 'সাধারণ প্রত্যয়ন (ইংরেজি)', 14),
  ('miscellaneous', 'বিবিধ প্রত্যয়ন', 15),
  ('unmarried_bn', 'অবিবাহিত সনদ', 16),
  ('unmarried_en', 'অবিবাহিত সনদ (ইংরেজি)', 17),
  ('family', 'পারিবারিক সনদ', 18),
  ('married', 'বিবাহিত সনদ', 19),
  ('death', 'মৃত্যুর প্রত্যয়নপত্র', 20),
  ('new_voter', 'নতুন ভোটারের প্রত্যয়নপত্র', 21),
  ('voter_transfer', 'ভোটার স্থানান্তর প্রত্যয়নপত্র', 22);

-- Test cases contain only fictional numeric case labels.
-- No names, phone numbers, NID, birth registration, addresses or documents.
create table public.sp_demo_applications (
  id uuid primary key default gen_random_uuid(),
  union_id uuid not null references public.sp_unions(id) on delete restrict,
  service_code text not null references public.sp_service_catalog(code) on delete restrict,
  case_number smallint not null check (case_number between 1 and 9999),
  status text not null default 'pending'
    check (status in ('pending','reviewed','approved','rejected')),
  rejection_code text
    check (rejection_code in ('incomplete_test','invalid_test','other_test')),
  demo_only boolean not null default true check (demo_only),
  created_by uuid not null default auth.uid(),
  last_actor_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, union_id),
  check (
    (status = 'rejected' and rejection_code is not null)
    or (status <> 'rejected' and rejection_code is null)
  )
);

create index sp_demo_app_union_status_idx
  on public.sp_demo_applications(union_id, status, created_at desc);

-- Approval creates only an internal sample record, never a legal certificate.
create table public.sp_demo_certificates (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique,
  union_id uuid not null,
  demo_reference text not null unique
    default ('DEMO-' || gen_random_uuid()::text)
    check (demo_reference like 'DEMO-%'),
  record_type text not null default 'SAMPLE_ONLY'
    check (record_type = 'SAMPLE_ONLY'),
  demo_only boolean not null default true check (demo_only),
  approved_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (application_id, union_id)
    references public.sp_demo_applications(id, union_id) on delete restrict
);

create index sp_demo_cert_union_idx
  on public.sp_demo_certificates(union_id, created_at desc);

-- Audit events support direct approval or rejection by either officer.
create table public.sp_demo_application_audit (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  union_id uuid not null,
  actor_id uuid not null,
  event text not null
    check (event in ('submitted','reviewed','approved','rejected')),
  old_status text
    check (old_status in ('pending','reviewed','approved','rejected')),
  new_status text not null
    check (new_status in ('pending','reviewed','approved','rejected')),
  created_at timestamptz not null default now(),
  foreign key (application_id, union_id)
    references public.sp_demo_applications(id, union_id) on delete restrict,
  check ((
    (event = 'submitted' and old_status is null and new_status = 'pending')
    or (event = 'reviewed' and old_status = 'pending' and new_status = 'reviewed')
    or (event = 'approved' and old_status in ('pending','reviewed') and new_status = 'approved')
    or (event = 'rejected' and old_status in ('pending','reviewed') and new_status = 'rejected')
  ) is true)
);

create index sp_demo_audit_union_idx
  on public.sp_demo_application_audit(union_id, created_at desc);

-- Private helper: current caller's active union and authorized staff role.
create function sp_private.demo_staff_union(p_roles text[])
returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.union_id
  from public.sp_staff s
  join public.sp_unions u on u.id = s.union_id
  where s.user_id = (select auth.uid())
    and (select auth.jwt()->>'aal') = 'aal2'
    and s.enabled
    and u.status = 'active'
    and s.role in ('entrepreneur','secretary','administrator')
    and s.role = any(p_roles)
$$;

revoke all on function sp_private.demo_staff_union(text[])
  from public, anon, authenticated;

grant execute on function sp_private.demo_staff_union(text[])
  to authenticated;

-- Secretary and Administrator are independent approvers.
-- Either may review, approve or reject a pending application.
-- Either may approve or reject an already reviewed application.
create function sp_private.guard_demo_transition()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if (
    old.status = 'pending'
    and new.status in ('reviewed','approved','rejected')
    and old.union_id = sp_private.demo_staff_union(
      array['secretary','administrator']::text[]
    )
  ) or (
    old.status = 'reviewed'
    and new.status in ('approved','rejected')
    and old.union_id = sp_private.demo_staff_union(
      array['secretary','administrator']::text[]
    )
  ) then
    null;
  else
    raise exception 'Invalid or unauthorized sample application transition'
      using errcode = '42501';
  end if;

  new.last_actor_id := auth.uid();
  new.updated_at := now();
  return new;
end
$$;

revoke all on function sp_private.guard_demo_transition()
  from public, anon, authenticated;

create trigger sp_demo_guard_transition
before update on public.sp_demo_applications
for each row execute function sp_private.guard_demo_transition();

-- Atomic audit and sample-record creation.
create function sp_private.audit_demo_application()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  previous_status text;
  event_name text;
begin
  if TG_OP = 'INSERT' then
    previous_status := null;
    event_name := 'submitted';
  else
    previous_status := old.status;
    event_name := new.status;
  end if;

  insert into public.sp_demo_application_audit
    (application_id, union_id, actor_id, event, old_status, new_status)
  values
    (new.id, new.union_id, new.last_actor_id,
     event_name, previous_status, new.status);

  if TG_OP = 'UPDATE' and new.status = 'approved' then
    insert into public.sp_demo_certificates
      (application_id, union_id, approved_by)
    values
      (new.id, new.union_id, new.last_actor_id);
  end if;

  return new;
end
$$;

revoke all on function sp_private.audit_demo_application()
  from public, anon, authenticated;

create trigger sp_demo_audit_change
after insert or update on public.sp_demo_applications
for each row execute function sp_private.audit_demo_application();

-- Enable RLS.
alter table public.sp_service_catalog enable row level security;
alter table public.sp_demo_applications enable row level security;
alter table public.sp_demo_certificates enable row level security;
alter table public.sp_demo_application_audit enable row level security;

-- Explicit least-privilege grants.
revoke all on table
  public.sp_service_catalog,
  public.sp_demo_applications,
  public.sp_demo_certificates,
  public.sp_demo_application_audit
from public, anon, authenticated;

grant select on
  public.sp_service_catalog,
  public.sp_demo_applications,
  public.sp_demo_certificates,
  public.sp_demo_application_audit
to authenticated;

grant insert (union_id, service_code, case_number)
  on public.sp_demo_applications to authenticated;

grant update (status, rejection_code)
  on public.sp_demo_applications to authenticated;

-- Restrictive MFA policies.
create policy sp_catalog_mfa on public.sp_service_catalog
  as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2')
  with check ((select auth.jwt()->>'aal') = 'aal2');

create policy sp_app_mfa on public.sp_demo_applications
  as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2')
  with check ((select auth.jwt()->>'aal') = 'aal2');

create policy sp_cert_mfa on public.sp_demo_certificates
  as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2')
  with check ((select auth.jwt()->>'aal') = 'aal2');

create policy sp_app_audit_mfa on public.sp_demo_application_audit
  as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2')
  with check ((select auth.jwt()->>'aal') = 'aal2');

-- Tenant isolation: staff can access only their own active union.
create policy sp_app_tenant_boundary on public.sp_demo_applications
  as restrictive for all to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  )
  with check (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  );

create policy sp_cert_tenant_boundary on public.sp_demo_certificates
  as restrictive for all to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  )
  with check (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  );

create policy sp_audit_tenant_boundary on public.sp_demo_application_audit
  as restrictive for all to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['secretary','administrator']::text[]
      )
    )
  )
  with check (
    union_id = (
      select sp_private.demo_staff_union(
        array['secretary','administrator']::text[]
      )
    )
  );

-- Service catalog read access for union staff.
create policy sp_catalog_staff_read on public.sp_service_catalog
  for select to authenticated
  using (
    (select sp_private.demo_staff_union(
      array['entrepreneur','secretary','administrator']::text[]
    )) is not null
  );

-- Staff in the same union can read sample applications.
create policy sp_demo_app_staff_read on public.sp_demo_applications
  for select to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  );

-- Entrepreneur and Secretary can submit sample applications.
create policy sp_demo_app_intake on public.sp_demo_applications
  for insert to authenticated
  with check (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary']::text[]
      )
    )
    and status = 'pending'
    and rejection_code is null
    and demo_only
    and created_by = (select auth.uid())
    and last_actor_id = (select auth.uid())
  );

-- Secretary and Administrator can independently review,
-- approve or reject pending/reviewed sample applications.
create policy sp_demo_app_transition on public.sp_demo_applications
  for update to authenticated
  using (
    status in ('pending','reviewed')
    and union_id = (
      select sp_private.demo_staff_union(
        array['secretary','administrator']::text[]
      )
    )
  )
  with check (
    demo_only
    and last_actor_id = (select auth.uid())
    and status in ('reviewed','approved','rejected')
    and union_id = (
      select sp_private.demo_staff_union(
        array['secretary','administrator']::text[]
      )
    )
  );

-- Sample certificate read access for union staff.
create policy sp_demo_cert_staff_read on public.sp_demo_certificates
  for select to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['entrepreneur','secretary','administrator']::text[]
      )
    )
  );

-- Audit log read access for Secretary and Administrator.
create policy sp_demo_audit_officer_read on public.sp_demo_application_audit
  for select to authenticated
  using (
    union_id = (
      select sp_private.demo_staff_union(
        array['secretary','administrator']::text[]
      )
    )
  );

commit;
