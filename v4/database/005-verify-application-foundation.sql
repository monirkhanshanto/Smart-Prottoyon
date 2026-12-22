-- Read-only structural check. Run after 004 succeeds.
-- No records are inserted, updated or deleted. Does not exercise actual JWTs.
with targets(name) as (
  values ('sp_service_catalog'), ('sp_demo_applications'),
         ('sp_demo_certificates'), ('sp_demo_application_audit')
),
checks(check_no, check_name, ok) as (
  select 1, 'V4 registry and staff tables exist',
    to_regclass('public.sp_unions') is not null
    and to_regclass('public.sp_staff') is not null
    and to_regclass('public.sp_union_audit') is not null
  union all
  select 2, 'All four V5 tables have RLS enabled',
    (select count(*) = 4 from pg_catalog.pg_class c
     join pg_catalog.pg_namespace n on n.oid=c.relnamespace
     join targets t on t.name=c.relname::text
     where n.nspname='public' and c.relkind='r' and c.relrowsecurity)
  union all
  select 3, 'Catalog contains 22 services',
    (select count(*)=22 from public.sp_service_catalog)
  union all
  select 4, 'No anonymous read/write access',
    not exists (
      select 1 from targets t
      where has_any_column_privilege('anon', 'public.'||t.name, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege('anon', 'public.'||t.name, 'DELETE, TRUNCATE, TRIGGER')
    )
  union all
  select 5, 'No authenticated client deletion or truncation',
    not exists (
      select 1 from targets t
      where has_table_privilege('authenticated','public.'||t.name,'DELETE, TRUNCATE, TRIGGER')
    )
  union all
  select 6, 'Catalog, sample certificates and audit are client read-only',
    not exists (
      select 1 from targets t where t.name<>'sp_demo_applications'
      and has_any_column_privilege('authenticated','public.'||t.name,'INSERT, UPDATE')
    )
  union all
  select 7, 'Only intended intake columns can be inserted',
    (select count(*)=3 and count(*) filter (
      where column_name in ('union_id','service_code','case_number'))=3
     from information_schema.columns
     where table_schema='public' and table_name='sp_demo_applications'
     and has_column_privilege('authenticated','public.sp_demo_applications',column_name,'INSERT'))
  union all
  select 8, 'Only status and rejection code can be updated',
    (select count(*)=2 and count(*) filter (
      where column_name in ('status','rejection_code'))=2
     from information_schema.columns
     where table_schema='public' and table_name='sp_demo_applications'
     and has_column_privilege('authenticated','public.sp_demo_applications',column_name,'UPDATE'))
  union all
  select 9, 'All four MFA policies are restrictive',
    (select count(*)=4 from pg_catalog.pg_policies
     where schemaname='public' and permissive='RESTRICTIVE'
     and policyname in ('sp_catalog_mfa','sp_app_mfa','sp_cert_mfa','sp_app_audit_mfa'))
  union all
  select 10, 'All three tenant policies are restrictive',
    (select count(*)=3 from pg_catalog.pg_policies
     where schemaname='public' and permissive='RESTRICTIVE'
     and policyname in ('sp_app_tenant_boundary','sp_cert_tenant_boundary','sp_audit_tenant_boundary'))
  union all
  select 11, 'Both application triggers enabled',
    (select count(*)=2 from pg_catalog.pg_trigger
     where tgrelid='public.sp_demo_applications'::regclass and not tgisinternal
       and tgenabled in ('O','A')
       and tgname in ('sp_demo_guard_transition','sp_demo_audit_change'))
  union all
  select 12, 'Private helper only granted to authenticated API clients',
    has_function_privilege('authenticated','sp_private.demo_staff_union(text[])','EXECUTE')
    and not has_function_privilege('anon','sp_private.demo_staff_union(text[])','EXECUTE')
  union all
  select 13, 'Audit trigger cannot be executed directly by clients',
    not has_function_privilege('anon','sp_private.audit_demo_application()','EXECUTE')
    and not has_function_privilege('authenticated','sp_private.audit_demo_application()','EXECUTE')
  union all
  select 14, 'V4 has an enabled Super Admin and at least one active union',
    exists (select 1 from public.sp_staff where role='superadmin' and enabled)
    and exists (select 1 from public.sp_unions where status='active')
)
select check_no, check_name, case when ok then 'PASS' else 'FAIL' end as result
from checks order by check_no;
