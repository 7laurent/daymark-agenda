-- Run in the SQL Editor after deploying daymark-push.
-- Create the Vault secret daymark_cron_secret first. Its value must match
-- DAYMARK_CRON_SECRET in the Edge Function secrets.
create extension if not exists pg_cron;
create extension if not exists pg_net;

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
