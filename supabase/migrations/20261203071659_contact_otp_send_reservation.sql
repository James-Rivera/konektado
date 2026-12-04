-- Concurrent Edge Function calls can both pass the read-side cooldown. Serialize
-- SMS challenge creation per resident before either caller sends to the provider.
create function app_private.guard_contact_otp_send_cooldown()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  -- Pre-verified proofs are created without contacting the SMS provider.
  if new.verified_at is not null then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('contact-otp-send:' || new.user_id::text, 0)
  );

  if exists (
    select 1
    from public.contact_otp_challenges as challenge
    where challenge.user_id = new.user_id
      and challenge.provider_message_id is distinct from 'auth_phone_confirmed'
      and challenge.sent_at > pg_catalog.clock_timestamp() - interval '60 seconds'
  ) then
    raise sqlstate 'PT429' using message = 'A contact OTP send is already reserved.';
  end if;

  return new;
end;
$function$;

revoke all on function app_private.guard_contact_otp_send_cooldown() from public, anon, authenticated;

create trigger guard_contact_otp_send_cooldown
before insert on public.contact_otp_challenges
for each row execute function app_private.guard_contact_otp_send_cooldown();
