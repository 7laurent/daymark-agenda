// Public VAPID key only. Set this after generating the server's key pair.
const DAYMARK_VAPID_PUBLIC_KEY = 'BJiDSge7FD6EgTDDdedGX98ubuHZ-kK6jNTzD3HPdP0pM-ULV4pqoSUkEQ2hedpEJRUFnpDtk_YO2ORAmdfokZ8';

async function confirmTaskStart(task) {
  const now = new Date();
  if (task.started || task.done) return;
  if (currentUser && supabaseClient) {
    task.started=true;
    task.startConfirmationResponse='started';
    task.startNotificationSentAt=now.toISOString();
    const {error} = await supabaseClient.from('tasks').update({
      started:true, start_confirmation_response:'started',
      start_confirmed_at:now.toISOString(), start_notification_sent_at:now.toISOString()
    }).eq('id',task.id).eq('user_id',currentUser.id);
    if (error) {
      task.started=false;task.startConfirmationResponse=null;task.startNotificationSentAt=null;
      toast('Début non enregistré : '+error.message);await loadRemoteTasks();return;
    }
    task.started=true;
    task.startConfirmationResponse='started';
    task.startConfirmedAt=now.toISOString();
    task.startNotificationSentAt=now.toISOString();
    await loadRemoteTasks();
    toast('Début confirmé. Horaires ajustés si nécessaire.');
    return;
  }
  task.started = true;
  task.startConfirmationResponse = 'started';
  task.startConfirmedAt = now.toISOString();
  task.startNotificationSentAt = now.toISOString();
  // The database applies the same shift for signed-in accounts.
  if (!currentUser && task.startAt) {
    const original = new Date(task.startAt).getTime();
    const delay = Math.max(0, now.getTime() - original);
    if (delay) {
      for (const item of tasks) {
        if (item !== task && (item.done || item.started || !item.startAt || new Date(item.startAt).getTime() < original)) continue;
        for (const field of ['startAt','endAt','dueAt','validationAt','remindAt']) {
          if (item[field]) item[field] = new Date(new Date(item[field]).getTime() + delay).toISOString();
        }
        if (item.startAt) {
          item.dateValue = dateInputValue(item.startAt);
          item.date = new Intl.DateTimeFormat(calendarLocale,{day:'numeric',month:'short',timeZone:calendarTimeZone}).format(new Date(item.startAt));
        }
        item.reminded = false;
        item.startNotificationSentAt = null;
        item.validationSentAt = null;
      }
    }
  }
  await persistTasks();
  if (currentUser) await loadRemoteTasks();
  toast('Début confirmé. Horaires ajustés si nécessaire.');
}

let avatarRevision = 0;
let avatarPreview = '';
refreshProfileAvatar = async function(user) {
  const revision = ++avatarRevision;
  const elements = [document.getElementById('userAvatar'), document.getElementById('settingsAvatar')];
  const meta = user?.user_metadata || {};
  const initial = (meta.first_name || user?.email || 'L').trim().charAt(0).toUpperCase();
  let url = avatarPreview || '';
  if (!url && meta.avatar_path && supabaseClient) {
    try {
      const {data} = await supabaseClient.storage.from('avatars').createSignedUrl(meta.avatar_path, 3600);
      url = data?.signedUrl || '';
    } catch {}
  }
  if (revision !== avatarRevision || user?.id !== currentUser?.id) return;
  for (const element of elements) {
    if (!element) continue;
    element.replaceChildren();
    if (url) {
      const image = document.createElement('img');
      image.alt = 'Photo de profil';
      image.onerror = () => { if (element.contains(image)) element.textContent = initial; };
      image.src = url;
      element.append(image);
    } else element.textContent = initial;
  }
};
uploadProfilePhoto = async function(file) {
  if (!file || !currentUser || !supabaseClient) return;
  const msg = document.getElementById('settingsMessage');
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2097152) {
    msg.textContent = 'Choisis une image JPG, PNG ou WebP de 2 Mo maximum.';
    return;
  }
  const userId = currentUser.id;
  if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  avatarPreview = URL.createObjectURL(file);
  void refreshProfileAvatar(currentUser);
  msg.textContent = 'Envoi de la photo…';
  const ext = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  const path = userId + '/' + crypto.randomUUID() + '.' + ext;
  try {
    const {error: uploadError} = await supabaseClient.storage.from('avatars').upload(path, file, {contentType:file.type});
    if (uploadError) throw uploadError;
    if (currentUser?.id !== userId) return;
    const {data,error} = await supabaseClient.auth.updateUser({data:{...currentUser.user_metadata, avatar_path:path}});
    if (error) throw error;
    currentUser = data.user;
    URL.revokeObjectURL(avatarPreview);
    avatarPreview = '';
    await refreshProfileAvatar(currentUser);
    msg.textContent = 'Photo de profil enregistrée.';
  } catch (error) {
    URL.revokeObjectURL(avatarPreview);
    avatarPreview = '';
    await refreshProfileAvatar(currentUser);
    msg.textContent = 'Photo non enregistrée. Vérifie le stockage avatars dans Supabase. ' + (error.message || '');
  }
};

