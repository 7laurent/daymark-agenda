(() => {
  const mobile=matchMedia('(max-width:760px), (max-width:960px) and (pointer:coarse)');
  const root=document.createElement('div');root.id='daymarkDesktop';document.body.append(root);
  const paths={
    grid:'M3 3h8v8H3zM15 3h6v8h-6zM3 15h8v6H3zM15 15h6v6h-6z',
    check:'M4 12l4 4L20 4M4 21h16',calendar:'M4 6h16v15H4zM8 3v6M16 3v6M4 11h16',
    clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
    inbox:'M4 5h16l2 12-3 3H5l-3-3zM2 15h6l2 3h4l2-3h6',
    plus:'M12 4v16M4 12h16',search:'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l6 6',
    settings:'M12 2l9 5v10l-9 5-9-5V7zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12z',
    user:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-5 3-8 8-8s8 3 8 8',
    bell:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4',
    folder:'M3 6h7l2 3h9v11H3z'
  };
  const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const translations={'Nouvelle tâche':'New task','Espace de travail':'Workspace','Aujourd’hui':'Today','Mes tâches':'My tasks','À venir':'Upcoming','Listes':'Lists','Ajouter une liste':'Add a list','Paramètres':'Settings','Rechercher':'Search','Mode clair ou sombre':'Light or dark mode','Paramètres du profil':'Profile settings','Jour':'Day','Semaine':'Week','Mois':'Month','Calendrier':'Calendar','Progression':'Progress','Modifier':'Edit','Supprimer':'Delete','Démarrer':'Start','Terminer':'Complete','Marquer à faire':'Mark as to do','Priorité':'Priority','Date':'Date','Filtrer les tâches':'Filter tasks','Trier les tâches':'Sort tasks','Urgente':'Urgent','Normale':'Normal','Faible':'Low','Terminées':'Completed','En cours':'In progress','Aucune tâche à effectuer.':'No tasks to do.','Ton emploi du temps en un coup d’œil.':'Your schedule at a glance.','Bonjour':'Hello','Bonsoir':'Good evening','Heure':'Time','Journée':'All day','Nouvelle liste':'New list','Nom de la liste':'List name','Annuler':'Cancel','Enregistrer':'Save'};
  const tr=s=>interfaceLanguage==='en'?(translations[s]||s):s;
  const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const btn=(cls,label,fn,ic)=>{const b=el('button',cls);b.type='button';b.title=tr(label);b.setAttribute('aria-label',tr(label));
    if(ic)b.innerHTML=icon(ic);else b.textContent=tr(label);b.onclick=fn;return b};
  const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const add=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
  const monday=d=>add(d,-((d.getDay()+6)%7));
  const fmt=(d,opts)=>new Intl.DateTimeFormat(interfaceLanguage==='en'?'en-GB':'fr-FR',opts).format(d);
  const dayOf=t=>{const value=t.startAt||t.dueAt;if(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':key(d)}return t.dateValue||''};
  const categories=()=>[...new Set(['Travail','Personnel','Bien-être','Idées',
    ...(Array.isArray(currentUser?.user_metadata?.daymark_lists)?currentUser.user_metadata.daymark_lists:[]),
    ...tasks.map(t=>t.list).filter(Boolean)])];
  let view='Overview',date=new Date(),mode='Semaine',filter='',sort='priority',showDone=false,scrollTop=0;
  function go(v){view=v;filter='';showDone=false;render();window.scrollTo(0,0)}
  function iconText(cls,label,fn,ic){const b=btn(cls,label,fn,ic);b.append(el('span','',tr(label)));return b}
  function profile(){
    const name=currentUser?.user_metadata?.first_name||currentUser?.email?.split('@')[0]||'Mon profil';
    const b=btn('dd-profile','Paramètres du profil',()=>openSettings('personal'));
    const avatar=el('span','dd-avatar',name.charAt(0).toUpperCase());
    const img=document.getElementById('userAvatar')?.querySelector('img');
    if(img){avatar.replaceChildren(img.cloneNode())}
    b.replaceChildren(avatar,el('span','',name));return b;
  }
  function addList(){
    const modal=el('div','modal-back'), form=el('form','modal');
    modal.style.zIndex='1100';form.append(el('h2','','Nouvelle liste'));
    const input=el('input','dd-list-input');input.placeholder='Nom de la liste';input.required=true;input.maxLength=60;
    input.style.cssText='width:100%;padding:12px;border:1px solid #8792a455;border-radius:8px;font:inherit';
    const msg=el('p',''),actions=el('div','modal-actions');
    actions.append(btn('','Annuler',()=>modal.remove()));
    const saveButton=el('button','save','Enregistrer');saveButton.type='submit';actions.append(saveButton);
    form.append(input,msg,actions);modal.append(form);document.body.append(modal);modal.classList.add('show');input.focus();
    form.onsubmit=async e=>{
      e.preventDefault();const name=input.value.trim();
      if(!name||categories().includes(name)){msg.textContent='Choisis un autre nom.';return}
      if(!currentUser||!supabaseClient){msg.textContent='Connecte-toi pour enregistrer une liste.';return}
      saveButton.disabled=true;
      const meta=currentUser.user_metadata||{};
      const {data,error}=await supabaseClient.auth.updateUser({data:{...meta,daymark_lists:[...(Array.isArray(meta.daymark_lists)?meta.daymark_lists:[]),name]}});
      saveButton.disabled=false;
      if(error){msg.textContent=error.message;return}
      currentUser=data.user;modal.remove();go(name);
    };
  }
  function sidebar(){
    const side=el('aside','dd-side'),brand=el('div','dd-brand');
    const logo=el('img');logo.src='./assets/daymark-logo.png';logo.alt='';
    const name=el('div','','daymark');name.append(el('small','','AGENDA'));brand.append(logo,name);side.append(brand);
    side.append(iconText('dd-new','Nouvelle tâche',()=>openModal(),'plus'));
    const nav=el('nav','dd-nav');nav.setAttribute('aria-label','Espace de travail');nav.append(el('div','dd-label','Espace de travail'));
    [['Overview','grid'],['Aujourd’hui','calendar'],['Mes tâches','check'],['À venir','clock'],['Inbox','inbox']].forEach(([v,ic])=>{
      const b=iconText('dd-link'+(view===v?' active':''),v,()=>go(v),ic);
      if(view===v)b.setAttribute('aria-current','page');nav.append(b);
    });
    side.append(nav);
    const lists=el('nav','dd-nav');lists.setAttribute('aria-label','Listes');lists.append(el('div','dd-label','Listes'));
    categories().forEach((v,i)=>{
      const b=btn('dd-link'+(view===v?' active':''),v,()=>go(v));
      const dot=el('i','dd-dot');dot.style.background=['#f48b4d','#6d91f0','#4cbda1','#ad87e5'][i%4];
      const count=tasks.filter(t=>t.list===v&&!t.done).length;
      b.replaceChildren(dot,el('span','',v),el('span','dd-count',String(count)));lists.append(b);
    });
    lists.append(iconText('dd-link','Ajouter une liste',addList,'plus'));side.append(lists);
    const foot=el('div','dd-side-profile');
    foot.append(iconText('dd-link','Paramètres',()=>openSettings('personal'),'settings'),
      btn('dd-link','Se déconnecter',()=>document.getElementById('signOutButton').click()));
    side.append(foot);
    return side;
  }
  function top(){
    const bar=el('header','dd-top'),tools=el('div','dd-tools');
    bar.append(el('div','dd-crumb','Espace de travail / '+view));
    tools.append(btn('dd-icon','Rechercher',()=>document.getElementById('searchButton').click(),'search'),
      btn('dd-icon','Sons et notifications',()=>openSettings('preferences'),'bell'),
      btn('dd-icon','Mode clair ou sombre',()=>document.getElementById('themeButton').click(),'moon'),profile());
    bar.append(tools);return bar;
  }
  function period(){
    const wrap=el('div','dd-period');
    const step=n=>{if(mode==='Mois')date=new Date(date.getFullYear(),date.getMonth()+n,1);else date=add(date,n*(mode==='Semaine'?7:1));scrollTop=0;render()};
    wrap.append(btn('','‹',()=>step(-1)),btn('','Aujourd’hui',()=>{date=new Date();scrollTop=0;render()}),
      btn('','›',()=>step(1)));return wrap;
  }
  function heading(){
    const h=el('div','dd-heading'),left=el('div');
    const hour=new Date().getHours(),first=currentUser?.user_metadata?.first_name||currentUser?.email?.split('@')[0]||'';
    const title=view==='Overview'?((hour<18?'Bonjour':'Bonsoir')+(first?' '+first:'')):view;
    const localized=title.replace(/^Bonjour|^Bonsoir/,m=>tr(m));
    left.append(el('h1','',localized===title?tr(title):localized),el('p','',view==='Overview'?tr('Ton emploi du temps en un coup d’œil.'):fmt(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})));
    h.append(left);return h;
  }
  function taskRow(t){
    const row=el('div','dd-row'),check=btn('dd-check'+(t.done?' done':''),t.done?'Marquer à faire':'Terminer',()=>{t.done=!t.done;save()});
    if(t.done)check.textContent='✓';
    const body=btn('dd-body',t.title,()=>showTaskDetails(t.id));
    body.replaceChildren(el('strong','',t.title));
    body.append(el('small','',[dayOf(t),displayTime(t),t.list,t.started&&!t.done?'En cours':''].filter(Boolean).join(' · ')));
    const priority=el('span','dd-priority '+(t.priorityLevel||'normal'),{high:'Urgente',normal:'Normale',low:'Faible'}[t.priorityLevel]||'Normale');
    row.append(check,body,priority);
    if(!t.started&&!t.done)row.append(btn('dd-action','Démarrer',()=>void confirmTaskStart(t)));
    row.append(btn('dd-action','Modifier',()=>openModal(t.id)),btn('dd-action','Supprimer',async()=>{
      if(!confirm('Supprimer cette tâche ?'))return;
      if(currentUser&&/^[0-9a-f-]{36}$/i.test(t.id)){
        const {error}=await supabaseClient.from('tasks').delete().eq('id',t.id).eq('user_id',currentUser.id);
        if(error){toast('Suppression impossible : '+error.message);return}
      }
      tasks=tasks.filter(item=>item.id!==t.id);save();
    }));
    return row;
  }
  function taskView(main){
    const card=el('section','dd-card'),bar=el('div','dd-bar');
    const search=el('input','dd-filter');search.placeholder='Filtrer les tâches';search.setAttribute('aria-label','Filtrer les tâches');search.value=filter;
    const order=el('select','dd-filter');order.setAttribute('aria-label','Trier les tâches');
    [['priority','Priorité'],['date','Date']].forEach(([v,l])=>{const o=el('option','',l);o.value=v;order.append(o)});order.value=sort;
    bar.append(search,order);card.append(bar);const list=el('div');card.append(list);
    function fill(){
      const today=key(new Date());
      const selected=tasks.filter(t=>{
        if(view==='Aujourd’hui'&&dayOf(t)!==today)return false;
        if(view==='À venir'&&dayOf(t)<=today)return false;
        if(categories().includes(view)&&t.list!==view)return false;
        return (t.title+' '+(t.description||'')).toLocaleLowerCase().includes(filter.toLocaleLowerCase());
      });
      const compare=(a,b)=>sort==='priority'?priorityRank(a)-priorityRank(b)||taskSortValue(a)-taskSortValue(b):taskSortValue(a)-taskSortValue(b)||priorityRank(a)-priorityRank(b);
      const active=selected.filter(t=>!t.done).sort(compare),done=selected.filter(t=>t.done).sort(compare);
      list.replaceChildren();
      if(!active.length)list.append(el('div','dd-empty','Aucune tâche à effectuer.'));
      active.forEach(t=>list.append(taskRow(t)));
      if(done.length){
        const toggle=btn('dd-action','Terminées · '+done.length,()=>{showDone=!showDone;fill()});
        toggle.style.margin='12px';list.append(toggle);if(showDone)done.forEach(t=>list.append(taskRow(t)));
      }
    }
    search.oninput=()=>{filter=search.value;fill()};order.onchange=()=>{sort=order.value;fill()};fill();main.append(card);
  }
  function calendar(main){
    const card=el('section','dd-card'),bar=el('div','dd-bar'),seg=el('div','dd-segment');
    ['Jour','Semaine','Mois'].forEach(m=>seg.append(btn(mode===m?'active':'',m,()=>{mode=m;scrollTop=0;render()})));
    bar.append(seg,el('strong','',fmt(date,{month:'long',year:'numeric'})),period());card.append(bar);
    if(mode==='Mois'){
      const grid=el('div','dd-month');
      ['Lun.','Mar.','Mer.','Jeu.','Ven.','Sam.','Dim.'].forEach(s=>grid.append(el('div','dd-month-label',s)));
      const first=new Date(date.getFullYear(),date.getMonth(),1),last=new Date(date.getFullYear(),date.getMonth()+1,0);
      for(let d=monday(first);d<=last||d.getDay()!==1;d=add(d,1)){
        const current=new Date(d),b=btn('dd-month-day'+(key(d)===key(new Date())?' today':''),String(d.getDate()),()=>{date=current;mode='Jour';scrollTop=0;render()});
        tasks.filter(t=>!t.done&&dayOf(t)===key(d)).forEach(t=>b.append(el('small','',t.title)));grid.append(b);
      }
      card.append(grid);main.append(card);return;
    }
    const days=mode==='Jour'?[date]:Array.from({length:7},(_,i)=>add(monday(date),i));
    const heads=el('div','dd-week');heads.style.setProperty('--days',days.length);heads.append(el('div','dd-dayhead','Heure'));
    days.forEach(d=>{const h=el('div','dd-dayhead'+(key(d)===key(new Date())?' today':''),fmt(d,{weekday:'short'}));h.append(el('b','',String(d.getDate())));heads.append(h)});
    card.append(heads);
    const scroll=el('div');scroll.style.cssText='max-height:65vh;overflow:auto';
    const grid=el('div','dd-week');grid.style.setProperty('--days',days.length);
    const hours=el('div','dd-hours');for(let h=0;h<24;h++)hours.append(el('div','dd-hour-label',String(h).padStart(2,'0')+':00'));grid.append(hours);
    days.forEach(d=>{
      const col=el('div','dd-column'),entries=tasks.filter(t=>!t.done&&dayOf(t)===key(d));
      const timed=entries.filter(t=>t.startAt).map(t=>{
        const start=t.startAt?new Date(t.startAt):null;
        const min=start?start.getHours()*60+start.getMinutes():0;
        const duration=t.endAt&&start?Math.max(30,(new Date(t.endAt)-start)/60000):45;
        return {t,min,end:Math.min(1440,min+duration),all:!start};
      }).sort((a,b)=>a.min-b.min);
      const lanes=[];
      timed.forEach(entry=>{
        let lane=lanes.findIndex(end=>end<=entry.min);if(lane<0)lane=lanes.length;
        lanes[lane]=entry.end;entry.lane=lane;
      });
      timed.forEach(({t,min,end,lane})=>{
        const b=btn('dd-event',t.title,()=>showTaskDetails(t.id));b.replaceChildren(el('strong','',t.title),el('small','',displayTime(t)||'Journée'));
        b.style.top=(min*.8)+'px';b.style.height=Math.max(25,(end-min)*.8-2)+'px';
        b.style.left=(lane*100/Math.max(1,lanes.length))+'%';b.style.width=(100/Math.max(1,lanes.length))+'%';col.append(b);
      });
      if(key(d)===key(new Date())){const now=new Date(),line=el('div','dd-now');line.style.top=((now.getHours()*60+now.getMinutes())*.8)+'px';col.append(line)}
      grid.append(col);
    });
    const allDay=el('div','dd-week dd-all-day');allDay.style.setProperty('--days',days.length);
    allDay.append(el('div','dd-month-label',tr('Journée')));
    days.forEach(d=>{
      const cell=el('div','dd-all-cell');
      tasks.filter(t=>!t.done&&!t.startAt&&dayOf(t)===key(d)).forEach(t=>cell.append(btn('dd-all-event',t.title,()=>showTaskDetails(t.id))));
      allDay.append(cell);
    });
    card.append(allDay);scroll.append(grid);card.append(scroll);main.append(card);
    requestAnimationFrame(()=>{scroll.scrollTop=scrollTop||7*48;scroll.onscroll=()=>{scrollTop=scroll.scrollTop}});
  }
  function context(){
    const side=el('aside','dd-context'),card=el('section','dd-card');
    card.append(el('div','dd-card-title','Calendrier'));
    const mini=el('div','dd-mini');['L','M','M','J','V','S','D'].forEach(s=>mini.append(el('span','',s)));
    const first=new Date(date.getFullYear(),date.getMonth(),1),last=new Date(date.getFullYear(),date.getMonth()+1,0);
    for(let d=monday(first);d<=last||d.getDay()!==1;d=add(d,1)){
      const current=new Date(d),b=btn(key(d)===key(new Date())?'today':'',String(d.getDate()),()=>{date=current;mode='Jour';scrollTop=0;render()});mini.append(b);
    }
    card.append(el('div','dd-muted',fmt(date,{month:'long',year:'numeric'})),mini);side.append(card);
    const stat=el('section','dd-card'),done=tasks.filter(t=>t.done).length;
    stat.append(el('div','dd-card-title','Progression'),el('div','dd-stat',done+' / '+tasks.length+' tâches terminées'));
    const line=el('div','dd-progress'),fill=el('i');fill.style.width=(tasks.length?done/tasks.length*100:0)+'%';line.append(fill);
    stat.lastChild.append(line);side.append(stat);return side;
  }
  function render(){
    document.body.classList.toggle('desktop-active',!mobile.matches);
    if(mobile.matches)return;
    root.replaceChildren(sidebar());
    const main=el('main','dd-main');main.append(top(),heading());
    const layout=el('div','dd-layout'),content=el('div');
    if(view==='Overview')calendar(content);else taskView(content);
    layout.append(content,context());main.append(layout);root.append(main);
  }
  const originalRender=renderTasks;
  renderTasks=function(){originalRender();queueMicrotask(render)};
  mobile.addEventListener('change',render);
  document.addEventListener('daymark-task-saved',event=>{
    if(!mobile.matches&&!event.detail.edited)go('Mes tâches');
  });
  new MutationObserver(()=>{if(!mobile.matches)render()}).observe(document.body,{attributes:true,attributeFilter:['data-theme']});
  const avatar=document.getElementById('userAvatar');
  if(avatar)new MutationObserver(()=>{if(!mobile.matches)render()}).observe(avatar,{childList:true,subtree:true});
  render();
})();
