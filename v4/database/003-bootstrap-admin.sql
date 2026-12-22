-- Run only AFTER creating and verifying the intended Super Admin in Supabase Auth.
-- Replace the UUID and display name below using the intended Auth user's UID.
-- Do NOT use the database password, service_role key, or OTP in SQL.
-- This template intentionally fails when the placeholder UUID has not been changed.
begin;
do $$
declare
  target_user uuid := '00000000-0000-0000-0000-000000000000';
  target_name text := 'Super Admin';
begin
  if target_user = '00000000-0000-0000-0000-000000000000' then
    raise exception 'Replace the placeholder UUID with the verified Auth user UID first';
  end if;
  if not exists (select 1 from auth.users where id=target_user and email is not null and email_confirmed_at is not null) then
    raise exception 'The selected Auth user must exist and have verified email';
  end if;
  if exists (select 1 from public.sp_staff where role='superadmin') then
    raise exception 'A Super Admin is already present. Do not rerun bootstrap';
  end if;
  insert into public.sp_staff(user_id,display_name,role,union_id,enabled)
  values(target_user,target_name,'superadmin',null,true);
end $$;
commit;