const pushPanel = document.createElement('div');
pushPanel.className = 'settings-password-section';
pushPanel.innerHTML = '<h3>Notifications</h3><p id="pushStatus" aria-live="polite"></p><button type="button" class="settings-secondary" id="enablePush">Activer les notifications</button> <button type="button" class="settings-secondary" id="disablePush">Désactiver</button>';
document.getElementById('settingsPreferencesPanel').append(pushPanel);
let pushActive = false;
const pushStatus = document.getElementById('pushStatus');
function vapidBytes(key) {
  const raw = atob((key + '='.repeat((4-key.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function refreshPushStatus() {
  pushActive = false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    pushStatus.textContent = 'Notifications push indisponibles ici. Sur iPhone, ajoute Daymark à l’écran d’accueil.';
    return;
  }
  if (!DAYMARK_VAPID_PUBLIC_KEY) {
    pushStatus.textContent = 'Configuration du serveur de notifications nécessaire.';
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub && currentUser && supabaseClient) {
    const {data} = await supabaseClient.from('push_subscriptions').select('id').eq('endpoint',sub.endpoint).maybeSingle();
    pushActive = !!data;
  }
  pushStatus.textContent = pushActive ? 'Notifications activées sur cet appareil.' : 'Notifications désactivées sur cet appareil.';
}
document.getElementById('enablePush').onclick = async () => {
  try {
    if (!currentUser || !supabaseClient) throw new Error('Connecte-toi d’abord.');
    if (!DAYMARK_VAPID_PUBLIC_KEY) throw new Error('Configure d’abord le serveur de notifications.');
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Notifications push indisponibles sur cet appareil.');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Autorise les notifications dans les réglages du navigateur.');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:vapidBytes(DAYMARK_VAPID_PUBLIC_KEY)});
    const {error} = await supabaseClient.from('push_subscriptions').upsert({user_id:currentUser.id, endpoint:sub.endpoint, subscription:sub.toJSON()}, {onConflict:'endpoint'});
    if (error) throw error;
    await refreshPushStatus();
  } catch (error) { pushStatus.textContent = error.message; }
};
document.getElementById('disablePush').onclick = async () => {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub && currentUser && supabaseClient) {
      const {error} = await supabaseClient.from('push_subscriptions').delete().eq('endpoint',sub.endpoint);
      if (error) throw error;
      await sub.unsubscribe();
    }
    await refreshPushStatus();
  } catch (error) { pushStatus.textContent = error.message; }
};
document.getElementById('preferencesTab').addEventListener('click', () => void refreshPushStatus());
const feedbackPanel = document.createElement('div');
feedbackPanel.className = 'formrow';
feedbackPanel.innerHTML = '<label for="noticeSound">Son dans Daymark</label><select id="noticeSound"><option value="system">Réglages du téléphone</option><option value="soft">Tonalité douce</option><option value="bright">Tonalité claire</option><option value="none">Aucun son dans Daymark</option></select><label class="checkrow"><input id="noticeVibrate" type="checkbox"> Vibration dans Daymark si disponible</label><small>Les notifications reçues hors de Daymark suivent les réglages du téléphone.</small>';
pushPanel.append(feedbackPanel);
const soundChoice = document.getElementById('noticeSound');
const vibrationChoice = document.getElementById('noticeVibrate');
soundChoice.value = localStorage.getItem('daymark.noticeSound') || 'system';
vibrationChoice.checked = localStorage.getItem('daymark.noticeVibrate') === 'true';
soundChoice.onchange = () => localStorage.setItem('daymark.noticeSound',soundChoice.value);
vibrationChoice.onchange = () => localStorage.setItem('daymark.noticeVibrate',String(vibrationChoice.checked));
let noticeAudio;
notificationFeedback = function() {
  if (vibrationChoice.checked && navigator.vibrate) navigator.vibrate([150,80,150]);
  if (!['soft','bright'].includes(soundChoice.value)) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    noticeAudio ||= new AudioContextClass();
    if (noticeAudio.state !== 'running') return;
    const oscillator = noticeAudio.createOscillator(), gain = noticeAudio.createGain();
    const now = noticeAudio.currentTime;
    oscillator.frequency.value = soundChoice.value === 'soft' ? 520 : 820;
    gain.gain.setValueAtTime(0.0001,now);
    gain.gain.exponentialRampToValueAtTime(0.08,now+0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+0.3);
    oscillator.connect(gain).connect(noticeAudio.destination);
    oscillator.start(now); oscillator.stop(now+0.32);
  } catch {}
};
document.addEventListener('pointerdown', () => {
  if (noticeAudio?.state === 'suspended') void noticeAudio.resume().catch(() => {});
});
const originalSignOut = document.getElementById('signOutConfirm').onclick;
document.getElementById('signOutConfirm').onclick = async function(event) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub && currentUser && supabaseClient) {
      const {error} = await supabaseClient.from('push_subscriptions').delete().eq('endpoint',sub.endpoint);
      if (error) throw error;
      await sub.unsubscribe();
    }
    pushActive = false;
    await originalSignOut.call(this,event);
  } catch { toast('Impossible de désactiver les notifications de cet appareil. Réessaie.'); }
};
const originalScheduleCheck = scheduleReminderCheck;
scheduleReminderCheck = function() {
  if (!pushActive) originalScheduleCheck();
  reconcileTaskNotices();
};
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.type !== 'daymark-notice') return;
  const task = tasks.find(t => t.id === e.data.taskId);
  if (!task) return;
  if ((e.data.kind === 'start' || e.data.kind === 'retry') && task.started) reconcileTaskNotices();
  else if (e.data.kind === 'start' || e.data.kind === 'retry') queueStartNotice(task);
  else if (e.data.kind === 'end') queueValidation(task);
  else showTaskDetails(task.id);
});
async function openPushTask() {
  const params = new URLSearchParams(location.search);
  const id = params.get('noticeTask');
  if (!id || !currentUser) return;
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  const kind = params.get('noticeKind');
  if ((kind === 'start' || kind === 'retry') && !task.started && !task.done) queueStartNotice(task);
  else if ((kind === 'end' || ((kind === 'start' || kind === 'retry') && task.started && task.validationAt && new Date(task.validationAt).getTime()<=Date.now())) && !task.done) queueValidation(task);
  else showTaskDetails(id);
  params.delete('noticeTask'); params.delete('noticeKind');
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
}
// Wait for the account and its tasks to finish loading.
let pushOpenChecks = 0;
const pushOpenTimer = setInterval(() => {
  void openPushTask();
  if (++pushOpenChecks > 60 || !new URLSearchParams(location.search).has('noticeTask')) clearInterval(pushOpenTimer);
}, 1000);
setTimeout(() => void refreshPushStatus().catch(() => {}), 1500);
supabaseClient?.auth.onAuthStateChange(() => {
  setTimeout(() => void refreshPushStatus().catch(() => {}), 0);
});

