-- Run against the disposable test database after applying the migrations.
\set ON_ERROR_STOP on
begin;

create function pg_temp.expect_verification_denied(statement text, expected text)
returns void language plpgsql security invoker as $$
begin
  begin
    execute statement;
  exception when raise_exception then
    if sqlerrm = expected then return; end if;
    raise;
  end;
  raise exception 'Expected verification submission to be denied.';
end;
$$;
grant execute on function pg_temp.expect_verification_denied(text, text) to authenticated;

insert into auth.users(id, email) values
  ('a1000000-0000-4000-8000-000000000001', 'verification-admin-a@example.test'),
  ('a1000000-0000-4000-8000-000000000002', 'verification-admin-b@example.test');
insert into public.profiles(id, phone) values
  ('a1000000-0000-4000-8000-000000000001', '09123456781'),
  ('a1000000-0000-4000-8000-000000000002', '09123456782');
insert into public.user_roles(user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'barangay_admin'),
  ('a1000000-0000-4000-8000-000000000002', 'barangay_admin');
insert into public.contact_otp_challenges(id,user_id,phone_e164,code_hash,expires_at,verified_at,provider_message_id) values
  ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','639123456781','fixture',now()+interval '5 minutes',now(),'local_admin_test'),
  ('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001','639123456781','fixture',now()+interval '5 minutes',now(),'fixture'),
  ('a2000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000002','639123456782','fixture',now()+interval '5 minutes',now(),'local_admin_test');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select pg_temp.expect_verification_denied($q$insert into public.verifications(user_id) values(auth.uid())$q$,
  'Confirm your contact number before submitting verification.');
insert into public.verifications(id,user_id,contact_otp_challenge_id)
values ('a3000000-0000-4000-8000-000000000001',auth.uid(),'a2000000-0000-4000-8000-000000000001');
select pg_temp.expect_verification_denied($q$insert into public.verifications(user_id,contact_otp_challenge_id)
  values(auth.uid(),'a2000000-0000-4000-8000-000000000002')$q$,
  'You already have a pending verification request.');
select public.cancel_incomplete_verification_request('a3000000-0000-4000-8000-000000000001');
insert into public.verifications(user_id,contact_otp_challenge_id)
values (auth.uid(),'a2000000-0000-4000-8000-000000000002');

reset role;
create temporary table verification_upload_notifications (verification_id uuid);
grant insert, select on verification_upload_notifications to authenticated;
create function pg_temp.record_verification_upload_notification()
returns trigger language plpgsql as $$
begin
  insert into pg_temp.verification_upload_notifications values (new.id);
  return new;
end;
$$;
create trigger test_verification_upload_notification
after update on public.verifications
for each row execute function pg_temp.record_verification_upload_notification();

delete from public.user_roles where user_id = 'a1000000-0000-4000-8000-000000000001' and role = 'barangay_admin';
set local role authenticated;
insert into public.verification_files(verification_id,file_type,file_path)
select id, 'certification', user_id::text || '/' || id::text || '/fixture-only.jpg'
from public.verifications where user_id = auth.uid() and status = 'pending';
do $$
begin
  if (select count(*) from pg_temp.verification_upload_notifications) <> 1 then
    raise exception 'A resident upload did not notify the parent pending request.';
  end if;
end;
$$;

reset role;
delete from public.user_roles where user_id = 'a1000000-0000-4000-8000-000000000002' and role = 'barangay_admin';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select pg_temp.expect_verification_denied($q$insert into public.verifications(user_id,contact_otp_challenge_id)
  values(auth.uid(),'a2000000-0000-4000-8000-000000000003')$q$,
  'Confirm your current contact number before submitting verification.');
do $$
begin
  if exists(select 1 from public.verifications where user_id = 'a1000000-0000-4000-8000-000000000001') then
    raise exception 'Another resident was able to read private verification history.';
  end if;
end;
$$;

rollback;
