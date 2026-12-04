begin;

-- Serialize resident submissions without rewriting existing request history.
create function app_private.guard_active_verification_request()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  profile_verified boolean;
  latest_status text;
begin
  if app_private.is_backend_writer() then return new; end if;

  select coalesce(p.barangay_verified_at, p.verified_at) is not null
    into profile_verified
    from public.profiles p
    where p.id = new.user_id
    for no key update;

  select v.status into latest_status
    from public.verifications v
    where v.user_id = new.user_id and v.status not in ('cancelled', 'skipped')
    order by v.created_at desc, v.id desc
    limit 1;

  if profile_verified or latest_status = 'approved' then
    raise exception 'Your profile is already barangay verified.';
  end if;

  if exists (
    select 1 from public.verifications v where v.user_id = new.user_id and v.status = 'pending'
  ) then
    raise exception 'You already have a pending verification request.';
  end if;

  return new;
end;
$$;
revoke all on function app_private.guard_active_verification_request() from public, anon, authenticated;

create trigger guard_verification_z_active_request
before insert on public.verifications
for each row execute function app_private.guard_active_verification_request();

create or replace function public.require_consumed_contact_otp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_phone text;
begin
  -- Server maintenance and seed imports run under an actual privileged role.
  if current_setting('role', true) in ('postgres', 'supabase_admin', 'service_role')
    or (current_setting('role', true) = 'none' and session_user in ('postgres', 'supabase_admin')) then
    return new;
  end if;

  if new.user_id is distinct from auth.uid() then
    raise exception 'Verification requests must belong to the signed-in user.';
  end if;

  if new.contact_otp_challenge_id is null then
    raise exception 'Confirm your contact number before submitting verification.';
  end if;

  select public.normalize_ph_mobile(p.phone) into profile_phone
    from public.profiles p where p.id = new.user_id;

  update public.contact_otp_challenges
  set consumed_at = now()
  where id = new.contact_otp_challenge_id
    and user_id = new.user_id
    and verified_at is not null
    and consumed_at is null
    and expires_at >= now()
    and phone_e164 = profile_phone
    and (provider_message_id is distinct from 'local_admin_test' or public.is_barangay_admin());

  if not found then
    raise exception 'Confirm your current contact number before submitting verification.';
  end if;
  return new;
end;
$$;
revoke all on function public.require_consumed_contact_otp() from public, anon, authenticated;

-- Evidence upload may finish on a different device after clients have read
-- the pending row. Publish a row update when the file metadata is committed.
create function app_private.notify_verification_files_uploaded()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.verifications v
  set updated_at = now()
  where v.status = 'pending'
    and v.id in (select verification_id from uploaded_files);
  return null;
end;
$$;
revoke all on function app_private.notify_verification_files_uploaded() from public, anon, authenticated;

create trigger notify_verification_files_uploaded
after insert on public.verification_files
referencing new table as uploaded_files
for each statement execute function app_private.notify_verification_files_uploaded();

-- Owners use request changes to refresh their RLS-filtered status snapshot.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'verifications'
    ) then
    alter publication supabase_realtime add table public.verifications;
  end if;
end;
$$;

commit;