// Task history in settings
(() => {
  const tabs = document.querySelector('#settingsModal .settings-tabs');
  if (!tabs) return;
  const english = () => interfaceLanguage === 'en';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-secondary';
  button.textContent = english() ? 'Task history' : 'Historique des tâches';
  tabs.append(button);
  const overlay = document.createElement('div');
  overlay.className = 'modal-back';
  overlay.style.zIndex = '1000';
  overlay.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="historyTitle" style="width:min(560px,94vw);max-height:85vh;overflow:auto"><h2 id="historyTitle"></h2><p id="historyIntro"></p><label for="historyFilter" id="historyFilterLabel"></label><select id="historyFilter" style="display:block;width:100%;padding:10px;margin:8px 0 16px;border:1px solid #8792a455;border-radius:8px;background:transparent;color:inherit"></select><div id="historyList" style="display:grid;gap:10px"></div><div class="modal-actions"><button type="button" id="historyClose"></button></div></section>';
  document.body.append(overlay);
  const filter = overlay.querySelector('#historyFilter');
  const list = overlay.querySelector('#historyList');
  function render() {
    const en = english();
    const labels = en ? ['All tasks','Completed','In progress','To do'] : ['Toutes les tâches','Terminées','En cours','À effectuer'];
    const values = ['all','done','started','todo'];
    const selected = filter.value || 'all';
    filter.replaceChildren(...labels.map((label,i) => {
      const option = document.createElement('option');
      option.value = values[i]; option.textContent = label; return option;
    }));
    filter.value = selected;
    overlay.querySelector('#historyTitle').textContent = en ? 'Task history' : 'Historique des tâches';
    overlay.querySelector('#historyIntro').textContent = en ? 'Your recorded tasks, most recent first.' : 'Tes tâches enregistrées, de la plus récente à la plus ancienne.';
    overlay.querySelector('#historyFilterLabel').textContent = en ? 'Filter by status' : 'Filtrer par état';
    overlay.querySelector('#historyClose').textContent = en ? 'Close' : 'Fermer';
    button.textContent = en ? 'Task history' : 'Historique des tâches';
    const stamp = t => new Date(t.startAt || t.dueAt || t.dateValue || 0).getTime() || 0;
    const rows = [...tasks].filter(t => selected === 'all' || (selected === 'done' ? t.done : selected === 'started' ? !t.done && t.started : !t.done && !t.started)).sort((a,b) => stamp(b)-stamp(a));
    list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.textContent = en ? 'No tasks to display.' : 'Aucune tâche à afficher.';
      list.append(empty); return;
    }
    for (const task of rows) {
      const item = document.createElement('details');
      item.style.cssText = 'border:1px solid #8792a455;border-radius:10px;padding:12px;overflow-wrap:anywhere';
      const summary = document.createElement('summary');
      summary.style.cursor = 'pointer';
      const status = task.done ? labels[1] : task.started ? labels[2] : labels[3];
      const priority = (en ? {high:'Urgent',normal:'Normal',low:'Low'} : {high:'Urgente',normal:'Normale',low:'Faible'})[task.priorityLevel] || '';
      summary.textContent = task.title + ' · ' + status;
      const meta = document.createElement('p');
      const date = stamp(task) ? new Intl.DateTimeFormat(en ? 'en-GB' : 'fr-FR',{dateStyle:'medium',timeZone:calendarTimeZone}).format(stamp(task)) : '—';
      meta.textContent = [date,displayTime(task),task.list,priority].filter(Boolean).join(' · ');
      const description = document.createElement('p');
      description.style.whiteSpace = 'pre-wrap';
      description.textContent = task.description || (en ? 'No description.' : 'Aucune description.');
      item.append(summary,meta,description); list.append(item);
    }
  }
  function close() { overlay.classList.remove('show'); button.focus(); }
  button.onclick = () => { render(); overlay.classList.add('show'); filter.focus(); };
  filter.onchange = render;
  overlay.querySelector('#historyClose').onclick = close;
  overlay.onclick = event => { if (event.target === overlay) close(); };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && overlay.classList.contains('show')) {
      event.stopPropagation(); close();
    }
  }, true);
})();

