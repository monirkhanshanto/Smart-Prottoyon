-- TEST ONLY: manual enrollment by the authorized project owner in SQL Editor.
-- First create a NEW, separate test Auth user with a verified/confirmed email
-- under Authentication > Users. Choose a unique password; never paste it here.
-- Run this template once per test account AFTER setting v_user_id and v_role.
-- Do not use the existing Super Admin UID or an official's real identity.
-- No existing staff membership is modified. Placeholder fails closed.
begin;
do $$
declare
  v_user_id uuid := null;
  v_role text := 'administrator';
  v_union uuid;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Set the NEW test Auth user UID before running.';
  end if;
  if v_role is null or v_role not in ('entrepreneur','secretary','administrator') then
    raise exception 'Choose one supported test staff role.';
  end if;
  if to_regprocedure('public.sp_demo_staff_context()') is null then
    raise exception 'Run 006 first.';
  end if;
  if not exists (
    select 1 from auth.users where id = v_user_id and email_confirmed_at is not null
  ) then
    raise exception 'Test Auth user not found or email is not confirmed.';
  end if;
  if exists (select 1 from public.sp_staff where user_id = v_user_id) then
    raise exception 'This user already has a staff role. No changes made.';
  end if;
  select id into strict v_union from public.sp_unions
    where name = '১০নং সিধলা ইউনিয়ন পরিষদ'
      and district = 'ময়মনসিংহ' and upazila = 'গৌরীপুর'
      and status = 'active';
  v_name := case v_role
    when 'entrepreneur' then 'পরীক্ষামূলক উদ্যোক্তা'
    when 'secretary' then 'পরীক্ষামূলক সচিব'
    when 'administrator' then 'পরীক্ষামূলক প্রশাসক'
  end;
  insert into public.sp_staff (user_id, display_name, role, union_id, enabled)
    values (v_user_id, v_name, v_role, v_union, true);
end
$$;
commit;
