(() => {
  const avatar=document.getElementById('settingsAvatar');
  if(!avatar)return;
  const dialog=document.createElement('dialog');dialog.id='daymarkPhotoPreview';
  dialog.setAttribute('aria-label','Photo de profil agrandie');
  const head=document.createElement('div');head.className='photo-preview-head';
  const title=document.createElement('strong');title.textContent='Photo de profil';
  const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Fermer');
  close.onclick=()=>dialog.close();
  const content=document.createElement('div');content.className='photo-preview-content';
  head.append(title,close);dialog.append(head,content);document.body.append(dialog);
  avatar.setAttribute('role','button');avatar.tabIndex=0;
  avatar.setAttribute('aria-label','Agrandir la photo de profil');avatar.title='Agrandir la photo';
  function open(){
    content.replaceChildren();
    const source=avatar.querySelector('img');
    if(source){
      const image=new Image();image.src=source.currentSrc||source.src;image.alt='Photo de profil';content.append(image);
    }else{
      const initial=document.createElement('div');initial.className='photo-preview-initial';
      initial.textContent=avatar.textContent.trim()||'L';content.append(initial);
    }
    if(!dialog.open)dialog.showModal();
  }
  avatar.addEventListener('click',open);
  avatar.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}});
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>avatar.focus());
  // Keep the mobile shortcut in sync when the private photo finishes loading.
  const source=document.getElementById('userAvatar');
  if(source)new MutationObserver(()=>{
    document.querySelectorAll('.dm-profile-trigger').forEach(target=>{
      const img=source.querySelector('img');
      if(img)target.replaceChildren(img.cloneNode());
      else target.textContent=source.textContent.trim()||'L';
    });
  }).observe(source,{childList:true,subtree:true,attributes:true});
})();
