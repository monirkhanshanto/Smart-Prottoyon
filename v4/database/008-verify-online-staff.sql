-- Read-only, structural verification after 006; not a live role/JWT test.
with checks(check_no, check_name, ok) as (
  select 1, 'Private context is SECURITY DEFINER with fixed search_path',
    exists (
      select 1 from pg_proc p join pg_namespace n on p.pronamespace=n.oid
      where n.nspname='sp_private' and p.proname='demo_staff_context'
        and p.pronargs=0 and p.prosecdef
        and 'search_path=""' = any(p.proconfig)
    )
  union all
  select 2, 'Public context is SECURITY INVOKER with fixed search_path',
    exists (
      select 1 from pg_proc p join pg_namespace n on p.pronamespace=n.oid
      where n.nspname='public' and p.proname='sp_demo_staff_context'
        and p.pronargs=0 and not p.prosecdef
        and 'search_path=""' = any(p.proconfig)
    )
  union all
  select 3, 'Anonymous has no context execution',
    not has_function_privilege('anon','sp_private.demo_staff_context()','EXECUTE')
    and not has_function_privilege('anon','public.sp_demo_staff_context()','EXECUTE')
  union all
  select 4, 'Authenticated has context execution',
    has_function_privilege('authenticated','sp_private.demo_staff_context()','EXECUTE')
    and has_function_privilege('authenticated','public.sp_demo_staff_context()','EXECUTE')
  union all
  select 5, 'V5 restrictive guards are present',
    (select count(*)=7 from pg_policies where schemaname='public'
      and permissive='RESTRICTIVE' and policyname in
        ('sp_catalog_mfa','sp_app_mfa','sp_cert_mfa','sp_app_audit_mfa',
         'sp_app_tenant_boundary','sp_cert_tenant_boundary','sp_audit_tenant_boundary'))
)
select check_no,check_name,case when ok then 'PASS' else 'FAIL' end as result
from checks order by check_no;
