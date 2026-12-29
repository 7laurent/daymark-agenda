import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Missing server configuration");
  return value;
};
const allowedEndpoint = (endpoint: string) => {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && ["push.apple.com", "fcm.googleapis.com",
      "updates.push.services.mozilla.com", "notify.windows.com"].some(
        host => url.hostname === host || url.hostname.endsWith("." + host));
  } catch { return false; }
};

Deno.serve(async req => {
  if (req.method !== "POST" || !req.headers.get("x-daymark-cron")) return new Response("Forbidden", { status: 403 });
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const {data: authorized, error: authError} = await db.rpc("daymark_verify_cron", {candidate: req.headers.get("x-daymark-cron")});
    if (authError || !authorized) return new Response("Forbidden", {status:403});
    webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
    const { data: events, error } = await db.rpc("claim_daymark_push");
    if (error) throw error;
    for (const event of events || []) {
      const { data: task, error: taskError } = await db.from("tasks").select("*").eq("id", event.task_id).maybeSingle();
      if (taskError) continue;
      const stale = !task || task.completed ||
        (["start", "retry", "reminder"].includes(event.kind) &&
          (task.started || new Date(task.start_at).getTime() !== new Date(event.anchor).getTime())) ||
        (event.kind === "end" && (task.validation_response || !task.validation_at ||
          new Date(task.validation_at).getTime() !== new Date(event.anchor).getTime()));
      let ok = true;
      if (!stale) {
        const { data: subs, error: subError } = await db.from("push_subscriptions").select("*").eq("user_id", event.user_id);
        if (subError) continue;
        const titles: Record<string,string> = {start:"C’est l’heure de commencer", retry:"As-tu commencé ?", reminder:"Une tâche approche", end:"La tâche est-elle terminée ?"};
        const payload = JSON.stringify({ title: titles[event.kind] || "Daymark",
          body: task.title + (task.description ? "\n" + task.description : ""),
          taskId: task.id, kind: event.kind });
        for (const sub of subs || []) {
          if (!allowedEndpoint(sub.endpoint)) continue;
          try { await webpush.sendNotification(sub.subscription, payload, { TTL: 3600 }); }
          catch (err) {
            const status = (err as {statusCode?:number}).statusCode;
            if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", sub.id);
            else ok = false;
          }
        }
      }
      if (ok) await db.from("push_events").update({delivered_at:new Date().toISOString(), lease_until:null}).eq("id", event.id);
    }
    return Response.json({ processed: events?.length || 0 });
  } catch { return new Response("Notification service unavailable", {status:500}); }
});
