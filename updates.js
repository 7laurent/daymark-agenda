// Public VAPID key only. Set this after generating the server's key pair.
const DAYMARK_VAPID_PUBLIC_KEY = 'BJiDSge7FD6EgTDDdedGX98ubuHZ-kK6jNTzD3HPdP0pM-ULV4pqoSUkEQ2hedpEJRUFnpDtk_YO2ORAmdfokZ8';

async function confirmTaskStart(task) {
  const now = new Date();
  task.started = true;
  task.startConfirmationResponse = 'started';
  task.startConfirmedAt = now.toISOString();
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
};
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.type !== 'daymark-notice') return;
  const task = tasks.find(t => t.id === e.data.taskId);
  if (!task) return;
  if (e.data.kind === 'start' || e.data.kind === 'retry') queueStartNotice(task);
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
  else if (kind === 'end' && !task.done) queueValidation(task);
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
