(() => {
  const form=document.getElementById('taskForm'),back=document.getElementById('modalBack');
  if(!form||!back)return;
  const heading=document.getElementById('taskModalHeading'),footer=form.querySelector('.modal-actions');
  const fields=document.createElement('div');fields.className='task-editor-fields';
  const header=document.createElement('div');header.className='task-editor-head';
  const topSave=document.createElement('button');topSave.type='submit';topSave.className='task-editor-save';topSave.textContent='Enregistrer';
  for(const child of [...form.children])if(child!==heading&&child!==footer)fields.append(child);
  header.append(heading,topSave);form.prepend(header,fields);form.classList.add('task-editor');
  const message=document.createElement('div');message.className='task-editor-message';
  message.setAttribute('role','status');message.setAttribute('aria-live','polite');footer.prepend(message);
  const submit=document.getElementById('taskSubmit'),cancel=document.getElementById('cancelModal');
  let saving=false,newId=null;
  const originalClose=closeModal;
  closeModal=function(){if(!saving){originalClose();message.textContent='';newId=null}};
  cancel.onclick=()=>closeModal();
  const originalOpen=openModal;
  openModal=function(id){
    if(saving)return;
    message.textContent='';newId=null;fields.scrollTop=0;originalOpen(id);
  };
  // Existing desktop buttons were bound before this script.
  document.getElementById('newTask').onclick=()=>openModal();
  document.getElementById('addTaskInline').onclick=()=>openModal();
  function viewport(){
    const v=window.visualViewport;
    if(v){back.style.setProperty('--task-vheight',v.height+'px');back.style.setProperty('--task-vtop',v.offsetTop+'px')}
  }
  window.visualViewport?.addEventListener('resize',viewport);
  window.visualViewport?.addEventListener('scroll',viewport);
  window.addEventListener('resize',viewport);viewport();
  form.onsubmit=async event=>{
    event.preventDefault();if(saving)return;
    const value=id=>document.getElementById(id).value;
    const title=value('taskTitle').trim(),description=value('taskDescription').trim();
    const date=value('taskDate'),time=value('taskTime'),endTime=value('taskEndTime'),reminder=value('taskReminder');
    const fail=(text,id)=>{
      message.textContent=text;
      const field=document.getElementById(id);
      if(id==='taskDate')form.classList.add('dm-show-date');
      if(id==='taskTime'||id==='taskEndTime')form.classList.add('dm-show-more');
      field?.focus();field?.scrollIntoView({block:'nearest'});
    };
    message.textContent='';
    if(!title){fail('Ajoute un titre à la tâche.','taskTitle');return}
    if(time&&!date){fail('Choisis une date pour cette heure.','taskDate');return}
    if(endTime&&(!date||!time)){fail('Choisis une date et une heure de début.','taskTime');return}
    if(endTime&&endTime<=time){fail('La fin doit être après le début.','taskEndTime');return}
    if(reminder!=='none'&&(!date||!time)){fail('Choisis une date et une heure pour le rappel.','taskTime');return}
    const startAt=date&&time?new Date(date+'T'+time).toISOString():null;
    const endAt=date&&endTime?new Date(date+'T'+endTime).toISOString():null;
    const dueAt=endAt||startAt;
    const validationAt=document.getElementById('taskValidate').checked?endAt:null;
    const remindAt=startAt&&reminder!=='none'?new Date(new Date(startAt).getTime()-(Number(reminder)||0)*60000).toISOString():null;
    const list=value('taskListSelect'),priorityLevel=value('taskPriority');
    const previous=editingTaskId?tasks.find(t=>t.id===editingTaskId):null;
    if(editingTaskId&&!previous){fail('Cette tâche n’existe plus.','taskTitle');return}
    if(!newId&&!previous)newId=currentUser?crypto.randomUUID():'task-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
    const scheduleChanged=!!previous&&((previous.startAt||null)!==startAt||(previous.endAt||null)!==endAt);
    const reminderChanged=!!previous&&(previous.reminder!==reminder||previous.remindAt!==remindAt);
    const validationChanged=!!previous&&(previous.validationAt||null)!==validationAt;
    const task={...(previous||{}),id:previous?.id||newId,title,description,dateValue:date,
      date:date?new Intl.DateTimeFormat(calendarLocale,{day:'numeric',month:'short',timeZone:calendarTimeZone}).format(new Date(date+'T12:00:00')):'Sans date',
      time,list,priorityLevel,startAt,endAt,dueAt,reminder,remindAt,validationAt,
      done:previous?.done||false,started:scheduleChanged?false:previous?.started||false,
      startConfirmationResponse:scheduleChanged?null:previous?.startConfirmationResponse||null,
      startConfirmedAt:scheduleChanged?null:previous?.startConfirmedAt||null,
      startNotificationSentAt:scheduleChanged?null:previous?.startNotificationSentAt||null,
      reminded:reminderChanged?false:previous?.reminded||false,
      validationSentAt:validationChanged?null:previous?.validationSentAt||null,
      validationResponse:validationChanged?null:previous?.validationResponse||null};
    saving=true;topSave.disabled=submit.disabled=cancel.disabled=true;message.textContent='Enregistrement…';
    const userId=currentUser?.id;
    try {
      if(userId&&supabaseClient){
        const row=dbTask(task);
        const result=previous
          ?await supabaseClient.from('tasks').update(row).eq('id',task.id).eq('user_id',userId).select('id').maybeSingle()
          :await supabaseClient.from('tasks').upsert(row,{onConflict:'id'}).select('id').single();
        if(result.error)throw result.error;
        if(!result.data)throw new Error('La tâche n’a pas été retrouvée.');
        if(currentUser?.id!==userId)throw new Error('Le compte a changé. Vérifie ta liste avant de réessayer.');
      }
      if(previous){
        const index=tasks.findIndex(t=>t.id===task.id);
        if(index>=0)tasks[index]=task;else tasks.push(task);
      }else{
        const index=tasks.findIndex(t=>t.id===task.id);
        if(index>=0)tasks[index]=task;else tasks.push(task);
      }
      const cacheKey=userId?'daymark.tasks.account.'+userId:'daymark.tasks';
      try{localStorage.setItem(cacheKey,JSON.stringify(tasks))}catch{}
      renderTasks();renderCalendar();renderMini();
      const edited=!!previous;
      saving=false;closeModal();
      document.dispatchEvent(new CustomEvent('daymark-task-saved',{detail:{task,edited}}));
      toast(edited?'Modifications enregistrées':'Tâche enregistrée');
      scheduleReminderCheck();
    }catch(error){
      message.textContent='Enregistrement impossible. '+(error.message||'Réessaie.');
      footer.scrollIntoView({block:'nearest'});
    }finally{
      saving=false;topSave.disabled=submit.disabled=cancel.disabled=false;
    }
  };
})();
