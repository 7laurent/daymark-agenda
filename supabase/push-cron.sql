-- Run after deploying daymark-push. The secret is generated inside Vault.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $p$ begin
  if not exists(select 1 from vault.secrets where name='daymark_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'daymark_cron_secret');
  end if;
end; $p$;

create or replace function public.daymark_verify_cron(candidate text)
returns boolean language sql security definer set search_path=public as $f$
  select exists(select 1 from vault.decrypted_secrets
    where name='daymark_cron_secret' and decrypted_secret=candidate);
$f$;
revoke all on function public.daymark_verify_cron(text) from public, anon, authenticated;
grant execute on function public.daymark_verify_cron(text) to service_role;

select cron.schedule('daymark-push', '* * * * *', $job$
  select net.http_post(
    url := 'https://ztvbjdpftsxanqtjbfix.supabase.co/functions/v1/daymark-push',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-daymark-cron',(select decrypted_secret from vault.decrypted_secrets where name='daymark_cron_secret' limit 1)
    ),
    body := '{}'::jsonb
  );
$job$);
