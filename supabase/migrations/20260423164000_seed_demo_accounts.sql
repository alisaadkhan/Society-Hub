-- Seed Demo Accounts and assign Roles
-- This migration populates the demo accounts with password 'Demo!2345'
-- and assigns them to the default Society 'NUST Tech Society'.

DO $$
DECLARE
  v_univ_id UUID := '11111111-1111-1111-1111-111111111111';
  v_soc_id UUID := '22222222-2222-2222-2222-222222222222';
  
  v_admin UUID := gen_random_uuid();
  v_president UUID := gen_random_uuid();
  v_vp UUID := gen_random_uuid();
  v_accountant UUID := gen_random_uuid();
  v_secretary UUID := gen_random_uuid();
  v_event UUID := gen_random_uuid();
  v_media UUID := gen_random_uuid();
  v_intern UUID := gen_random_uuid();
  v_member UUID := gen_random_uuid();
BEGIN
  -- 1. Insert University if not exists
  IF NOT EXISTS (SELECT 1 FROM public.universities WHERE id = v_univ_id) THEN
    INSERT INTO public.universities (id, name, domain) 
    VALUES (v_univ_id, 'National University of Sciences & Technology', 'nust.edu.pk');
  END IF;

  -- 2. Insert Society if not exists
  IF NOT EXISTS (SELECT 1 FROM public.societies WHERE id = v_soc_id) THEN
    INSERT INTO public.societies (id, name, university_id, status) 
    VALUES (v_soc_id, 'NUST Tech Society', v_univ_id, 'ACTIVE');
  END IF;

  -- 3. Delete existing demo accounts if they somehow exist to avoid conflict
  DELETE FROM auth.users WHERE email IN (
    'admin@nust.edu.pk', 'president@nust.edu.pk', 'vp@nust.edu.pk', 
    'accountant@nust.edu.pk', 'secretary@nust.edu.pk', 'events@nust.edu.pk', 
    'media@nust.edu.pk', 'intern@nust.edu.pk', 'member@nust.edu.pk'
  );

  -- 4. Insert into auth.users
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, 
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token
  )
  VALUES 
  (v_admin, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Admin Demo"}', now(), now(), ''),
  (v_president, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'president@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"President Demo"}', now(), now(), ''),
  (v_vp, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vp@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"VP Demo"}', now(), now(), ''),
  (v_accountant, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'accountant@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Accountant Demo"}', now(), now(), ''),
  (v_secretary, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'secretary@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Secretary Demo"}', now(), now(), ''),
  (v_event, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'events@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Event Manager Demo"}', now(), now(), ''),
  (v_media, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'media@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Media Head Demo"}', now(), now(), ''),
  (v_intern, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'intern@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Intern Demo"}', now(), now(), ''),
  (v_member, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member@nust.edu.pk', extensions.crypt('Demo!2345', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Member Demo"}', now(), now(), '');

  -- 5. The handle_new_user trigger creates profiles and user_roles automatically.
  -- We just need to update their society_id and the appropriate roles.
  
  -- Update Profiles
  UPDATE public.profiles SET society_id = v_soc_id WHERE id IN (
    v_admin, v_president, v_vp, v_accountant, v_secretary, v_event, v_media, v_intern, v_member
  );

  -- Update Roles
  UPDATE public.user_roles SET role = 'SUPER_ADMIN', society_id = v_soc_id WHERE user_id = v_admin;
  UPDATE public.user_roles SET role = 'PRESIDENT', society_id = v_soc_id WHERE user_id = v_president;
  UPDATE public.user_roles SET role = 'VP', society_id = v_soc_id WHERE user_id = v_vp;
  UPDATE public.user_roles SET role = 'ACCOUNTANT', society_id = v_soc_id WHERE user_id = v_accountant;
  UPDATE public.user_roles SET role = 'SECRETARY', society_id = v_soc_id WHERE user_id = v_secretary;
  UPDATE public.user_roles SET role = 'EVENT_MANAGER', society_id = v_soc_id WHERE user_id = v_event;
  UPDATE public.user_roles SET role = 'MEDIA_HEAD', society_id = v_soc_id WHERE user_id = v_media;
  UPDATE public.user_roles SET role = 'INTERN', society_id = v_soc_id WHERE user_id = v_intern;
  UPDATE public.user_roles SET role = 'MEMBER', society_id = v_soc_id WHERE user_id = v_member;

END $$;
