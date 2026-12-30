(() => {
  const media = matchMedia('(max-width:760px), (max-width:960px) and (pointer:coarse)');
  const root = document.createElement('div');
  root.id = 'daymarkMobile';
  document.body.append(root);
  const paths = {
    menu:'M3 6h18M3 12h18M3 18h18', tasks:'M4 12l4 4L20 4M4 21h16',
    calendar:'M4 6h16v15H4zM8 3v6M16 3v6M4 11h16',
    settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2l9 5v10l-9 5-9-5V7z',
    search:'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l6 6',
    plus:'M12 4v16M4 12h16', flag:'M5 21V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0',
    inbox:'M4 5h16l2 12-3 3H5l-3-3zM2 15h6l2 3h4l2-3h6',
    bell:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4',
    palette:'M12 3a9 9 0 1 0 0 18h2c2 0 2-3 0-4s0-4 3-4h2c5-4 0-10-7-10z',
    history:'M3 12a9 9 0 1 0 3-7M3 3v6h6M12 7v5l4 2',
    person:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-5 3-8 8-8s8 3 8 8',
    clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2'
  };
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const el = (tag,cls,text) => {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!==undefined) node.textContent=text;
    return node;
  };
  const button = (cls,label,fn,svg) => {
    const b=el('button',cls);
    b.type='button'; b.setAttribute('aria-label',label);
    if(svg) b.innerHTML=icon(svg); else b.textContent=label;
    b.onclick=fn; return b;
  };
  let tab='tasks', scope='Inbox', day=new Date(), calendarMode='Jour', drawer=false, settingsPage='main';
  const dateKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const add = (d,n) => {const x=new Date(d);x.setDate(x.getDate()+n);return x};
  const monday = d => add(d,-((d.getDay()+6)%7));
  const locale = () => interfaceLanguage==='en'?'en-GB':'fr-FR';
  const fmt = (d,opts) => new Intl.DateTimeFormat(locale(),opts).format(d);
  const taskDay = t => {
    const value=t.startAt||t.dueAt;
    if(value) {const d=new Date(value);return Number.isNaN(d.getTime())?'':dateKey(d)}
    return t.dateValue||'';
  };
  const baseCategories = ['Travail','Personnel','Bien-être','Idées'];
  const categories = () => [...new Set([...baseCategories,
    ...(Array.isArray(currentUser?.user_metadata?.daymark_lists)?currentUser.user_metadata.daymark_lists:[]),
    ...tasks.map(t=>t.list).filter(Boolean)])];
  const go = next => {tab=next;drawer=false;settingsPage='main';render();window.scrollTo(0,0)};
  function head(title, action) {
    const h=el('header','dm-head');
    const profile=button('dm-icon dm-profile-trigger','Informations personnelles',()=>openSettings('personal'));
    const source=document.getElementById('userAvatar');
    const photo=source?.querySelector('img');
    if(photo) profile.append(photo.cloneNode());
    else profile.textContent=source?.textContent.trim()||'L';
    h.append(button('dm-icon','Ouvrir le menu',()=>{drawer=true;render()},'menu'),el('h1','',title),
      button('dm-icon','Rechercher',()=>document.getElementById('searchButton').click(),'search'),profile);
    return h;
  }
  function weekStrip(onSelect) {
    const strip=el('div','dm-week');
    const first=monday(day);
    for(let i=0;i<7;i++){
      const d=add(first,i), b=button('dm-day'+(dateKey(d)===dateKey(day)?' active':''),fmt(d,{dateStyle:'full'}),()=>onSelect(d));
      b.replaceChildren(el('span','',fmt(d,{weekday:'short'})),el('b','',String(d.getDate())));
      strip.append(b);
    }
    return strip;
  }
  function rowForTask(t) {
    const row=el('div','dm-row');
    const check=button('dm-check'+(t.done?' checked':''),t.done?'Marquer à faire':'Terminer la tâche',()=>{
      t.done=!t.done; save(); render();
    });
    if(t.done) check.textContent='✓';
    const main=button('dm-main',t.title,()=>showTaskDetails(t.id));
    main.style.cssText='border:0;background:transparent;text-align:left;padding:4px 0;min-width:0';
    main.replaceChildren(el('strong','',t.title));
    const info=[taskDay(t)?fmt(new Date(taskDay(t)+'T12:00:00'),{day:'numeric',month:'short'}):'',displayTime(t),t.list,t.started&&!t.done?'En cours':''].filter(Boolean).join(' · ');
    if(info) main.append(el('small','',info));
    const priority=el('span','dm-priority '+(t.priorityLevel||'normal'));
    priority.innerHTML=icon('flag');
    priority.title={high:'Urgente',normal:'Normale',low:'Faible'}[t.priorityLevel]||'Normale';
    const actions=button('dm-more','Actions pour '+t.title,()=>{
      const options=[['Voir les détails','details'],['Modifier','edit']];
      if(!t.done&&!t.started)options.push(['Démarrer','start']);
      options.push(['Supprimer','delete']);
      choices(t.title,options,async action=>{
        if(action==='details')showTaskDetails(t.id);
        if(action==='edit')openModal(t.id);
        if(action==='start')await confirmTaskStart(t);
        if(action==='delete'&&confirm('Supprimer cette tâche ?')){
          if(currentUser&&/^[0-9a-f-]{36}$/i.test(t.id)){
            const {error}=await supabaseClient.from('tasks').delete().eq('id',t.id).eq('user_id',currentUser.id);
            if(error){toast('Suppression impossible : '+error.message);return}
          }
          tasks=tasks.filter(item=>item.id!==t.id);save();render();
        }
      });
    });
    actions.textContent='···';
    row.append(check,main,priority,actions);
    return row;
  }
  function taskList(content) {
    const dateNav=el('div','dm-row');
    const previous=button('dm-icon','Semaine précédente',()=>{day=add(day,-7);scope='Aujourd’hui';render()});
    const next=button('dm-icon','Semaine suivante',()=>{day=add(day,7);scope='Aujourd’hui';render()});
    previous.textContent='‹';next.textContent='›';
    dateNav.append(previous,el('strong','dm-main',fmt(day,{month:'long',year:'numeric'})),next);
    content.append(dateNav);
    content.append(weekStrip(d=>{day=d;scope='Aujourd’hui';render()}));
    const selected=tasks.filter(t=>scope==='Aujourd’hui'?taskDay(t)===dateKey(day):scope==='Inbox'?true:t.list===scope);
    const active=selected.filter(t=>!t.done).sort((a,b)=>priorityRank(a)-priorityRank(b)||taskSortValue(a)-taskSortValue(b));
    const done=selected.filter(t=>t.done).sort((a,b)=>taskSortValue(b)-taskSortValue(a));
    if(active.length){
      const card=el('div','dm-card');active.forEach(t=>card.append(rowForTask(t)));content.append(card);
    } else content.append(el('div','dm-card dm-empty','Aucune tâche à effectuer.'));
    if(done.length){
      const group=el('details','dm-card');
      const summary=el('summary','dm-row','Terminées · '+done.length);
      group.append(summary);done.forEach(t=>group.append(rowForTask(t)));content.append(group);
    }
  }
  function calendar(content) {
    const seg=el('div','dm-segment');
    ['Jour','Semaine','Mois'].forEach(m=>seg.append(button(m===calendarMode?'active':'',m,()=>{calendarMode=m;render()})));
    content.append(seg);
    const nav=el('div','dm-row');
    const step=dir=>{
      if(calendarMode==='Mois') {const d=new Date(day.getFullYear(),day.getMonth()+dir,1);day=d}
      else day=add(day,dir*(calendarMode==='Semaine'?7:1));
      render();
    };
    nav.append(button('dm-icon','Période précédente',()=>step(-1)),el('strong','dm-main',fmt(day,{month:'long',year:'numeric'})),button('dm-icon','Période suivante',()=>step(1)));
    nav.firstChild.textContent='‹';nav.lastChild.textContent='›';content.append(nav);
    if(calendarMode==='Mois'){
      const grid=el('div','dm-month');
      ['L','M','M','J','V','S','D'].forEach(s=>grid.append(el('span','dm-muted',s)));
      const first=new Date(day.getFullYear(),day.getMonth(),1);
      const start=monday(first), last=new Date(day.getFullYear(),day.getMonth()+1,0);
      for(let d=start;d<=last || d.getDay()!==1;d=add(d,1)){
        const current=new Date(d), key=dateKey(current);
        const b=button('dm-date'+(key===dateKey(day)?' active':''),fmt(current,{dateStyle:'full'}),()=>{day=current;calendarMode='Jour';render()});
        b.textContent=String(current.getDate());
        if(tasks.some(t=>!t.done&&taskDay(t)===key))b.append(el('i'));
        grid.append(b);
      }
      content.append(grid);return;
    }
    content.append(weekStrip(d=>{day=d;render()}));
    const days=calendarMode==='Semaine'?Array.from({length:7},(_,i)=>add(monday(day),i)):[day];
    for(const d of days){
      content.append(el('div','dm-section',fmt(d,{weekday:'long',day:'numeric',month:'short'})));
      const entries=tasks.filter(t=>!t.done&&taskDay(t)===dateKey(d)).sort((a,b)=>taskSortValue(a)-taskSortValue(b));
      const card=el('div','dm-card');
      for(let hour=-1;hour<24;hour++){
        const line=el('div','dm-hour'), slot=el('div');
        line.append(el('small','dm-muted',hour<0?'Journée':String(hour).padStart(2,'0')+':00'),slot);
        entries.filter(t=>t.startAt?new Date(t.startAt).getHours()===hour:hour===-1).forEach(t=>{
          const b=button('dm-event',t.title,()=>showTaskDetails(t.id));
          b.textContent=t.title+(displayTime(t)?' · '+displayTime(t):'');slot.append(b);
        });
        card.append(line);
      }
      content.append(card);
    }
  }
  function settings(content) {
    const card=el('div','dm-card');
    const name=currentUser?.user_metadata?.first_name||currentUser?.email?.split('@')[0]||'Mon profil';
    const profile=button('dm-row',name,()=>openSettings('personal'),'person');
    const avatar=document.getElementById('settingsAvatar')?.querySelector('img');
    if(avatar){const image=avatar.cloneNode();image.className='dm-avatar';profile.replaceChildren(image)}
    profile.append(el('strong','dm-main',name),el('span','dm-muted','›'));card.append(profile);
    content.append(card);
    if(settingsPage==='appearance'){
      content.append(button('dm-row','‹ Retour',()=>{settingsPage='main';render()}));
      const c=el('div','dm-card');
      c.append(button('dm-row','Changer le mode clair / sombre',()=>{themeButton.click();render()},'palette'));
      const colors=el('div','dm-colors');
      ['#f36b21','#527df3','#19a99d','#9870e7','#dc527e'].forEach(color=>{
        const b=button('dm-color','Couleur '+color,()=>{localStorage.setItem('daymark.mobileAccent',color);root.style.setProperty('--m-accent',color)});
        b.style.background=color;colors.append(b);
      });
      c.append(colors);content.append(c);return;
    }
    const group=el('div','dm-card');
    [
      ['Apparence','palette',()=>{settingsPage='appearance';render()}],
      ['Sons et notifications','bell',()=>openSettings('preferences')],
      ['Historique des tâches','history',()=>{
        openSettings('personal');
        const historyButton=[...document.querySelectorAll('#settingsModal .settings-tabs button')].find(b=>/Historique des tâches|Task history/.test(b.textContent));
        historyButton?.click();
      }],
      ['Date et heure','clock',()=>toast(Intl.DateTimeFormat().resolvedOptions().timeZone)]
    ].forEach(([label,ic,fn])=>{
      const b=button('dm-row',label,fn,ic);b.append(el('span','dm-main',label),el('span','dm-muted','›'));group.append(b);
    });
    content.append(group);
  }
  function menu() {
    const back=el('div','dm-drawer-back');
    back.onclick=e=>{if(e.target===back){drawer=false;render()}};
    const panel=el('div','dm-drawer');
    const profile=button('dm-row','Paramètres',()=>go('settings'),'person');
    const avatar=document.getElementById('settingsAvatar')?.querySelector('img');
    if(avatar){const image=avatar.cloneNode();image.className='dm-avatar';profile.replaceChildren(image)}
    profile.append(el('strong','dm-main',currentUser?.user_metadata?.first_name||'Mon profil'));panel.append(profile);
    ['Aujourd’hui','Inbox',...categories()].forEach((s,i)=>{
      const b=button('dm-row'+(tab==='tasks'&&scope===s?' active':''),s,()=>{scope=s;day=new Date();go('tasks')},i===0?'calendar':'inbox');
      b.append(el('span','dm-main',s));panel.append(b);
    });
    panel.append(button('dm-row','＋ Ajouter une liste',()=>createList()));
    panel.append(button('dm-row','Fermer',()=>{drawer=false;render()}));
    back.append(panel);return back;
  }
  function render() {
    if(!media.matches)return;
    root.replaceChildren();
    root.append(head(tab==='tasks'?scope:tab==='calendar'?'Calendrier':'Paramètres'));
    const content=el('main','dm-content');
    if(tab==='tasks')taskList(content);
    if(tab==='calendar')calendar(content);
    if(tab==='settings')settings(content);
    root.append(content);
    if(tab!=='settings')root.append(button('dm-add','Nouvelle tâche',()=>openModal(),'plus'));
    const bottom=el('nav','dm-bottom');bottom.setAttribute('aria-label','Navigation mobile');
    [['tasks','Tâches','tasks'],['calendar','Calendrier','calendar'],['settings','Paramètres','settings']].forEach(([id,label,ic])=>{
      const b=button('dm-tab'+(tab===id?' active':''),label,()=>go(id),ic);
      b.append(el('span','',label));if(tab===id)b.setAttribute('aria-current','page');bottom.append(b);
    });
    root.append(bottom);
    if(drawer)root.append(menu());
  }
  const accent=localStorage.getItem('daymark.mobileAccent');
  if(accent&&/^#[0-9a-f]{6}$/i.test(accent))root.style.setProperty('--m-accent',accent);
  if(media.matches&&!localStorage.getItem('daymark.theme'))applyTheme('dark');
  const previousRender=renderTasks;
  function syncCategories() {
    const select=document.getElementById('taskListSelect'), selected=select.value;
    for(const name of categories())if(![...select.options].some(o=>o.value===name)){
      const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option);
    }
    if([...select.options].some(o=>o.value===selected))select.value=selected;
  }
  renderTasks=function(){previousRender();syncCategories();queueMicrotask(render)};
  const form=document.getElementById('taskForm');
  const toolbar=el('div','dm-quick-tools');
  const dateInput=document.getElementById('taskDate');
  const priorityInput=document.getElementById('taskPriority');
  const categoryInput=document.getElementById('taskListSelect');
  const sheet=el('div','dm-quick-sheet');
  sheet.hidden=true;
  document.body.append(sheet);
  function createList() {
    drawer=false;render();
    sheet.replaceChildren();
    const panel=el('form','dm-quick-options');
    panel.append(el('strong','','Nouvelle liste'));
    const input=el('input');input.placeholder='Nom de la liste';input.required=true;input.maxLength=60;
    input.style.cssText='font:inherit;padding:12px;border:1px solid #8792a4;border-radius:9px';
    const message=el('small','');
    const submit=el('button','','Enregistrer');submit.type='submit';
    panel.append(input,submit,button('','Annuler',()=>{sheet.hidden=true}),message);
    panel.onsubmit=async e=>{
      e.preventDefault();const name=input.value.trim();
      if(!name||categories().includes(name)){message.textContent='Choisis un autre nom.';return}
      if(!currentUser||!supabaseClient){message.textContent='Connecte-toi pour enregistrer une liste.';return}
      submit.disabled=true;
      const meta=currentUser.user_metadata||{};
      const {data,error}=await supabaseClient.auth.updateUser({data:{...meta,daymark_lists:[...(Array.isArray(meta.daymark_lists)?meta.daymark_lists:[]),name]}});
      submit.disabled=false;
      if(error){message.textContent=error.message;return}
      currentUser=data.user;syncCategories();sheet.hidden=true;scope=name;go('tasks');
    };
    sheet.append(panel);sheet.hidden=false;input.focus();
  }
  function choices(title, options, choose) {
    sheet.replaceChildren();
    const panel=el('div','dm-quick-options');
    panel.append(el('strong','',title));
    options.forEach(([label,value])=>{
      const b=button('',label,()=>{choose(value);sheet.hidden=true;syncQuick()});
      panel.append(b);
    });
    panel.append(button('','Annuler',()=>{sheet.hidden=true}));
    sheet.append(panel);sheet.hidden=false;
  }
  sheet.onclick=e=>{if(e.target===sheet)sheet.hidden=true};
  const dateButton=button('','Date',()=>{
    const today=new Date();
    choices('Date',[['Aujourd’hui',dateKey(today)],['Demain',dateKey(add(today,1))],['Sans date',''],['Choisir une date','custom']],value=>{
      if(value==='custom'){form.classList.add('dm-show-date');dateInput.focus();try{dateInput.showPicker?.()}catch{}}
      else {dateInput.value=value;form.classList.remove('dm-show-date')}
    });
  });
  const priorityButton=button('','Priorité',()=>{
    choices('Priorité',[['Urgente','high'],['Normale','normal'],['Faible','low']],value=>{priorityInput.value=value});
  });
  const categoryButton=button('','Catégorie',()=>{
    choices('Catégorie',[...categoryInput.options].map(o=>[o.textContent,o.value]),value=>{categoryInput.value=value});
  });
  const more=button('','Plus',()=>form.classList.toggle('dm-show-more'));
  toolbar.append(dateButton,priorityButton,categoryButton,more);
  document.getElementById('taskDescription').closest('.formrow').after(toolbar);
  function syncQuick() {
    dateButton.textContent=dateInput.value||'Sans date';
    priorityButton.textContent={high:'⚑ Urgente',normal:'⚑ Normale',low:'⚑ Faible'}[priorityInput.value];
    categoryButton.textContent=categoryInput.value;
    more.textContent='•••';
  }
  dateInput.addEventListener('change',syncQuick);
  const originalOpen=openModal;
  openModal=function(id) {
    syncCategories();
    originalOpen(id);
    form.classList.toggle('dm-compact',media.matches);
    form.classList.remove('dm-show-more','dm-show-date');
    if(media.matches && typeof id!=='string' && !dateInput.value)dateInput.value=dateKey(new Date());
    syncQuick();
  };
  media.addEventListener('change',render);
  document.addEventListener('daymark-task-saved',event=>{
    if(media.matches&&!event.detail.edited){scope='Inbox';go('tasks')}
  });
  syncCategories();
  render();
})();
