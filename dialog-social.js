(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const cloud=window.LibraryCloud;
 const MAX_FILE=2*1024*1024;
 const TYPES={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'};
 const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=String(text);return a;};
 const formatter=new Intl.DateTimeFormat('ro-RO',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Bucharest'});
 const date=value=>{try{return formatter.format(new Date(value));}catch{return '';}};
 const note=(id,msg)=>{const n=$(id);if(n)n.textContent=msg;};
 const err=e=>String(e?.message||'Conexiune indisponibilă.').slice(0,350);
 const shortSize=n=>Math.max(1,Math.ceil(Number(n||0)/1024))+' KB';
 const enabled=()=>!!cloud?.enabled&&typeof cloud.chatList==='function';
 function publicVisible() {
   const n=$('chat-public');
   return !!n&&!n.closest('[hidden]')&&!document.body.classList.contains('maintenance')&&!document.documentElement.classList.contains('sync-loading')&&!document.hidden;
 }
 async function filePayload(file) {
   if(!file)return {file_name:null,file_mime:null,file_b64:null};
   const ext=file.name.split('.').pop().toLowerCase(),mime=TYPES[ext];
   if(!mime||file.size<1||file.size>MAX_FILE)throw Error('Documentul trebuie să fie PDF, DOCX sau TXT, cu maximum 2 MB.');
   const name=file.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/^\.+/,'').slice(0,120-ext.length-1)+'.'+ext;
   const safeName=file.name.length<=120&&!/[<>:"/\\|?*\x00-\x1f]/.test(file.name)&&!file.name.startsWith('.')?file.name:name;
   const bytes=new Uint8Array(await file.arrayBuffer());
   let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
   return {file_name:safeName,file_mime:mime,file_b64:btoa(binary)};
 }
 async function download(row,admin,button,status) {
   if(button.disabled)return;
   button.disabled=true;
   try {
     const f=await cloud.chatAttachment(row.id,admin);
     if(!TYPES[String(f.file_name||'').split('.').pop().toLowerCase()]||f.file_size>MAX_FILE||f.file_size<1)throw Error('Document neacceptat.');
     const raw=atob(f.file_b64);
     if(raw.length!==f.file_size||raw.length>MAX_FILE)throw Error('Documentul nu este integru.');
     const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
     const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
     const a=el('a');a.href=url;a.download=String(f.file_name).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
   }catch(e){note(status,'Descărcare nereușită: '+err(e));}
   finally{button.disabled=false;}
 }
 function fileButton(row,admin,status) {
   if(!row.file_name||!row.file_size)return null;
   const b=el('button',admin?'btn':'social-file','📎 '+row.file_name+' · '+shortSize(row.file_size));b.type='button';
   b.addEventListener('click',()=>download(row,admin,b,status));return b;
 }
 function msgNode(row,admin=false) {
   const a=el('article',admin?'record':'social-message');
   const inner=el('div',admin?'record-info':'');
   const header=el('header');const author=el('strong','',row.nickname||'Vizitator');const time=el('time','',date(row.created_at));time.dateTime=row.created_at||'';
   header.append(author,document.createTextNode(' · '),time);inner.append(header);
   if(row.body){const p=el('p','',row.body);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';inner.append(p);}
   const file=fileButton(row,admin,admin?'social-admin-status':'chat-send-status');if(file)inner.append(file);
   a.append(inner);return a;
 }
 let publicRows=[],publicCursor=null,publicBusy=false,publicSending=false,publicReady=false,lastSubmit=0,publicFingerprint='';
 async function publicRefresh(force=false) {
   if(!$('chat-public')||!publicVisible()||publicBusy||(!force&&publicCursor))return;
   if(!enabled()){note('chat-live-status','Conversație indisponibilă');note('chat-send-status','Conexiunea la baza de date nu este configurată.');return;}
   publicBusy=true;
   try{
     const rows=await cloud.chatList(publicCursor);
     if(!Array.isArray(rows))throw Error('Răspuns invalid.');
     if(!publicVisible())return;
     publicRows=rows;
     const root=$('chat-feed'),fingerprint=JSON.stringify(rows);
     const lastAtBottom=root.scrollHeight-root.scrollTop-root.clientHeight<70;
     if(fingerprint!==publicFingerprint||force){
       const scroll=root.scrollTop;
       root.replaceChildren(...rows.slice().reverse().map(r=>msgNode(r)));
       if(!rows.length)root.append(el('p','muted',publicCursor?'Nu mai sunt mesaje mai vechi.':'Nu există încă mesaje. Începe conversația.'));
       root.scrollTop=(!publicCursor&&(lastAtBottom||force))?root.scrollHeight:scroll;
       publicFingerprint=fingerprint;
     }
     publicReady=true;note('chat-live-status',publicCursor?'Istoric':'Conectat · actualizare automată');
     $('chat-older').disabled=rows.length<50;$('chat-recent').hidden=!publicCursor;
   }catch(e){
     publicReady=false;note('chat-live-status','Conexiune întreruptă');if(!publicRows.length)$('chat-feed').replaceChildren(el('p','muted','Conversația nu este disponibilă momentan. Încearcă Actualizează.'));
     publicFingerprint='';
   }finally{publicBusy=false;$('chat-send').disabled=publicSending||!publicReady;}
 }
 function initPublic(){
   if(!$('chat-public'))return;
   $('chat-refresh').onclick=()=>publicRefresh(true);
   $('chat-older').onclick=()=>{if(publicBusy||!publicRows.length)return;publicCursor=publicRows[publicRows.length-1];publicRefresh(true);};
   $('chat-recent').onclick=()=>{if(publicBusy)return;publicCursor=null;publicRefresh(true);};
   $('chat-compose').addEventListener('submit',async e=>{
     e.preventDefault();if(!publicVisible()||!publicReady||publicSending)return;
     const nickname=$('chat-nickname').value.trim()||'Vizitator',body=$('chat-body').value.trim(),file=$('chat-attachment').files?.[0];
     if(!$('chat-public-confirm').checked)return note('chat-send-status','Confirmă publicarea vizibilă tuturor.');
     if(!body&&!file)return note('chat-send-status','Scrie un mesaj sau atașează un document.');
     if(Date.now()-lastSubmit<4000)return note('chat-send-status','Așteaptă câteva secunde înainte de un mesaj nou.');
     publicSending=true;$('chat-send').disabled=true;
     note('chat-send-status',file?'Se încarcă documentul…':'Se publică…');
     try{
       const attachment=await filePayload(file);
       await cloud.chatPost({nickname,body,...attachment});
       lastSubmit=Date.now();$('chat-body').value='';$('chat-attachment').value='';$('chat-public-confirm').checked=false;
       publicCursor=null;note('chat-send-status','Mesaj publicat.');await publicRefresh(true);
     }catch(e){note('chat-send-status','Nu s-a putut confirma publicarea: '+err(e)+' Verifică discuția înainte de a retrimite.');}
     finally{publicSending=false;$('chat-send').disabled=!publicReady;}
   });
   publicRefresh(true);setInterval(()=>publicRefresh(),10000);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)publicRefresh();});
 }
 let adminRows=[],adminCursor=null,adminBusy=false,adminEpoch=0;
 function adminVisible(){return !!$('social-admin-panel')&&!$('social-admin-panel').hidden&&!$('admin-layout').hidden&&cloud?.hasSession;}
 async function adminRefresh(force=false){
   if(!adminVisible()||adminBusy||!enabled())return;
   adminBusy=true;const epoch=adminEpoch;
   note('social-admin-status','Se încarcă…');
   try{
     if(!await cloud.authorized())throw Error('Acces de administrator neautorizat.');
     const rows=await cloud.chatList(adminCursor,true);
     if(!adminVisible()||epoch!==adminEpoch)return;
     adminRows=rows;
     const root=$('social-admin-list');root.replaceChildren();
     for(const row of rows){
       const card=msgNode(row,true),actions=el('div','actions');
       const state=el('span','small',row.hidden?'Ascuns public':'Vizibil public');
       const toggle=el('button','btn',row.hidden?'Reafișează':'Ascunde'),del=el('button','btn','Șterge');
       toggle.type=del.type='button';
       const run=async(action)=>{
         if(!adminVisible()||!await cloud.authorized())return note('social-admin-status','Autentificare necesară.');
         if(action==='delete'&&!confirm('Ștergi definitiv mesajul și documentul atașat, dacă există?'))return;
         toggle.disabled=del.disabled=true;
         try{await cloud.chatModerate(row.id,action);await adminRefresh(true);}
         catch(e){note('social-admin-status',err(e));}
         finally{toggle.disabled=del.disabled=false;}
       };
       toggle.onclick=()=>run(row.hidden?'show':'hide');del.onclick=()=>run('delete');
       actions.append(state,toggle,del);card.append(actions);root.append(card);
     }
     if(!rows.length)root.append(el('p','hint','Nu sunt mesaje în această pagină.'));
     $('social-admin-older').disabled=rows.length<50;$('social-admin-recent').hidden=!adminCursor;
     note('social-admin-status',rows.length+' mesaje afișate.');
   }catch(e){if(epoch===adminEpoch)note('social-admin-status',err(e));}
   finally{adminBusy=false;}
 }
 function adminClear(){adminEpoch++;adminRows=[];adminCursor=null;$('social-admin-list')?.replaceChildren();note('social-admin-status','');}
 function initAdmin(){
   if(!$('social-admin-panel'))return;
   $('social-admin-refresh').onclick=()=>adminRefresh(true);
   $('social-admin-older').onclick=()=>{if(adminBusy||!adminRows.length)return;adminCursor=adminRows[adminRows.length-1];adminRefresh(true);};
   $('social-admin-recent').onclick=()=>{if(adminBusy)return;adminCursor=null;adminRefresh(true);};
   setInterval(()=>{if(!adminCursor&&!document.hidden)adminRefresh();},12000);
   if(adminVisible())adminRefresh(true);
 }
 window.DialogSocial=Object.freeze({publicRefresh,adminRefresh,adminClear});
 initPublic();initAdmin();
})();
