-- Read-only structural checks for 009. Run after 009 succeeds.
-- This does not insert/update/delete records and does not test live JWTs.
with checks(check_no,check_name,ok) as (
  select 1,'Live application table exists with RLS enabled',
    exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname='sp_applications' and c.relrowsecurity)
  union all
  select 2,'Application audit table exists with RLS enabled',
    exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname='sp_application_audit' and c.relrowsecurity)
  union all
  select 3,'Anonymous role cannot read citizen application records',
    not has_table_privilege('anon','public.sp_applications','SELECT')
  union all
  select 4,'Authenticated role can read only through RLS',
    has_table_privilege('authenticated','public.sp_applications','SELECT')
    and not has_table_privilege('authenticated','public.sp_applications','UPDATE')
    and not has_table_privilege('authenticated','public.sp_applications','INSERT')
  union all
  select 5,'Union-scoped application read policy exists',
    exists(select 1 from pg_policies where schemaname='public'
      and tablename='sp_applications' and policyname='sp_applications_staff_read')
  union all
  select 6,'Officer-only audit read policy exists',
    exists(select 1 from pg_policies where schemaname='public'
      and tablename='sp_application_audit' and policyname='sp_application_audit_officer_read')
  union all
  select 7,'Public directory and service RPCs are executable by anon',
    has_function_privilege('anon','public.sp_public_directory()','EXECUTE')
    and has_function_privilege('anon','public.sp_public_services()','EXECUTE')
  union all
  select 8,'Staff context and decision RPCs are executable by authenticated',
    has_function_privilege('authenticated','public.sp_staff_context()','EXECUTE')
    and has_function_privilege('authenticated','public.sp_staff_transition_application(uuid,text,text)','EXECUTE')
  union all
  select 9,'Public rate limit RPC is service-role only',
    has_function_privilege('service_role','public.sp_consume_public_rate_limit(text,text,integer,integer)','EXECUTE')
    and not has_function_privilege('anon','public.sp_consume_public_rate_limit(text,text,integer,integer)','EXECUTE')
    and not has_function_privilege('authenticated','public.sp_consume_public_rate_limit(text,text,integer,integer)','EXECUTE')
  union all
  select 10,'Private staff resolver is SECURITY DEFINER with fixed search_path',
    exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='sp_private' and p.proname='current_staff_union'
        and p.prosecdef and 'search_path=""'=any(p.proconfig))
)
select check_no,check_name,case when ok then 'PASS' else 'FAIL' end as result
from checks order by check_no;