// Convert camera photos to a compact format accepted by private storage.
const uploadCompatiblePhoto = uploadProfilePhoto;
uploadProfilePhoto = async function(file) {
  if (!file || !currentUser) return;
  const msg = document.getElementById('settingsMessage');
  if (file.size > 30 * 1024 * 1024) {
    msg.textContent = 'Choisis une photo de moins de 30 Mo.';
    return;
  }
  msg.textContent = 'Préparation de la photo…';
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await new Promise((resolve,reject) => { image.onload=resolve; image.onerror=reject; });
    const scale = Math.min(1, 768 / Math.max(image.naturalWidth,image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image');
    ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',0.88));
    if (!blob) throw new Error('Image');
    await uploadCompatiblePhoto(new File([blob],'profil.jpg',{type:'image/jpeg'}));
  } catch {
    msg.textContent = 'Impossible de lire cette photo. Essaie une image JPG ou PNG.';
  } finally { URL.revokeObjectURL(url); }
};

// Reconcile after the app resumes or tasks are loaded from another device.
function reconcileTaskNotices() {
  if(document.visibilityState==='hidden'||document.getElementById('authModal')?.classList.contains('show'))return;
  if(currentStartNotice){
    const shown=tasks.find(t=>t.id===currentStartNotice);
    if(!shown||shown.started||shown.done||shown.startConfirmationResponse==='started')closeStartNotice();
  }
  const now=Date.now();
  for(const task of tasks){
    if(task.started&&!task.done&&!task.validationResponse&&task.validationAt&&new Date(task.validationAt).getTime()<=now){
      queueValidation(task);
    }
  }
}
const loadTasksForNotices=loadRemoteTasks;
loadRemoteTasks=async function(){
  await loadTasksForNotices();
  setTimeout(reconcileTaskNotices,0);
};
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible')return;
  if(currentUser&&supabaseClient)void loadRemoteTasks();
  else reconcileTaskNotices();
});
window.addEventListener('pageshow',()=>setTimeout(reconcileTaskNotices,0));
const mobilePushHint = document.createElement('div');
mobilePushHint.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;max-width:420px;margin:auto;z-index:80;background:#14213b;color:white;padding:14px;border-radius:14px;box-shadow:0 6px 25px #0003;font:14px system-ui;display:none';
mobilePushHint.innerHTML='<span>Active les notifications pour recevoir tes rappels en veille.</span> <button type="button" style="background:#ff681e;color:white;border:0;border-radius:8px;padding:8px 12px;margin:5px">Configurer</button> <button type="button" aria-label="Masquer" style="background:transparent;color:white;border:0;padding:8px">×</button>';
document.body.append(mobilePushHint);
mobilePushHint.children[1].onclick=()=>openSettings('preferences');
mobilePushHint.children[2].onclick=()=>{mobilePushHint.style.display='none';sessionStorage.setItem('daymark.hidePushHint','1')};
const refreshPushStatusBase=refreshPushStatus;
refreshPushStatus=async function() {
  try { await refreshPushStatusBase(); }
  finally {
    const mobile=matchMedia('(max-width: 800px)').matches;
    mobilePushHint.style.display=mobile && currentUser && !pushActive && !sessionStorage.getItem('daymark.hidePushHint') ? 'block' : 'none';
    if (!window.isSecureContext) pushStatus.textContent='Ouvre Daymark avec son lien HTTPS.';
    else if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches)
      pushStatus.textContent='Sur iPhone, ajoute Daymark à l’écran d’accueil depuis Safari, puis ouvre cette icône pour activer les notifications.';
  }
};
