-- Smart Prottoyon V5: TEST ONLY. Run once, after 004 and 005.
-- Adds two narrowly scoped functions; no existing table, policy or row is changed.
-- Keep sp_private OUT of Supabase's exposed API schemas.
begin;

do $$
begin
  if to_regclass('public.sp_demo_applications') is null
    or to_regclass('public.sp_demo_certificates') is null
    or to_regclass('public.sp_demo_application_audit') is null
    or to_regclass('public.sp_service_catalog') is null
    or to_regprocedure('sp_private.demo_staff_union(text[])') is null then
    raise exception 'V5 foundation missing. Stop and verify 004 / 005.';
  end if;
end
$$;

-- Return only the current, MFA-verified, enrolled staff member's active union.
-- The existing V5 helper checks uid, aal2, enabled, role and active union.
-- No user-supplied ID or role; no arbitrary staff or union lookup.
create function sp_private.demo_staff_context()
returns table (union_id uuid, union_name text, staff_role text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.name, s.role
  from public.sp_staff s
  join public.sp_unions u on u.id = s.union_id
  where s.user_id = (select auth.uid())
    and s.enabled
    and u.id = sp_private.demo_staff_union(
      array['entrepreneur','secretary','administrator']::text[]
    )
$$;
revoke all on function sp_private.demo_staff_context() from public, anon, authenticated;
grant execute on function sp_private.demo_staff_context() to authenticated;

-- Data API RPC is invoker only; the narrow privileged helper remains private.
create function public.sp_demo_staff_context()
returns table (union_id uuid, union_name text, staff_role text)
language sql stable security invoker set search_path = ''
as $$
  select c.union_id, c.union_name, c.staff_role
  from sp_private.demo_staff_context() c
$$;
revoke all on function public.sp_demo_staff_context() from public, anon, authenticated;
grant execute on function public.sp_demo_staff_context() to authenticated;

notify pgrst, 'reload schema';
commit;
